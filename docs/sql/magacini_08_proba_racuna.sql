-- =====================================================================
-- MAGACINI 2027: PROBA racuna bez trajnog upisa
--
-- Izvrsi VP racun, MP racun i storno oba, prikaze rezultat i SVE PONISTI
-- (ROLLBACK). Racuni ne ostaju u bazi, ne salje se nista na fiskalnu kasu.
-- _proba procedure su kopije iz magacini_06 i 07, samo bez COMMIT.
-- Na kraju se brisu. Pokrenuti dok niko ne radi u programu.
-- =====================================================================

DROP PROCEDURE IF EXISTS erp.magacin_proba;
DROP PROCEDURE IF EXISTS erp.racuni_unos_proba;
DROP PROCEDURE IF EXISTS erp.racuni_unos_storno_proba;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.racuni_unos_proba(IN p_podaci JSON)
BEGIN

    DECLARE v_sifra_tabele INT DEFAULT 0;
    DECLARE v_broj_racuna INT DEFAULT 0;
    DECLARE v_vrsta_racuna_novi TINYINT DEFAULT 0;
    DECLARE v_vrsta_racuna_pod INT DEFAULT 10;
    DECLARE v_lock_ok INT DEFAULT 0;

    DECLARE v_nema_stanja INT DEFAULT 0;
    DECLARE v_proizvod_problem INT DEFAULT NULL;
    DECLARE v_trazena_kolicina DECIMAL(15,3) DEFAULT 0;
    DECLARE v_stanje_kolicina DECIMAL(15,3) DEFAULT 0;
    DECLARE v_proizvod_postoji INT DEFAULT 1;
    DECLARE v_poruka VARCHAR(255);

    -- Magacini
    DECLARE v_mp TINYINT DEFAULT 0;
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

    CALL erp.sp_racun_unos_validacija(p_podaci);

    SELECT GET_LOCK('lock_sp_racun_unos_json', 10)
    INTO v_lock_ok;

    IF v_lock_ok <> 1 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT =
            'Procedura nije dobila lock za unos racuna. Pokusajte ponovo.';

    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmp_racun_roba;
    CREATE TEMPORARY TABLE tmp_racun_roba
    (
        sifra_proizvoda INT NOT NULL PRIMARY KEY,
        kolicina        DECIMAL(15,3) NOT NULL,
        prodajna_cijena DECIMAL(13,2) NOT NULL DEFAULT 0,
        vpc_artikla     DECIMAL(13,2) NOT NULL DEFAULT 0,
        nabavna_m2      DECIMAL(13,5) NOT NULL DEFAULT 0,
        nabavna_m3      DECIMAL(13,5) NOT NULL DEFAULT 0,
        prenos          DECIMAL(15,3) NOT NULL DEFAULT 0,
        izlaz_m2        DECIMAL(15,3) NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;

    -- PROBA: transakciju vodi erp.magacin_proba

    SET v_vrsta_racuna_novi =
        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.vrsta_racuna_novi'
            )
        );

    SET v_vrsta_racuna_pod =
        IFNULL(
            JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_podaci,
                    '$.header.vrsta_racuna_pod'
                )
            ),
            10
        );

    -- 1 = MP racun: roba izlazi iz magacina 3, a sto fali prebacuje se iz 2.
    SET v_mp = IF(v_vrsta_racuna_novi = 1, 1, 0);

    -- Roba sa racuna, zbirno po proizvodu (bez usluga)
    INSERT INTO tmp_racun_roba (sifra_proizvoda, kolicina, prodajna_cijena)
    SELECT
        jt.sifra_proizvoda,
        SUM(jt.kolicina),
        ROUND(SUM(jt.kolicina * jt.prodajna_cijena) / SUM(jt.kolicina), 2)
    FROM JSON_TABLE
    (
        p_podaci,
        '$.items[*]'
        COLUMNS
        (
            sifra_proizvoda INT PATH '$.sifra_proizvoda',
            kolicina DECIMAL(15,3) PATH '$.kolicina',
            prodajna_cijena DECIMAL(10,2) PATH '$.prodajna_cijena'
        )
    ) jt
    JOIN erp.artikli a ON a.sifra_proizvoda = jt.sifra_proizvoda
    WHERE a.vrsta <> 3
    GROUP BY jt.sifra_proizvoda;

    -- Zakljucavanje stanja do kraja transakcije
    SELECT COUNT(*)
    INTO v_broj_redova
    FROM tmp_racun_roba t
    JOIN erp.artikli a ON a.sifra_proizvoda = t.sifra_proizvoda
    JOIN ziralni.proizvodi p ON p.sifra_proizvoda = t.sifra_proizvoda
    FOR UPDATE;

    -- Vrsta artikla uzima se ISKLJUCIVO iz erp.artikli.
    -- Za vrsta = 3 (USLUGA) ne provjerava se stanje.
    -- Za ostale artikle stanje se provjerava u erp.artikli (magacin 2);
    -- za MP racun dodaje se i ono sto je vec u magacinu 3.

    SET v_nema_stanja = 0;
    SET v_proizvod_problem = NULL;
    SET v_trazena_kolicina = 0;
    SET v_stanje_kolicina = 0;
    SET v_proizvod_postoji = 1;

    SELECT
        1,
        x.sifra_proizvoda,
        x.ukupna_kolicina,
        IFNULL(a.kolicina_proizvoda, 0) + IF(v_mp = 1, IFNULL(m3.kolicina, 0), 0),
        IF(a.sifra_proizvoda IS NULL OR p.sifra_proizvoda IS NULL, 0, 1)
    INTO
        v_nema_stanja,
        v_proizvod_problem,
        v_trazena_kolicina,
        v_stanje_kolicina,
        v_proizvod_postoji
    FROM
    (
        SELECT
            jt.sifra_proizvoda,
            SUM(jt.kolicina) AS ukupna_kolicina
        FROM JSON_TABLE
        (
            p_podaci,
            '$.items[*]'
            COLUMNS
            (
                sifra_proizvoda INT PATH '$.sifra_proizvoda',
                kolicina DECIMAL(15,3) PATH '$.kolicina'
            )
        ) jt
        GROUP BY jt.sifra_proizvoda
    ) x
    LEFT JOIN erp.artikli a
        ON a.sifra_proizvoda = x.sifra_proizvoda
    LEFT JOIN ziralni.proizvodi p
        ON p.sifra_proizvoda = x.sifra_proizvoda
    LEFT JOIN erp.magacin_zalihe m3
        ON m3.sifra_proizvoda = x.sifra_proizvoda
        AND m3.magacin_id = 3
    WHERE
        a.sifra_proizvoda IS NULL
        OR p.sifra_proizvoda IS NULL
        OR (
            a.vrsta <> 3
            AND IFNULL(a.kolicina_proizvoda, 0) + IF(v_mp = 1, IFNULL(m3.kolicina, 0), 0) < x.ukupna_kolicina
        )
    LIMIT 1;

    IF v_nema_stanja = 1 THEN

        IF v_proizvod_postoji = 0 THEN

            SET v_poruka = CONCAT(
                'Proizvod sa sifrom ',
                v_proizvod_problem,
                ' ne postoji na lageru.'
            );

        ELSE

            SET v_poruka = CONCAT(
                'Nema dovoljno robe na stanju. ',
                'Proizvod: ',
                v_proizvod_problem,
                ', stanje: ',
                CAST(v_stanje_kolicina AS CHAR),
                ', trazeno: ',
                CAST(v_trazena_kolicina AS CHAR),
                ', nedostaje: ',
                CAST(
                    v_trazena_kolicina
                    - v_stanje_kolicina
                    AS CHAR
                )
            );

        END IF;

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = v_poruka;

    END IF;

    SELECT
        IFNULL(MAX(sifra_tabele), 0) + 1
    INTO
        v_sifra_tabele
    FROM
        ziralni.racun_gl;

    SELECT
        IFNULL(MAX(broj_racuna), 0) + 1
    INTO
        v_broj_racuna
    FROM
        ziralni.racun_gl
    WHERE
        vrsta_racuna_novi = v_vrsta_racuna_novi;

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
    VALUES
    (
        v_sifra_tabele,

        v_broj_racuna,

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.vrsta_racuna'
            )
        ),

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.sifra_kupca'
            )
        ),

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.datum_racuna'
            )
        ),

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.ukupno'
            )
        ),

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.sifra_radnika'
            )
        ),

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.slovima'
            )
        ),

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.valuta'
            )
        ),

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.datum_isporuke'
            )
        ),

        JSON_UNQUOTE(
            JSON_EXTRACT(
                p_podaci,
                '$.header.napomena'
            )
        ),

        NULL,

        IFNULL(
            JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_podaci,
                    '$.header.rabat_km'
                )
            ),
            0
        ),

        0,

        REPLACE(
            JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_podaci,
                    '$.header.vreme'
                )
            ),
            'T',
            ' '
        ),

        IFNULL(
            JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_podaci,
                    '$.header.VP_vrednost'
                )
            ),
            0
        ),

        1,

        0,

        IFNULL(
            JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_podaci,
                    '$.header.vp_vrednost_original'
                )
            ),
            0
        ),

        v_vrsta_racuna_novi,

        v_vrsta_racuna_pod,

        IFNULL(
            JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_podaci,
                    '$.header.VP_1'
                )
            ),
            0
        ),

        IFNULL(
            JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_podaci,
                    '$.header.VP_2'
                )
            ),
            0
        ),

        0,

        0,

        IFNULL(
            JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_podaci,
                    '$.header.sifra_terena'
                )
            ),
            0
        ),

        '-'
    );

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
        v_sifra_tabele,

        jt.sifra_proizvoda,

        jt.cijena_proizvoda,

        jt.prodajna_cijena,

        jt.kolicina,

        NULL,

        IFNULL(jt.rabat_proc, 0),

        IFNULL(jt.rabat_km, 0),

        IFNULL(jt.vpc, 0),

        0,

        0,

        IFNULL(jt.vpc_bez_rabata, 0),

        IFNULL(jt.rabat_proc_2, 0),

        IFNULL(jt.rabat_km_2, 0),

        0,

        IFNULL(jt.rab_proc_3, 0),

        IFNULL(jt.rabat_km_3, 0),

        IFNULL(jt.vpc_rabat_1, 0),

        IFNULL(jt.pdv_po_artiklu, 0),

        0,

        IFNULL(jt.nabavna_cijena_proizvoda, 0)

    FROM JSON_TABLE
    (
        p_podaci,

        '$.items[*]'

        COLUMNS
        (
            sifra_proizvoda INT
                PATH '$.sifra_proizvoda',

            cijena_proizvoda DECIMAL(10,3)
                PATH '$.cijena_proizvoda',

            prodajna_cijena DECIMAL(10,2)
                PATH '$.prodajna_cijena',

            kolicina DECIMAL(10,3)
                PATH '$.kolicina',

            rabat_proc DECIMAL(10,2)
                PATH '$.rabat_proc',

            rabat_km DECIMAL(10,2)
                PATH '$.rabat_km',

            vpc DECIMAL(15,5)
                PATH '$.vpc',

            vpc_bez_rabata DECIMAL(15,5)
                PATH '$.vpc_bez_rabata',

            rabat_proc_2 DECIMAL(10,2)
                PATH '$.rabat_proc_2',

            rabat_km_2 DECIMAL(10,2)
                PATH '$.rabat_km_2',

            rab_proc_3 DECIMAL(10,2)
                PATH '$.rab_proc_3',

            rabat_km_3 DECIMAL(10,2)
                PATH '$.rabat_km_3',

            vpc_rabat_1 DECIMAL(14,5)
                PATH '$.vpc_rabat_1',

            pdv_po_artiklu DECIMAL(10,2)
                PATH '$.pdv_po_artiklu',

            nabavna_cijena_proizvoda DECIMAL(10,2)
                PATH '$.nabavna_cijena_proizvoda'
        )
    ) jt;

    -- =================================================================
    -- MAGACINI
    -- VP racun: izlaz iz magacina 2.
    -- MP racun: prenos 2 -> 3 (samo koliko fali), pa izlaz iz magacina 3.
    -- =================================================================

    -- Artikli otvoreni poslije pocetnog stanja jos nemaju red u zalihama
    INSERT IGNORE INTO erp.magacin_zalihe (magacin_id, sifra_proizvoda, kolicina, nabavna_cijena)
    SELECT 2, t.sifra_proizvoda, 0, IFNULL(a.cijena_bez, 0)
    FROM tmp_racun_roba t
    JOIN erp.artikli a ON a.sifra_proizvoda = t.sifra_proizvoda;

    IF v_mp = 1 THEN
        INSERT IGNORE INTO erp.magacin_zalihe (magacin_id, sifra_proizvoda, kolicina, nabavna_cijena)
        SELECT 3, t.sifra_proizvoda, 0, 0
        FROM tmp_racun_roba t;

        UPDATE tmp_racun_roba t
        JOIN erp.artikli a ON a.sifra_proizvoda = t.sifra_proizvoda
        JOIN erp.magacin_zalihe m3
            ON m3.sifra_proizvoda = t.sifra_proizvoda AND m3.magacin_id = 3
        SET t.vpc_artikla = IFNULL(a.vpc, 0),
            t.nabavna_m2  = IFNULL(a.cijena_bez, 0),
            t.prenos      = GREATEST(t.kolicina - m3.kolicina, 0),
            t.izlaz_m2    = GREATEST(t.kolicina - m3.kolicina, 0),
            t.nabavna_m3  = CASE
                WHEN t.kolicina <= m3.kolicina THEN m3.nabavna_cijena
                WHEN m3.kolicina <= 0 THEN IFNULL(a.cijena_bez, 0)
                ELSE ROUND(
                    (m3.kolicina * m3.nabavna_cijena
                     + (t.kolicina - m3.kolicina) * IFNULL(a.cijena_bez, 0))
                    / t.kolicina, 5)
            END;
    ELSE
        UPDATE tmp_racun_roba t
        JOIN erp.artikli a ON a.sifra_proizvoda = t.sifra_proizvoda
        SET t.vpc_artikla = IFNULL(a.vpc, 0),
            t.nabavna_m2  = IFNULL(a.cijena_bez, 0),
            t.izlaz_m2    = t.kolicina;
    END IF;

    SELECT
        g.datum_racuna,
        CONCAT(
            CASE g.vrsta_racuna_novi
                WHEN 1 THEN 'MP' WHEN 2 THEN 'VP' ELSE 'USLUGA'
            END,
            '-', g.vrsta_racuna_pod, '-', g.broj_racuna,
            '/', RIGHT(YEAR(g.datum_racuna), 2)
        )
    INTO v_datum, v_broj_dokumenta
    FROM ziralni.racun_gl g
    WHERE g.sifra_tabele = v_sifra_tabele;

    -- Magacin 2: izlaz u sve tri tabele
    UPDATE ziralni.proizvodi p
    JOIN tmp_racun_roba t ON t.sifra_proizvoda = p.sifra_proizvoda
    SET p.kolicina_proizvoda = IFNULL(p.kolicina_proizvoda, 0) - t.izlaz_m2
    WHERE t.izlaz_m2 <> 0;

    UPDATE erp.artikli a
    JOIN tmp_racun_roba t ON t.sifra_proizvoda = a.sifra_proizvoda
    SET a.kolicina_proizvoda = IFNULL(a.kolicina_proizvoda, 0) - t.izlaz_m2
    WHERE t.izlaz_m2 <> 0;

    UPDATE erp.magacin_zalihe z
    JOIN tmp_racun_roba t ON t.sifra_proizvoda = z.sifra_proizvoda
    SET z.kolicina = z.kolicina - t.izlaz_m2
    WHERE z.magacin_id = 2
      AND t.izlaz_m2 <> 0;

    IF v_mp = 1 THEN
        -- Magacin 3: ulaz prenosa i izlaz po racunu
        UPDATE erp.magacin_zalihe z
        JOIN tmp_racun_roba t ON t.sifra_proizvoda = z.sifra_proizvoda
        SET z.kolicina       = z.kolicina + t.prenos - t.kolicina,
            z.nabavna_cijena = t.nabavna_m3
        WHERE z.magacin_id = 3;

        -- Prenosnica VP -> MP (cita je trgovacka knjiga veleprodaje)
        SELECT IFNULL(MAX(sifra_tabele), 0)
        INTO v_prenosnica_max
        FROM ziralni.prenosnica_vp_mp;

        INSERT INTO ziralni.prenosnica_vp_mp
            (sifra_tabele, datum_prenosnice, sifra_proizvoda, kolicina_proizvoda,
             nabavna_cijena, vp_cijena, mp_cijena, sifra_tabele_racuna)
        SELECT
            v_prenosnica_max + ROW_NUMBER() OVER (ORDER BY t.sifra_proizvoda),
            v_datum, t.sifra_proizvoda, t.prenos,
            ROUND(t.nabavna_m2, 2), t.vpc_artikla, t.prodajna_cijena, v_sifra_tabele
        FROM tmp_racun_roba t
        WHERE t.prenos > 0;

        -- Promet: prenos = izlaz iz 2 i ulaz u 3
        INSERT INTO erp.magacin_promet
            (godina, datum, magacin_id, magacin_veza_id, sifra_proizvoda, vrsta_dokumenta,
             dokument_id, broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena)
        SELECT YEAR(v_datum), v_datum, 2, 3, t.sifra_proizvoda, 'PRENOS',
               v_sifra_tabele, v_broj_dokumenta, 0, t.prenos, t.nabavna_m2, t.vpc_artikla
        FROM tmp_racun_roba t
        WHERE t.prenos > 0;

        INSERT INTO erp.magacin_promet
            (godina, datum, magacin_id, magacin_veza_id, sifra_proizvoda, vrsta_dokumenta,
             dokument_id, broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena)
        SELECT YEAR(v_datum), v_datum, 3, 2, t.sifra_proizvoda, 'PRENOS',
               v_sifra_tabele, v_broj_dokumenta, t.prenos, 0, t.nabavna_m2, t.vpc_artikla
        FROM tmp_racun_roba t
        WHERE t.prenos > 0;
    END IF;

    -- Promet: izlaz po racunu
    INSERT INTO erp.magacin_promet
        (godina, datum, magacin_id, sifra_proizvoda, vrsta_dokumenta,
         dokument_id, broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena)
    SELECT YEAR(v_datum), v_datum, IF(v_mp = 1, 3, 2), t.sifra_proizvoda, IF(v_mp = 1, 'MP', 'VP'),
           v_sifra_tabele, v_broj_dokumenta, 0, t.kolicina,
           IF(v_mp = 1, t.nabavna_m3, t.nabavna_m2), ROUND(t.prodajna_cijena / 1.17, 5)
    FROM tmp_racun_roba t;

    -- PROBA: bez COMMIT

    DROP TEMPORARY TABLE IF EXISTS tmp_racun_roba;

    DO RELEASE_LOCK('lock_sp_racun_unos_json');

    SET @proba_sifra = v_sifra_tabele;

END$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.racuni_unos_storno_proba( IN p_sifra_tabele INT)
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

    -- PROBA: transakciju vodi erp.magacin_proba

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

    -- PROBA: bez COMMIT

    DROP TEMPORARY TABLE IF EXISTS tmp_storno_roba;

    DO RELEASE_LOCK('lock_sp_racun_unos_json');

    SET @proba_sifra = v_sifra_tabele_novi;

END$$

CREATE PROCEDURE erp.magacin_proba()
BEGIN
    DECLARE v_sifra INT DEFAULT NULL;
    DECLARE v_kupac INT DEFAULT NULL;
    DECLARE v_radnik INT DEFAULT 0;
    DECLARE v_q DECIMAL(15,3);
    DECLARE v_vp INT;
    DECLARE v_mp INT;
    DECLARE v_racuna_prije INT;
    DECLARE v_prometa_prije INT;
    DECLARE v_lock INT DEFAULT 0;
    DECLARE v_header JSON;
    DECLARE v_stavka JSON;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        DO RELEASE_LOCK('lock_sp_racun_unos_json');
        RESIGNAL;
    END;

    -- Dok traje proba niko drugi ne moze unijeti racun
    SELECT GET_LOCK('lock_sp_racun_unos_json', 10) INTO v_lock;
    IF v_lock <> 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Neko upravo unosi racun. Pokusajte ponovo.';
    END IF;

    SELECT COUNT(*) INTO v_racuna_prije FROM ziralni.racun_gl;
    SELECT COUNT(*) INTO v_prometa_prije FROM erp.magacin_promet;

    SELECT p.sifra_proizvoda, p.kolicina_proizvoda
    INTO v_sifra, v_q
    FROM ziralni.proizvodi p
    JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
    WHERE a.vrsta = 2 AND a.sirovina_da = 0 AND p.kolicina_proizvoda >= 10 AND p.VPC > 0
    ORDER BY p.sifra_proizvoda
    LIMIT 1;

    SELECT MIN(sifra_partnera) INTO v_kupac FROM ziralni.partneri WHERE sifra_partnera > 0;
    SELECT IFNULL(MIN(radnik_id), 0) INTO v_radnik FROM erp.radnici;

    IF v_sifra IS NULL OR v_kupac IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Nema artikla ili kupca za probu.';
    END IF;

    DROP TEMPORARY TABLE IF EXISTS tmp_proba;
    CREATE TEMPORARY TABLE tmp_proba
    (
        rb INT PRIMARY KEY, korak VARCHAR(30), treba_m2 DECIMAL(15,3),
        ziralni DECIMAL(15,3), erp DECIMAL(15,3), m2 DECIMAL(15,3), m3 DECIMAL(15,3),
        prenosnica DECIMAL(15,3)
    ) ENGINE=InnoDB;

    SET v_header = JSON_OBJECT(
        'vrsta_racuna', 'z', 'sifra_kupca', v_kupac, 'datum_racuna', DATE_FORMAT(CURDATE(), '%Y-%m-%d'),
        'ukupno', 23.40, 'sifra_radnika', v_radnik, 'slovima', 'PROBA',
        'valuta', DATE_FORMAT(CURDATE(), '%Y-%m-%d'), 'datum_isporuke', DATE_FORMAT(CURDATE(), '%Y-%m-%d'),
        'napomena', 'PROBA', 'rabat_km', 0, 'vreme', DATE_FORMAT(NOW(), '%Y-%m-%dT%H:%i:%s'),
        'VP_vrednost', 20, 'vp_vrednost_original', 20, 'vrsta_racuna_novi', 2, 'vrsta_racuna_pod', 10,
        'VP_1', 0, 'VP_2', 0, 'sifra_terena', 0);
    SET v_stavka = JSON_OBJECT(
        'sifra_proizvoda', v_sifra, 'cijena_proizvoda', 10, 'prodajna_cijena', 11.70, 'kolicina', 1,
        'vpc', 10, 'vpc_bez_rabata', 10, 'pdv_po_artiklu', 1.70, 'nabavna_cijena_proizvoda', 0);

    START TRANSACTION;

    -- Isti proizvod je namjerno dva puta na racunu (1 + 1)
    CALL erp.racuni_unos_proba(JSON_OBJECT('header', v_header, 'items', JSON_ARRAY(v_stavka, v_stavka)));
    SET v_vp = @proba_sifra;

    INSERT INTO tmp_proba
    SELECT 1, '1 VP racun (2)', v_q - 2,
           (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_sifra),
           (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_sifra),
           (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_sifra),
           IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 3 AND sifra_proizvoda = v_sifra), 0),
           IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.prenosnica_vp_mp WHERE sifra_proizvoda = v_sifra), 0);

    CALL erp.racuni_unos_proba(JSON_OBJECT(
        'header', JSON_SET(v_header, '$.vrsta_racuna_novi', 1, '$.vrsta_racuna', 'g'),
        'items', JSON_ARRAY(v_stavka, v_stavka)));
    SET v_mp = @proba_sifra;

    INSERT INTO tmp_proba
    SELECT 2, '2 MP racun (2)', v_q - 4,
           (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_sifra),
           (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_sifra),
           (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_sifra),
           IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 3 AND sifra_proizvoda = v_sifra), 0),
           IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.prenosnica_vp_mp WHERE sifra_proizvoda = v_sifra), 0);

    CALL erp.racuni_unos_storno_proba(v_mp);

    INSERT INTO tmp_proba
    SELECT 3, '3 Storno MP', v_q - 2,
           (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_sifra),
           (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_sifra),
           (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_sifra),
           IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 3 AND sifra_proizvoda = v_sifra), 0),
           IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.prenosnica_vp_mp WHERE sifra_proizvoda = v_sifra), 0);

    CALL erp.racuni_unos_storno_proba(v_vp);

    INSERT INTO tmp_proba
    SELECT 4, '4 Storno VP', v_q,
           (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_sifra),
           (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_sifra),
           (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_sifra),
           IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 3 AND sifra_proizvoda = v_sifra), 0),
           IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.prenosnica_vp_mp WHERE sifra_proizvoda = v_sifra), 0);

    -- Rezultat 1: stanja po koracima
    SELECT korak, treba_m2, ziralni, erp, m2, m3, prenosnica,
           IF(ziralni = treba_m2 AND erp = treba_m2 AND m2 = treba_m2 AND m3 = 0
              AND prenosnica = IF(rb = 2, 2, 0), 'OK', 'GRESKA') AS ocjena
    FROM tmp_proba
    ORDER BY rb;

    -- Rezultat 2: upisani promet (treba 8 redova)
    SELECT magacin_id, magacin_veza_id, sifra_proizvoda, vrsta_dokumenta, broj_dokumenta,
           ulaz, izlaz, nabavna_cijena, prodajna_cijena
    FROM erp.magacin_promet
    WHERE vrsta_dokumenta <> 'POCETNO' AND sifra_proizvoda = v_sifra
    ORDER BY promet_id DESC
    LIMIT 8;

    ROLLBACK;
    DO RELEASE_LOCK('lock_sp_racun_unos_json');

    -- Rezultat 3: sve je ponisteno
    SELECT
        IF((SELECT COUNT(*) FROM ziralni.racun_gl) = v_racuna_prije
           AND (SELECT COUNT(*) FROM erp.magacin_promet) = v_prometa_prije
           AND (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_sifra) = v_q,
           'OK, nista nije ostalo u bazi', 'GRESKA: provjeriti bazu') AS ponistavanje;
END$$

DELIMITER ;

CALL erp.magacin_proba();

DROP PROCEDURE IF EXISTS erp.magacin_proba;
DROP PROCEDURE IF EXISTS erp.racuni_unos_proba;
DROP PROCEDURE IF EXISTS erp.racuni_unos_storno_proba;
