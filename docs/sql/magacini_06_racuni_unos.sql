-- =====================================================================
-- MAGACINI 2027: erp.racuni_unos
-- Preuzeto iz baze (dump 29.12.2026) i dopunjeno magacinima:
--   VP racun = izlaz iz magacina 2
--   MP racun = automatski prenos 2 -> 3 (koliko fali) + izlaz iz magacina 3
-- Ulaz (JSON) i odgovor procedure su isti kao prije.
-- =====================================================================

DROP PROCEDURE IF EXISTS erp.racuni_unos;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.racuni_unos(IN p_podaci JSON)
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

    START TRANSACTION;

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

    COMMIT;

    DROP TEMPORARY TABLE IF EXISTS tmp_racun_roba;

    DO RELEASE_LOCK('lock_sp_racun_unos_json');

    SELECT
        0 AS kod,
        'Racun je uspjesno sacuvan.' AS poruka,
        v_sifra_tabele AS sifra_tabele,
        v_broj_racuna AS broj_racuna;

END$$

DELIMITER ;
