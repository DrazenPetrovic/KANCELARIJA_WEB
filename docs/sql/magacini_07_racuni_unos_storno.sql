-- =====================================================================
-- MAGACINI 2027: erp.racuni_unos_storno
-- Preuzeto iz baze (dump 29.12.2026) i dopunjeno magacinima:
--   vraca kolicinu i u erp.artikli (ranije samo u ziralni.proizvodi)
--   MP storno = ulaz u magacin 3 + automatski prenos 3 -> 2
-- =====================================================================

DROP PROCEDURE IF EXISTS erp.racuni_unos_storno;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.racuni_unos_storno( IN p_sifra_tabele INT)
BEGIN
  DECLARE v_sifra_tabele_novi INT DEFAULT 0;
    DECLARE v_broj_racuna_novi INT DEFAULT 0;
    DECLARE v_vrsta_racuna_novi TINYINT DEFAULT 0;
    DECLARE v_vrsta_racuna_storno TINYINT DEFAULT 0;
    DECLARE v_vrsta_racuna_pod INT DEFAULT 10;
    DECLARE v_broj_racuna_org INT DEFAULT 0;
    DECLARE v_postoji INT DEFAULT 0;
    DECLARE v_storniran INT DEFAULT 0;
    DECLARE v_lock_ok INT DEFAULT 0;

    -- Magacini
    DECLARE v_broj_redova INT DEFAULT 0;
    DECLARE v_prenosnica_max INT DEFAULT 0;
    DECLARE v_datum DATETIME;
    DECLARE v_broj_dokumenta VARCHAR(50);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        DO RELEASE_LOCK('lock_sp_racun_unos_json');
        RESIGNAL;
    END;

    SELECT GET_LOCK('lock_sp_racun_unos_json', 10)
    INTO v_lock_ok;

    IF v_lock_ok <> 1 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'procedura nije dobila lock za storniranje racuna';
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmp_storno_roba;
    CREATE TEMPORARY TABLE tmp_storno_roba
    (
        sifra_proizvoda INT NOT NULL PRIMARY KEY,
        kolicina        DECIMAL(15,3) NOT NULL,
        prodajna_cijena DECIMAL(13,2) NOT NULL DEFAULT 0,
        vpc_artikla     DECIMAL(13,2) NOT NULL DEFAULT 0,
        nabavna_m2      DECIMAL(13,5) NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;

    START TRANSACTION;

    SELECT
        COUNT(*),
        IFNULL(MAX(storniran_racun), 0),
        IFNULL(MAX(broj_racuna), 0),
        IFNULL(MAX(vrsta_racuna_novi), 0),
        IFNULL(MAX(vrsta_racuna_pod), 10)
    INTO
        v_postoji,
        v_storniran,
        v_broj_racuna_org,
        v_vrsta_racuna_novi,
        v_vrsta_racuna_pod
    FROM ziralni.racun_gl
    WHERE sifra_tabele = p_sifra_tabele
    FOR UPDATE;

    IF v_postoji = 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Racun sa datom sifrom tabele ne postoji.';
    END IF;

    IF v_storniran <> 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Racun je vec storniran.';
    END IF;

    SET v_vrsta_racuna_storno =
        CASE v_vrsta_racuna_novi
            WHEN 1 THEN 3
            WHEN 2 THEN 4
            WHEN 5 THEN 6
            ELSE NULL
        END;

    IF v_vrsta_racuna_storno IS NULL THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Racun ove vrste se ne moze stornirati (KO ili nepoznata vrsta).';
    END IF;

    SELECT IFNULL(MAX(sifra_tabele), 0) + 1
    INTO v_sifra_tabele_novi
    FROM ziralni.racun_gl;

    SELECT IFNULL(MAX(broj_racuna), 0) + 1
    INTO v_broj_racuna_novi
    FROM ziralni.racun_gl
    WHERE vrsta_racuna_novi = v_vrsta_racuna_storno
      AND vrsta_racuna_pod = v_vrsta_racuna_pod;

    INSERT INTO ziralni.racun_gl
    (
        sifra_tabele,
        broj_racuna,
        vrsta_racuna,
        sifra_kupca,
        datum_racuna,
        ukupno,
        sifra_radnika,
        slovima,
        valuta,
        datum_isporuke,
        napomena,
        br_fiskalnog,
        rabat_km,
        racun_placen,
        vreme,
        vp_vrednost,
        racun_roba,
        storniran_racun,
        vp_vrednost_original,
        vrsta_racuna_novi,
        vrsta_racuna_pod,
        vp_1,
        vp_2,
        sifra_knjizenja,
        sinhronizovano,
        sifra_terena,
        datum_vreme_fiskalnog
    )
    SELECT
        v_sifra_tabele_novi,
        v_broj_racuna_novi,
        gl.vrsta_racuna,
        gl.sifra_kupca,
        CURDATE(),
        gl.ukupno * -1,
        gl.sifra_radnika,
        gl.slovima,
        gl.valuta,
        gl.datum_isporuke,
        CONCAT('STORNO racuna br. ', gl.broj_racuna,
               ' (sifra_tabele ', gl.sifra_tabele, ')'),
        NULL,
        gl.rabat_km * -1,
        0,
        NOW(),
        gl.vp_vrednost * -1,
        gl.racun_roba,
        1,
        gl.vp_vrednost_original * -1,
        v_vrsta_racuna_storno,
        gl.vrsta_racuna_pod,
        gl.vp_1 * -1,
        gl.vp_2 * -1,
        0,
        0,
        gl.sifra_terena,
        '-'
    FROM ziralni.racun_gl gl
    WHERE gl.sifra_tabele = p_sifra_tabele;

    INSERT INTO ziralni.racun_po
    (
        sifra_tabele,
        sifra_proizvoda,
        cijena_proizvoda,
        prodajna_cijena,
        kolicina,
        fiskalni_racun,
        rabat_proc,
        rabat_km,
        vpc,
        stornirano,
        otvoreno,
        vpc_bez_rabata,
        rabat_proc_2,
        rabat_km_2,
        vpc_sa_rab_2,
        rab_proc_3,
        rabat_km_3,
        vpc_rabat_1,
        pdv_po_artiklu,
        sinhronizovano,
        nabavna_cijena_proizvoda
    )
    SELECT
        v_sifra_tabele_novi,
        po.sifra_proizvoda,
        po.cijena_proizvoda,
        po.prodajna_cijena,
        po.kolicina * -1,
        NULL,
        po.rabat_proc * -1,
        po.rabat_km * -1,
        po.vpc,
        0,
        0,
        po.vpc_bez_rabata,
        po.rabat_proc_2,
        po.rabat_km_2,
        po.vpc_sa_rab_2,
        po.rab_proc_3,
        po.rabat_km_3,
        po.vpc_rabat_1,
        po.pdv_po_artiklu,
        0,
        po.nabavna_cijena_proizvoda
    FROM ziralni.racun_po po
    WHERE po.sifra_tabele = p_sifra_tabele;

    -- =================================================================
    -- MAGACINI
    -- VP storno: ulaz u magacin 2.
    -- MP storno: ulaz u magacin 3, pa odmah prenos 3 -> 2 (3 ostaje isti).
    -- =================================================================

    INSERT INTO tmp_storno_roba (sifra_proizvoda, kolicina, prodajna_cijena)
    SELECT
        po.sifra_proizvoda,
        SUM(po.kolicina),
        ROUND(IFNULL(SUM(po.kolicina * po.prodajna_cijena) / NULLIF(SUM(po.kolicina), 0), 0), 2)
    FROM ziralni.racun_po po
    JOIN erp.artikli a ON a.sifra_proizvoda = po.sifra_proizvoda
    WHERE po.sifra_tabele = p_sifra_tabele
      AND a.vrsta <> 3
    GROUP BY po.sifra_proizvoda;

    SELECT COUNT(*)
    INTO v_broj_redova
    FROM tmp_storno_roba t
    JOIN erp.artikli a ON a.sifra_proizvoda = t.sifra_proizvoda
    JOIN ziralni.proizvodi p ON p.sifra_proizvoda = t.sifra_proizvoda
    FOR UPDATE;

    UPDATE tmp_storno_roba t
    JOIN erp.artikli a ON a.sifra_proizvoda = t.sifra_proizvoda
    SET t.vpc_artikla = IFNULL(a.vpc, 0),
        t.nabavna_m2  = IFNULL(a.cijena_bez, 0);

    SET v_datum = CURDATE();
    SET v_broj_dokumenta = CONCAT(
        CASE v_vrsta_racuna_storno
            WHEN 3 THEN 'KO MP' WHEN 4 THEN 'KO VP' ELSE 'KO USLUGA'
        END,
        '-', v_vrsta_racuna_pod, '-', v_broj_racuna_novi,
        '/', RIGHT(YEAR(v_datum), 2)
    );

    INSERT IGNORE INTO erp.magacin_zalihe (magacin_id, sifra_proizvoda, kolicina, nabavna_cijena)
    SELECT 2, t.sifra_proizvoda, 0, t.nabavna_m2
    FROM tmp_storno_roba t;

    -- Magacin 2: povrat u sve tri tabele
    UPDATE ziralni.proizvodi p
    JOIN tmp_storno_roba t ON t.sifra_proizvoda = p.sifra_proizvoda
    SET p.kolicina_proizvoda = IFNULL(p.kolicina_proizvoda, 0) + t.kolicina;

    UPDATE erp.artikli a
    JOIN tmp_storno_roba t ON t.sifra_proizvoda = a.sifra_proizvoda
    SET a.kolicina_proizvoda = IFNULL(a.kolicina_proizvoda, 0) + t.kolicina;

    UPDATE erp.magacin_zalihe z
    JOIN tmp_storno_roba t ON t.sifra_proizvoda = z.sifra_proizvoda
    SET z.kolicina = z.kolicina + t.kolicina
    WHERE z.magacin_id = 2;

    -- Promet: povrat po KO racunu
    INSERT INTO erp.magacin_promet
        (godina, datum, magacin_id, sifra_proizvoda, vrsta_dokumenta,
         dokument_id, broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena)
    SELECT YEAR(v_datum), v_datum, IF(v_vrsta_racuna_storno = 3, 3, 2), t.sifra_proizvoda,
           IF(v_vrsta_racuna_storno = 3, 'KO_MP', 'KO_VP'),
           v_sifra_tabele_novi, v_broj_dokumenta, t.kolicina, 0,
           t.nabavna_m2, ROUND(t.prodajna_cijena / 1.17, 5)
    FROM tmp_storno_roba t;

    IF v_vrsta_racuna_storno = 3 THEN
        -- Promet: prenos = izlaz iz 3 i ulaz u 2
        INSERT INTO erp.magacin_promet
            (godina, datum, magacin_id, magacin_veza_id, sifra_proizvoda, vrsta_dokumenta,
             dokument_id, broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena)
        SELECT YEAR(v_datum), v_datum, 3, 2, t.sifra_proizvoda, 'PRENOS',
               v_sifra_tabele_novi, v_broj_dokumenta, 0, t.kolicina, t.nabavna_m2, t.vpc_artikla
        FROM tmp_storno_roba t;

        INSERT INTO erp.magacin_promet
            (godina, datum, magacin_id, magacin_veza_id, sifra_proizvoda, vrsta_dokumenta,
             dokument_id, broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena)
        SELECT YEAR(v_datum), v_datum, 2, 3, t.sifra_proizvoda, 'PRENOS',
               v_sifra_tabele_novi, v_broj_dokumenta, t.kolicina, 0, t.nabavna_m2, t.vpc_artikla
        FROM tmp_storno_roba t;

        -- Prenosnica sa minus kolicinom, vezana za KO racun
        SELECT IFNULL(MAX(sifra_tabele), 0)
        INTO v_prenosnica_max
        FROM ziralni.prenosnica_vp_mp;

        INSERT INTO ziralni.prenosnica_vp_mp
            (sifra_tabele, datum_prenosnice, sifra_proizvoda, kolicina_proizvoda,
             nabavna_cijena, vp_cijena, mp_cijena, sifra_tabele_racuna)
        SELECT
            v_prenosnica_max + ROW_NUMBER() OVER (ORDER BY t.sifra_proizvoda),
            v_datum, t.sifra_proizvoda, t.kolicina * -1,
            ROUND(t.nabavna_m2, 2), t.vpc_artikla, t.prodajna_cijena, v_sifra_tabele_novi
        FROM tmp_storno_roba t;
    END IF;

    UPDATE ziralni.racun_gl
    SET storniran_racun = 1
    WHERE sifra_tabele = p_sifra_tabele;

    COMMIT;

    DROP TEMPORARY TABLE IF EXISTS tmp_storno_roba;

    DO RELEASE_LOCK('lock_sp_racun_unos_json');

    SELECT
        0 AS kod,
        CONCAT('Racun br. ', v_broj_racuna_org, ' je uspjesno storniran.') AS poruka,
        v_sifra_tabele_novi AS sifra_tabele,
        v_broj_racuna_novi AS broj_racuna,
        p_sifra_tabele AS sifra_tabele_original;

END$$

DELIMITER ;
