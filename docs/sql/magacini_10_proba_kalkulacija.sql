-- =====================================================================
-- MAGACINI 2027: PROBA kalkulacija i proizvodnje bez trajnog upisa
-- Pokrenuti POSLIJE magacini_09, dok niko ne radi u programu.
-- Sve se na kraju ponistava (ROLLBACK), a proba_ procedure se brisu.
-- =====================================================================

DROP PROCEDURE IF EXISTS erp.magacin_proba;
DROP PROCEDURE IF EXISTS erp.proba_kalkulacija_unos_podataka;
DROP PROCEDURE IF EXISTS erp.proba_kalkulacija_unos_storno;
DROP PROCEDURE IF EXISTS erp.proba_kalkulacija_unos_storno_stavke;
DROP PROCEDURE IF EXISTS erp.proba_radni_nalog_magacin_1_magacin_2_prenos;
DROP PROCEDURE IF EXISTS erp.proba_proizvodi_unos_podataka_magacin_1;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.proba_kalkulacija_unos_podataka(
    IN p_json JSON
)
BEGIN

    DECLARE v_glavna INT;
    DECLARE v_naredna INT;
    DECLARE v_zt_sifra INT;
    DECLARE v_lock INT DEFAULT 0;

    DECLARE v_i INT DEFAULT 0;
    DECLARE v_j INT DEFAULT 0;
    DECLARE v_count INT DEFAULT 0;
    DECLARE v_broj_zt INT DEFAULT 0;
    DECLARE v_broj_stavki_zt INT DEFAULT 0;


    DECLARE v_datum DATE;
    DECLARE v_dobavljac INT;
    DECLARE v_broj_racuna VARCHAR(254);
    DECLARE v_ukupno DECIMAL(13,2);
    DECLARE v_ukupno_rab DECIMAL(10,3);
    DECLARE v_valuta DATE;
    DECLARE v_kalk_robe SMALLINT;
    DECLARE v_pdv TINYINT;
    DECLARE v_vp_vrednost DECIMAL(10,2);
    DECLARE v_duzi_se DECIMAL(13,2);


    DECLARE v_sifra_proizvoda INT UNSIGNED;
    DECLARE v_kolicina DECIMAL(10,3);
    DECLARE v_cijena DECIMAL(13,5);
    DECLARE v_rabat DECIMAL(10,3);
    DECLARE v_fakturisana DECIMAL(13,5);
    DECLARE v_nabavna DECIMAL(13,5);
    DECLARE v_vpc DECIMAL(10,2);
    DECLARE v_akcijski_rabat DECIMAL(10,3);
    DECLARE v_stornirano INT;


    DECLARE v_zt_iznos DECIMAL(13,2);
    DECLARE v_zt_pdv DECIMAL(13,2);
    DECLARE v_zt_datum DATE;
    DECLARE v_zt_dobavljac INT;
    DECLARE v_zt_broj VARCHAR(254);
    DECLARE v_zt_tip VARCHAR(4);
    DECLARE v_zt_duzi_se DECIMAL(13,2);
    DECLARE v_zt_kalk_robe SMALLINT;


    DECLARE v_zt_naziv VARCHAR(254);
    DECLARE v_stavka_iznos DECIMAL(13,2);
    DECLARE v_stavka_pdv DECIMAL(13,3);
    DECLARE v_stavka_ino_pdv INT;
    DECLARE v_zbir_stavki DECIMAL(15,2);

    DECLARE v_ukupno_stavki_zt INT DEFAULT 0;


    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN

        ROLLBACK;

        IF v_lock = 1 THEN
            DO RELEASE_LOCK('ziralni_kalkulacija_unos');
        END IF;

        RESIGNAL;

    END;





    IF p_json IS NULL
       OR JSON_TYPE(p_json) <> 'OBJECT' THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravan JSON';

    END IF;

    IF COALESCE(
        JSON_TYPE(JSON_EXTRACT(p_json, '$.stavke')),
        ''
    ) <> 'ARRAY' THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Stavke moraju biti JSON niz';

    END IF;

    IF JSON_CONTAINS_PATH(
        p_json,
        'one',
        '$.zavisni_troskovi'
    ) = 1
    AND COALESCE(
        JSON_TYPE(
            JSON_EXTRACT(p_json, '$.zavisni_troskovi')
        ),
        ''
    ) <> 'ARRAY' THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravan niz zavisnih troskova';

    END IF;





    SELECT GET_LOCK('ziralni_kalkulacija_unos', 10)
    INTO v_lock;

    IF COALESCE(v_lock, 0) <> 1 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Kalkulacija je zauzeta';

    END IF;

    -- PROBA: bez START TRANSACTION





    SELECT COALESCE(MAX(sifra_kalkulacije), 0) + 1
    INTO v_glavna
    FROM ziralni.kalkulacija_gl;

    SET v_naredna = v_glavna;





    SET v_datum = JSON_UNQUOTE(
        JSON_EXTRACT(p_json, '$.datum_kalkulacije')
    );

    SET v_dobavljac = JSON_EXTRACT(
        p_json, '$.sifra_dobavljaca'
    );

    SET v_broj_racuna = COALESCE(
        JSON_UNQUOTE(
            JSON_EXTRACT(p_json, '$.broj_racuna')
        ),
        '0'
    );

    SET v_ukupno = COALESCE(
        JSON_EXTRACT(p_json, '$.ukupno_km'), 0
    );

    SET v_ukupno_rab = COALESCE(
        JSON_EXTRACT(p_json, '$.ukupno_rab'), 0
    );

    SET v_valuta = JSON_UNQUOTE(
        JSON_EXTRACT(p_json, '$.valuta')
    );

    SET v_kalk_robe = COALESCE(
        JSON_EXTRACT(p_json, '$.kalkulacija_robe'), 0
    );

    SET v_pdv = COALESCE(
        JSON_EXTRACT(p_json, '$.u_sistemu_pdv'), 1
    );

    SET v_vp_vrednost = COALESCE(
        JSON_EXTRACT(p_json, '$.vp_vrednost'), 0
    );

    SET v_duzi_se = COALESCE(
        JSON_EXTRACT(p_json, '$.duzi_se_za_iznos'),
        v_ukupno
    );

    IF v_datum IS NULL
       OR v_dobavljac IS NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nedostaju podaci zaglavlja';

    END IF;





    INSERT INTO ziralni.kalkulacija_gl
    (
        sifra_kalkulacije,
        datum_kalkulacije,
        sifra_dobavljaca,
        broj_racuna,
        ukupno_km,
        ukupno_rab,
        datum_unosa_kalkulacije,
        duzi_se_za_iznos,
        racun_placen,
        vreme,
        vrsta_kalkulacije,
        valuta,
        veza,
        kalkulacija_robe,
        vp_vrednost,
        u_sistemu_pdv,
        sifra_knjizenja,
        sinhronizovano,
        tip_dokumenta_el_kuf
    )
    VALUES
    (
        v_glavna,
        v_datum,
        v_dobavljac,
        v_broj_racuna,
        v_ukupno,
        v_ukupno_rab,
        CURRENT_DATE(),
        v_duzi_se,
        0,
        NOW(),
        'KALK',
        v_valuta,
        '0',
        v_kalk_robe,
        v_vp_vrednost,
        v_pdv,
        0,
        0,
        '01'
    );





    SET v_count = JSON_LENGTH(p_json, '$.stavke');
    SET v_i = 0;

    WHILE v_i < v_count DO

        SET v_sifra_proizvoda = JSON_EXTRACT(
            p_json,
            CONCAT('$.stavke[', v_i, '].sifra_proizvoda')
        );

        SET v_kolicina = JSON_EXTRACT(
            p_json,
            CONCAT('$.stavke[', v_i, '].kolicina')
        );

        SET v_cijena = JSON_EXTRACT(
            p_json,
            CONCAT('$.stavke[', v_i, '].cijena')
        );

        SET v_rabat = COALESCE(
            JSON_EXTRACT(
                p_json,
                CONCAT('$.stavke[', v_i, '].rabat')
            ), 0
        );

        SET v_fakturisana = JSON_EXTRACT(
            p_json,
            CONCAT('$.stavke[', v_i, '].fakturisana_cijena')
        );

        SET v_nabavna = COALESCE(
            JSON_EXTRACT(
                p_json,
                CONCAT('$.stavke[', v_i, '].nasa_ulazna_cijena')
            ),
            v_fakturisana
        );

        SET v_vpc = COALESCE(
            JSON_EXTRACT(
                p_json,
                CONCAT('$.stavke[', v_i, '].vpc')
            ), 0
        );

        SET v_akcijski_rabat = COALESCE(
            JSON_EXTRACT(
                p_json,
                CONCAT('$.stavke[', v_i, '].akcijski_rabat')
            ), 0
        );

        SET v_stornirano = COALESCE(
            JSON_EXTRACT(
                p_json,
                CONCAT('$.stavke[', v_i, '].stornirano')
            ), 0
        );

        IF v_sifra_proizvoda IS NULL
           OR v_kolicina IS NULL
           OR v_kolicina <= 0
           OR v_fakturisana IS NULL
           OR v_fakturisana < 0
           OR v_nabavna IS NULL
           OR v_nabavna < 0
           OR v_vpc < 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Neispravna stavka kalkulacije';

        END IF;



        INSERT INTO ziralni.kalkulacija_po
        (
            sifra_kalkulacije,
            sifra_proizvoda,
            kolicina,
            cijena,
            rabat,
            fakturisana_cijena,
            vpc,
            nasa_ulazna_cijena,
            akcijski_rabat,
            stornirano,
            sinhronizovano
        )
        VALUES
        (
            v_glavna,
            v_sifra_proizvoda,
            v_kolicina,
            v_cijena,
            v_rabat,
            v_fakturisana,
            v_vpc,
            v_nabavna,
            v_akcijski_rabat,
            v_stornirano,
            0
        );






        UPDATE erp.artikli
        SET
            cijena_bez = CASE
                WHEN COALESCE(kolicina_proizvoda, 0) <= 0
                    THEN v_nabavna
                ELSE
                    (
                        kolicina_proizvoda
                        * COALESCE(cijena_bez, 0)
                        + v_kolicina * v_nabavna
                    )
                    /
                    (kolicina_proizvoda + v_kolicina)
            END,

            kolicina_proizvoda =
                COALESCE(kolicina_proizvoda, 0)
                + v_kolicina,

            vpc = CASE
                WHEN v_kalk_robe = 2
                    THEN v_vpc
                ELSE vpc
            END

        WHERE sifra_proizvoda = v_sifra_proizvoda;

        IF ROW_COUNT() <> 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Artikal ne postoji u ERP';

        END IF;






        UPDATE ziralni.proizvodi
        SET
            cijena_bez = CASE
                WHEN COALESCE(kolicina_proizvoda, 0) <= 0
                    THEN v_nabavna
                ELSE
                    (
                        kolicina_proizvoda
                        * COALESCE(cijena_bez, 0)
                        + v_kolicina * v_nabavna
                    )
                    /
                    (kolicina_proizvoda + v_kolicina)
            END,

            kolicina_proizvoda =
                COALESCE(kolicina_proizvoda, 0)
                + v_kolicina,

            VPC = CASE
                WHEN v_kalk_robe = 2
                    THEN v_vpc
                ELSE VPC
            END

        WHERE sifra_proizvoda = v_sifra_proizvoda;

        IF ROW_COUNT() <> 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Artikal ne postoji u ziralni';

        END IF;

        -- MAGACINI
        CALL erp.magacin_promet_knjizenje(
            v_datum, 2, NULL, v_sifra_proizvoda, 'KALK', v_glavna,
            CONCAT('KALK-', v_glavna, '/', RIGHT(YEAR(CURDATE()), 2)),
            v_kolicina, 0, v_nabavna, v_vpc
        );

        SET v_i = v_i + 1;

    END WHILE;






    SET v_broj_zt = COALESCE(
        JSON_LENGTH(p_json, '$.zavisni_troskovi'), 0
    );

    SET v_i = 0;

    WHILE v_i < v_broj_zt DO




        SET v_naredna = v_naredna + 1;
        SET v_zt_sifra = v_naredna;



        SET v_zt_iznos = JSON_EXTRACT(
            p_json,
            CONCAT(
                '$.zavisni_troskovi[',
                v_i,
                '].ukupno_km'
            )
        );

        SET v_zt_pdv = COALESCE(
            JSON_EXTRACT(
                p_json,
                CONCAT(
                    '$.zavisni_troskovi[',
                    v_i,
                    '].ukupno_pdv'
                )
            ), 0
        );

        SET v_zt_datum = JSON_UNQUOTE(
            JSON_EXTRACT(
                p_json,
                CONCAT(
                    '$.zavisni_troskovi[',
                    v_i,
                    '].datum'
                )
            )
        );

        SET v_zt_dobavljac = JSON_EXTRACT(
            p_json,
            CONCAT(
                '$.zavisni_troskovi[',
                v_i,
                '].sifra_dobavljaca'
            )
        );

        SET v_zt_broj = JSON_UNQUOTE(
            JSON_EXTRACT(
                p_json,
                CONCAT(
                    '$.zavisni_troskovi[',
                    v_i,
                    '].broj_racuna'
                )
            )
        );

        SET v_zt_tip = JSON_UNQUOTE(
            JSON_EXTRACT(
                p_json,
                CONCAT(
                    '$.zavisni_troskovi[',
                    v_i,
                    '].tip_dokumenta_el_kuf'
                )
            )
        );

        SET v_zt_duzi_se = COALESCE(
            JSON_EXTRACT(
                p_json,
                CONCAT(
                    '$.zavisni_troskovi[',
                    v_i,
                    '].duzi_se_za_iznos'
                )
            ),
            v_zt_iznos
        );

        SET v_zt_kalk_robe = COALESCE(
            JSON_EXTRACT(
                p_json,
                CONCAT(
                    '$.zavisni_troskovi[',
                    v_i,
                    '].kalkulacija_robe'
                )
            ), 0
        );



        IF v_zt_iznos IS NULL
           OR v_zt_iznos < 0
           OR v_zt_dobavljac IS NULL
           OR v_zt_broj IS NULL
           OR v_zt_duzi_se < 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Neispravan zavisan trosak';

        END IF;



        IF COALESCE(
            JSON_TYPE(
                JSON_EXTRACT(
                    p_json,
                    CONCAT(
                        '$.zavisni_troskovi[',
                        v_i,
                        '].stavke'
                    )
                )
            ),
            ''
        ) <> 'ARRAY' THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Nedostaju stavke zavisnog troska';

        END IF;

        SET v_broj_stavki_zt = JSON_LENGTH(
            p_json,
            CONCAT(
                '$.zavisni_troskovi[',
                v_i,
                '].stavke'
            )
        );

        IF v_broj_stavki_zt = 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Prazna faktura zavisnog troska';

        END IF;





        INSERT INTO ziralni.kalkulacija_gl
        (
            sifra_kalkulacije,
            datum_kalkulacije,
            sifra_dobavljaca,
            broj_racuna,
            ukupno_km,
            ukupno_rab,
            datum_unosa_kalkulacije,
            duzi_se_za_iznos,
            racun_placen,
            vreme,
            vrsta_kalkulacije,
            valuta,
            veza,
            kalkulacija_robe,
            vp_vrednost,
            u_sistemu_pdv,
            sifra_knjizenja,
            sinhronizovano,
            tip_dokumenta_el_kuf
        )
        VALUES
        (
            v_zt_sifra,
            COALESCE(v_zt_datum, v_datum),
            v_zt_dobavljac,
            v_zt_broj,
            v_zt_iznos,
            0,
            CURRENT_DATE(),
            v_zt_duzi_se,
            0,
            NOW(),
            'ZT',
            v_valuta,
            '0',
            v_zt_kalk_robe,
            0,
            v_pdv,
            0,
            0,
            COALESCE(v_zt_tip, '01')
        );





        SET v_j = 0;
        SET v_zbir_stavki = 0;

        WHILE v_j < v_broj_stavki_zt DO

            SET v_zt_naziv = JSON_UNQUOTE(
                JSON_EXTRACT(
                    p_json,
                    CONCAT(
                        '$.zavisni_troskovi[',
                        v_i,
                        '].stavke[',
                        v_j,
                        '].naziv_troska'
                    )
                )
            );

            SET v_stavka_iznos = JSON_EXTRACT(
                p_json,
                CONCAT(
                    '$.zavisni_troskovi[',
                    v_i,
                    '].stavke[',
                    v_j,
                    '].iznos'
                )
            );

            SET v_stavka_pdv = COALESCE(
                JSON_EXTRACT(
                    p_json,
                    CONCAT(
                        '$.zavisni_troskovi[',
                        v_i,
                        '].stavke[',
                        v_j,
                        '].iznos_pdv'
                    )
                ), 0
            );

            SET v_stavka_ino_pdv = COALESCE(
                JSON_EXTRACT(
                    p_json,
                    CONCAT(
                        '$.zavisni_troskovi[',
                        v_i,
                        '].stavke[',
                        v_j,
                        '].ino_pdv'
                    )
                ), 0
            );



            IF v_stavka_iznos IS NULL
               OR v_stavka_iznos < 0
               OR v_zt_naziv IS NULL
               OR TRIM(v_zt_naziv) = '' THEN

                SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT =
                    'Neispravna stavka zavisnog troska';

            END IF;

            SET v_zbir_stavki =
                v_zbir_stavki + v_stavka_iznos;



            INSERT INTO ziralni.zavisan_trosak
            (
                sifra_kalkulacije,
                naziv_troska,
                ukupno_km,
                ukupno_pdv,
                sifra_zavisnog_troska,
                vrsta_pdv,
                sinhronizovano
            )
            VALUES
            (
                v_glavna,
                v_zt_naziv,
                v_stavka_iznos,
                v_stavka_pdv,
                v_zt_sifra,
                v_stavka_ino_pdv,
                0
            );

            SET v_ukupno_stavki_zt =
                v_ukupno_stavki_zt + 1;

            SET v_j = v_j + 1;

        END WHILE;





        IF ABS(v_zbir_stavki - v_zt_iznos) > 0.02 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Zbir stavki zavisnog troska ne odgovara fakturi';

        END IF;

        SET v_i = v_i + 1;

    END WHILE;





    -- PROBA: bez COMMIT

    DO RELEASE_LOCK('ziralni_kalkulacija_unos');
    SET v_lock = 0;





  SET @proba_sifra = v_glavna;

END$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.proba_kalkulacija_unos_storno(
    IN p_sifra_kalkulacije INT
)
BEGIN
    DECLARE v_lock INT DEFAULT 0;
    DECLARE v_postoji INT DEFAULT 0;
    DECLARE v_stornirana INT DEFAULT 0;
    DECLARE v_vrsta VARCHAR(20);

    DECLARE v_nova_sifra INT;
    DECLARE v_sljedeca_sifra INT;
    DECLARE v_nova_zt_sifra INT;
    DECLARE v_stara_zt_sifra INT;

    DECLARE v_proizvod INT;
    DECLARE v_kolicina DECIMAL(10,3);
    DECLARE v_nabavna DECIMAL(16,8);

    DECLARE v_broj INT DEFAULT 0;
    DECLARE v_zt_broj INT DEFAULT 0;
    DECLARE v_done INT DEFAULT 0;

    DECLARE v_nova_cijena DECIMAL(24,8);
    DECLARE v_trenutna_kolicina DECIMAL(18,3);
    DECLARE v_trenutna_cijena DECIMAL(16,5);
    DECLARE v_poruka VARCHAR(128);

    -- KURSOR ZA STAVKE KALKULACIJE

    DECLARE cur_stavke CURSOR FOR
        SELECT
            sifra_proizvoda,
            kolicina,
            COALESCE(nasa_ulazna_cijena, fakturisana_cijena)
        FROM ziralni.kalkulacija_po
        WHERE sifra_kalkulacije = p_sifra_kalkulacije
        ORDER BY sifra_tbl;

    -- KURSOR ZA ZAVISNE TROSKOVE

    DECLARE cur_zt CURSOR FOR
        SELECT DISTINCT sifra_zavisnog_troska
        FROM ziralni.zavisan_trosak
        WHERE sifra_kalkulacije = p_sifra_kalkulacije
        ORDER BY sifra_zavisnog_troska;

    DECLARE CONTINUE HANDLER FOR NOT FOUND
        SET v_done = 1;

    -- AUTOMATSKI ROLLBACK KOD GRESKE

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;

        IF v_lock = 1 THEN
            DO RELEASE_LOCK('erp_kalkulacija_storno');
        END IF;

        RESIGNAL;
    END;

    -- =====================================================
    -- 1. PROVJERA PARAMETRA
    -- =====================================================

    IF p_sifra_kalkulacije IS NULL
       OR p_sifra_kalkulacije <= 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravna sifra kalkulacije';

    END IF;

    -- =====================================================
    -- 2. ZAKLJUCAVANJE STORNA
    -- =====================================================

    SELECT GET_LOCK('erp_kalkulacija_storno', 10)
    INTO v_lock;

    IF COALESCE(v_lock, 0) <> 1 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nije moguce zakljucati storno';

    END IF;

    -- PROBA: bez START TRANSACTION

    -- =====================================================
    -- 3. PROVJERA ORIGINALNE KALKULACIJE
    -- =====================================================

    SELECT COUNT(*)
    INTO v_postoji
    FROM ziralni.kalkulacija_gl
    WHERE sifra_kalkulacije = p_sifra_kalkulacije;

    IF v_postoji = 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Kalkulacija ne postoji';

    END IF;

    SET v_done = 0;

    SELECT
        kalkulacija_stornirana,
        vrsta_kalkulacije
    INTO
        v_stornirana,
        v_vrsta
    FROM ziralni.kalkulacija_gl
    WHERE sifra_kalkulacije = p_sifra_kalkulacije
    FOR UPDATE;

    -- PROVJERA DA LI JE VEC STORNIRANA

    IF COALESCE(v_stornirana, 0) <> 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Kalkulacija je vec stornirana';

    END IF;

    -- DOZVOLJEN STORNO SAMO GLAVNE KALKULACIJE

    IF COALESCE(TRIM(v_vrsta), '') <> 'KALK' THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Dozvoljen je storno samo glavne KALK';

    END IF;

    -- =====================================================
    -- 4. ODREDJIVANJE NOVE SIFRE STORNA
    -- =====================================================

    SELECT COALESCE(MAX(sifra_kalkulacije), 0) + 1
    INTO v_sljedeca_sifra
    FROM ziralni.kalkulacija_gl;

    SET v_nova_sifra = v_sljedeca_sifra;

    SET v_sljedeca_sifra = v_sljedeca_sifra + 1;

    -- =====================================================
    -- 5. STORNO GLAVNOG DOKUMENTA
    -- vrsta_kalkulacije = KO
    -- tip_dokumenta_el_kuf = 06
    -- =====================================================

    INSERT INTO ziralni.kalkulacija_gl (
        sifra_kalkulacije,
        datum_kalkulacije,
        sifra_dobavljaca,
        broj_racuna,
        ukupno_km,
        ukupno_rab,
        datum_unosa_kalkulacije,
        duzi_se_za_iznos,
        racun_placen,
        vreme,
        vrsta_kalkulacije,
        valuta,
        veza,
        kalkulacija_robe,
        vp_vrednost,
        u_sistemu_pdv,
        sifra_knjizenja,
        sinhronizovano,
        tip_dokumenta_el_kuf,
        broj_kufa_za_vodjenje_evidencije,
        kalkulacija_stornirana
    )
    SELECT
        v_nova_sifra,
        CURDATE(),
        sifra_dobavljaca,
        broj_racuna,
        -ukupno_km,
        -ukupno_rab,
        CURDATE(),
        -duzi_se_za_iznos,
        0,
        NOW(),
        'KO',
        valuta,
        CAST(p_sifra_kalkulacije AS CHAR),
        kalkulacija_robe,
        -vp_vrednost,
        u_sistemu_pdv,
        0,
        0,
        '06',
        broj_kufa_za_vodjenje_evidencije,
        0
    FROM ziralni.kalkulacija_gl
    WHERE sifra_kalkulacije = p_sifra_kalkulacije;

    -- =====================================================
    -- 6. STORNO STAVKI KALKULACIJE
    -- KOLICINA IDE U MINUS
    -- CIJENE OSTAJU POZITIVNE
    -- =====================================================

    INSERT INTO ziralni.kalkulacija_po (
        sifra_kalkulacije,
        sifra_proizvoda,
        kolicina,
        cijena,
        rabat,
        fakturisana_cijena,
        vpc,
        nasa_ulazna_cijena,
        akcijski_rabat,
        stornirano,
        sinhronizovano
    )
    SELECT
        v_nova_sifra,
        sifra_proizvoda,
        -kolicina,
        cijena,
        rabat,
        fakturisana_cijena,
        vpc,
        nasa_ulazna_cijena,
        akcijski_rabat,
        0,
        0
    FROM ziralni.kalkulacija_po
    WHERE sifra_kalkulacije = p_sifra_kalkulacije;

    -- =====================================================
    -- 7. VRACANJE KOLICINA I NABAVNIH CIJENA
    -- =====================================================

    SET v_done = 0;

    OPEN cur_stavke;

    stavke_loop: LOOP

        FETCH cur_stavke
        INTO v_proizvod, v_kolicina, v_nabavna;

        IF v_done = 1 THEN
            LEAVE stavke_loop;
        END IF;

        IF v_kolicina IS NULL
           OR v_kolicina <= 0
           OR v_nabavna IS NULL THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Neispravna stavka za storno';

        END IF;

        -- =================================================
        -- 7.1 ERP ARTIKLI
        -- =================================================

        SET v_done = 0;

        SELECT
            kolicina_proizvoda,
            cijena_bez
        INTO
            v_trenutna_kolicina,
            v_trenutna_cijena
        FROM erp.artikli
        WHERE sifra_proizvoda = v_proizvod
        FOR UPDATE;

        IF v_done = 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Artikal ne postoji u ERP';

        END IF;

        IF v_trenutna_kolicina IS NULL
           OR v_trenutna_kolicina < v_kolicina THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Nedovoljno stanje artikla u ERP';

        END IF;

        -- OBRNUTI PONDER NABAVNE CIJENE

        IF v_trenutna_kolicina > v_kolicina THEN

            SET v_nova_cijena =
                (
                    v_trenutna_kolicina
                    * COALESCE(v_trenutna_cijena, 0)
                    - v_kolicina * v_nabavna
                )
                /
                (v_trenutna_kolicina - v_kolicina);

        ELSE

            -- AKO NOVO STANJE POSTAJE 0,
            -- ZADRZAVA SE POSTOJECA NABAVNA CIJENA

            SET v_nova_cijena =
                COALESCE(v_trenutna_cijena, 0);

        END IF;

        -- PROVJERA NEGATIVNE NABAVNE CIJENE

        IF v_nova_cijena < 0 THEN

            SET v_poruka = CONCAT(
                'STORNO PREKINUT - ERP artikal ',
                v_proizvod,
                ': negativna nabavna cijena'
            );

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = v_poruka;

        END IF;

        -- AZURIRANJE ERP ARTIKLA

        UPDATE erp.artikli
        SET
            cijena_bez = ROUND(v_nova_cijena, 5),
            kolicina_proizvoda =
                kolicina_proizvoda - v_kolicina
        WHERE sifra_proizvoda = v_proizvod;

        IF ROW_COUNT() <> 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Greska azuriranja ERP artikla';

        END IF;

        -- =================================================
        -- 7.2 ZIRALNI PROIZVODI
        -- =================================================

        SET v_done = 0;

        SELECT
            kolicina_proizvoda,
            cijena_bez
        INTO
            v_trenutna_kolicina,
            v_trenutna_cijena
        FROM ziralni.proizvodi
        WHERE sifra_proizvoda = v_proizvod
        FOR UPDATE;

        IF v_done = 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Artikal ne postoji u ZIRALNI';

        END IF;

        IF v_trenutna_kolicina IS NULL
           OR v_trenutna_kolicina < v_kolicina THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Nedovoljno stanje artikla u ZIRALNI';

        END IF;

        -- OBRNUTI PONDER NABAVNE CIJENE

        IF v_trenutna_kolicina > v_kolicina THEN

            SET v_nova_cijena =
                (
                    v_trenutna_kolicina
                    * COALESCE(v_trenutna_cijena, 0)
                    - v_kolicina * v_nabavna
                )
                /
                (v_trenutna_kolicina - v_kolicina);

        ELSE

            SET v_nova_cijena =
                COALESCE(v_trenutna_cijena, 0);

        END IF;

        -- PROVJERA NEGATIVNE NABAVNE CIJENE

        IF v_nova_cijena < 0 THEN

            SET v_poruka = CONCAT(
                'STORNO PREKINUT - ZIRALNI artikal ',
                v_proizvod,
                ': negativna nabavna cijena'
            );

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = v_poruka;

        END IF;

        -- AZURIRANJE ZIRALNI PROIZVODA

        UPDATE ziralni.proizvodi
        SET
            cijena_bez = ROUND(v_nova_cijena, 5),
            kolicina_proizvoda =
                kolicina_proizvoda - v_kolicina
        WHERE sifra_proizvoda = v_proizvod;

        IF ROW_COUNT() <> 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Greska azuriranja ZIRALNI artikla';

        END IF;

        -- MAGACINI
        CALL erp.magacin_promet_knjizenje(
            CURDATE(), 2, NULL, v_proizvod, 'KALK_STORNO', v_nova_sifra,
            CONCAT('KO-', v_nova_sifra, '/', RIGHT(YEAR(CURDATE()), 2)),
            0, v_kolicina, v_nabavna, NULL
        );

        SET v_broj = v_broj + 1;

    END LOOP;

    CLOSE cur_stavke;

    -- =====================================================
    -- 8. STORNO ZAVISNIH TROSKOVA
    -- =====================================================

    SET v_done = 0;

    OPEN cur_zt;

    zt_loop: LOOP

        FETCH cur_zt INTO v_stara_zt_sifra;

        IF v_done = 1 THEN
            LEAVE zt_loop;
        END IF;

        -- PROVJERA ORIGINALNOG ZT

        SELECT COUNT(*)
        INTO v_postoji
        FROM ziralni.kalkulacija_gl
        WHERE sifra_kalkulacije = v_stara_zt_sifra
          AND vrsta_kalkulacije = 'ZT'
          AND COALESCE(kalkulacija_stornirana, 0) = 0;

        IF v_postoji <> 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'ZT ne postoji ili je vec storniran';

        END IF;

        SET v_nova_zt_sifra = v_sljedeca_sifra;

        SET v_sljedeca_sifra = v_sljedeca_sifra + 1;

        -- =================================================
        -- 9. NEGATIVNI ZT DOKUMENT
        -- vrsta_kalkulacije = KO
        -- =================================================

        INSERT INTO ziralni.kalkulacija_gl (
            sifra_kalkulacije,
            datum_kalkulacije,
            sifra_dobavljaca,
            broj_racuna,
            ukupno_km,
            ukupno_rab,
            datum_unosa_kalkulacije,
            duzi_se_za_iznos,
            racun_placen,
            vreme,
            vrsta_kalkulacije,
            valuta,
            veza,
            kalkulacija_robe,
            vp_vrednost,
            u_sistemu_pdv,
            sifra_knjizenja,
            sinhronizovano,
            tip_dokumenta_el_kuf,
            broj_kufa_za_vodjenje_evidencije,
            kalkulacija_stornirana
        )
        SELECT
            v_nova_zt_sifra,
            CURDATE(),
            sifra_dobavljaca,
            broj_racuna,
            -ukupno_km,
            -ukupno_rab,
            CURDATE(),
            -duzi_se_za_iznos,
            0,
            NOW(),
            'KO',
            valuta,
            CAST(v_stara_zt_sifra AS CHAR),
            kalkulacija_robe,
            -vp_vrednost,
            u_sistemu_pdv,
            0,
            0,
            '06',
            broj_kufa_za_vodjenje_evidencije,
            0
        FROM ziralni.kalkulacija_gl
        WHERE sifra_kalkulacije = v_stara_zt_sifra;

        -- =================================================
        -- 10. NEGATIVNE STAVKE ZAVISNIH TROSKOVA
        -- =================================================

        INSERT INTO ziralni.zavisan_trosak (
            sifra_kalkulacije,
            naziv_troska,
            ukupno_km,
            ukupno_pdv,
            sifra_zavisnog_troska,
            vrsta_pdv,
            sinhronizovano
        )
        SELECT
            v_nova_sifra,
            naziv_troska,
            -ukupno_km,
            -ukupno_pdv,
            v_nova_zt_sifra,
            vrsta_pdv,
            0
        FROM ziralni.zavisan_trosak
        WHERE sifra_kalkulacije = p_sifra_kalkulacije
          AND sifra_zavisnog_troska = v_stara_zt_sifra;

        -- =================================================
        -- 11. OZNACAVANJE ORIGINALNOG ZT
        -- =================================================

        UPDATE ziralni.kalkulacija_gl
        SET kalkulacija_stornirana = 1
        WHERE sifra_kalkulacije = v_stara_zt_sifra
          AND kalkulacija_stornirana = 0;

        IF ROW_COUNT() <> 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Neuspjesno oznacavanje ZT';

        END IF;

        SET v_zt_broj = v_zt_broj + 1;

    END LOOP;

    CLOSE cur_zt;

    -- =====================================================
    -- 12. OZNACAVANJE ORIGINALNE KALKULACIJE
    -- =====================================================

    UPDATE ziralni.kalkulacija_gl
    SET kalkulacija_stornirana = 1
    WHERE sifra_kalkulacije = p_sifra_kalkulacije
      AND kalkulacija_stornirana = 0;

    IF ROW_COUNT() <> 1 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neuspjesno oznacavanje kalkulacije';

    END IF;

    -- =====================================================
    -- 13. POTVRDA TRANSAKCIJE
    -- =====================================================

    -- PROBA: bez COMMIT

    DO RELEASE_LOCK('erp_kalkulacija_storno');

    SET v_lock = 0;

    -- =====================================================
    -- 14. POVRATNI PODACI
    -- =====================================================

  SET @proba_sifra = v_nova_sifra;

END$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.proba_kalkulacija_unos_storno_stavke(
    IN p_json JSON
)
BEGIN
    DECLARE v_lock INT DEFAULT 0;
    DECLARE v_done INT DEFAULT 0;
    DECLARE v_nova_sifra INT;

    DECLARE v_i INT DEFAULT 0;
    DECLARE v_count INT DEFAULT 0;

    -- ZAGLAVLJE
    DECLARE v_datum DATE;
    DECLARE v_dobavljac INT;
    DECLARE v_broj_racuna VARCHAR(254);
    DECLARE v_ukupno DECIMAL(13,2);
    DECLARE v_ukupno_rab DECIMAL(10,3);
    DECLARE v_valuta DATE;
    DECLARE v_kalk_robe SMALLINT;
    DECLARE v_pdv TINYINT;
    DECLARE v_vp_vrednost DECIMAL(10,2);
    DECLARE v_duzi_se DECIMAL(13,2);
    DECLARE v_veza INT DEFAULT 0;
    DECLARE v_veza_ok INT DEFAULT 0;

    -- STAVKE
    DECLARE v_proizvod INT UNSIGNED;
    DECLARE v_kolicina DECIMAL(10,3);
    DECLARE v_cijena DECIMAL(13,5);
    DECLARE v_rabat DECIMAL(10,3);
    DECLARE v_fakturisana DECIMAL(13,5);
    DECLARE v_nabavna DECIMAL(13,5);
    DECLARE v_vpc DECIMAL(10,2);
    DECLARE v_akcijski_rabat DECIMAL(10,3);

    DECLARE v_nova_cijena DECIMAL(24,8);
    DECLARE v_trenutna_kolicina DECIMAL(18,3);
    DECLARE v_trenutna_cijena DECIMAL(16,5);
    DECLARE v_poruka VARCHAR(128);

    DECLARE CONTINUE HANDLER FOR NOT FOUND
        SET v_done = 1;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;

        IF v_lock = 1 THEN
            DO RELEASE_LOCK('erp_kalkulacija_storno');
        END IF;

        RESIGNAL;
    END;

    -- =====================================================
    -- 1. VALIDACIJA JSON-a
    -- =====================================================

    IF p_json IS NULL
       OR JSON_TYPE(p_json) <> 'OBJECT' THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravan JSON';

    END IF;

    IF COALESCE(JSON_TYPE(JSON_EXTRACT(p_json, '$.stavke')), '') <> 'ARRAY'
       OR JSON_LENGTH(p_json, '$.stavke') = 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Storno nema stavki';

    END IF;

    -- =====================================================
    -- 2. ZAKLJUCAVANJE STORNA (isti lock kao storno cijele)
    -- =====================================================

    SELECT GET_LOCK('erp_kalkulacija_storno', 10)
    INTO v_lock;

    IF COALESCE(v_lock, 0) <> 1 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nije moguce zakljucati storno';

    END IF;

    -- PROBA: bez START TRANSACTION

    -- =====================================================
    -- 3. PODACI ZAGLAVLJA
    -- =====================================================

    SET v_datum = JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.datum_kalkulacije'));
    SET v_dobavljac = JSON_EXTRACT(p_json, '$.sifra_dobavljaca');
    SET v_broj_racuna = COALESCE(
        JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.broj_racuna')), '0'
    );
    SET v_ukupno = ABS(COALESCE(JSON_EXTRACT(p_json, '$.ukupno_km'), 0));
    SET v_ukupno_rab = ABS(COALESCE(JSON_EXTRACT(p_json, '$.ukupno_rab'), 0));
    SET v_valuta = JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.valuta'));
    SET v_kalk_robe = COALESCE(JSON_EXTRACT(p_json, '$.kalkulacija_robe'), 0);
    SET v_pdv = COALESCE(JSON_EXTRACT(p_json, '$.u_sistemu_pdv'), 1);
    SET v_vp_vrednost = ABS(COALESCE(JSON_EXTRACT(p_json, '$.vp_vrednost'), 0));
    SET v_duzi_se = ABS(COALESCE(
        JSON_EXTRACT(p_json, '$.duzi_se_za_iznos'), v_ukupno
    ));

    IF v_datum IS NULL
       OR v_dobavljac IS NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nedostaju podaci zaglavlja';

    END IF;

    -- KALKULACIJA NA KOJU SE STORNO ODNOSI (OPCIONO, SAMO ZA PRACENJE)

    SET v_veza = COALESCE(JSON_EXTRACT(p_json, '$.veza'), 0);

    IF v_veza > 0 THEN

        SELECT COUNT(*)
        INTO v_veza_ok
        FROM ziralni.kalkulacija_gl
        WHERE sifra_kalkulacije = v_veza
          AND TRIM(vrsta_kalkulacije) = 'KALK'
          AND sifra_dobavljaca = v_dobavljac
          AND COALESCE(kalkulacija_stornirana, 0) = 0;

        IF v_veza_ok <> 1 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Kalkulacija na koju se storno odnosi ne postoji, nije istog dobavljaca ili je stornirana';

        END IF;

    END IF;

    -- =====================================================
    -- 4. NOVA SIFRA STORNA
    -- =====================================================

    SELECT COALESCE(MAX(sifra_kalkulacije), 0) + 1
    INTO v_nova_sifra
    FROM ziralni.kalkulacija_gl;

    -- =====================================================
    -- 5. STORNO DOKUMENT
    -- vrsta_kalkulacije = KO, tip_dokumenta_el_kuf = 06
    -- =====================================================

    INSERT INTO ziralni.kalkulacija_gl (
        sifra_kalkulacije,
        datum_kalkulacije,
        sifra_dobavljaca,
        broj_racuna,
        ukupno_km,
        ukupno_rab,
        datum_unosa_kalkulacije,
        duzi_se_za_iznos,
        racun_placen,
        vreme,
        vrsta_kalkulacije,
        valuta,
        veza,
        kalkulacija_robe,
        vp_vrednost,
        u_sistemu_pdv,
        sifra_knjizenja,
        sinhronizovano,
        tip_dokumenta_el_kuf,
        kalkulacija_stornirana
    )
    VALUES (
        v_nova_sifra,
        v_datum,
        v_dobavljac,
        v_broj_racuna,
        -v_ukupno,
        -v_ukupno_rab,
        CURDATE(),
        -v_duzi_se,
        0,
        NOW(),
        'KO',
        v_valuta,
        IF(v_veza > 0, CAST(v_veza AS CHAR), '0'),
        v_kalk_robe,
        -v_vp_vrednost,
        v_pdv,
        0,
        0,
        '06',
        0
    );

    -- =====================================================
    -- 6. STAVKE: UPIS (KOLICINA U MINUS) + SKIDANJE SA LAGERA
    -- =====================================================

    SET v_count = JSON_LENGTH(p_json, '$.stavke');
    SET v_i = 0;

    WHILE v_i < v_count DO

        SET v_proizvod = JSON_EXTRACT(
            p_json, CONCAT('$.stavke[', v_i, '].sifra_proizvoda')
        );
        SET v_kolicina = ABS(JSON_EXTRACT(
            p_json, CONCAT('$.stavke[', v_i, '].kolicina')
        ));
        SET v_cijena = COALESCE(JSON_EXTRACT(
            p_json, CONCAT('$.stavke[', v_i, '].cijena')
        ), 0);
        SET v_rabat = COALESCE(JSON_EXTRACT(
            p_json, CONCAT('$.stavke[', v_i, '].rabat')
        ), 0);
        SET v_fakturisana = JSON_EXTRACT(
            p_json, CONCAT('$.stavke[', v_i, '].fakturisana_cijena')
        );
        SET v_nabavna = COALESCE(JSON_EXTRACT(
            p_json, CONCAT('$.stavke[', v_i, '].nasa_ulazna_cijena')
        ), v_fakturisana);
        SET v_vpc = COALESCE(JSON_EXTRACT(
            p_json, CONCAT('$.stavke[', v_i, '].vpc')
        ), 0);
        SET v_akcijski_rabat = COALESCE(JSON_EXTRACT(
            p_json, CONCAT('$.stavke[', v_i, '].akcijski_rabat')
        ), 0);

        IF v_proizvod IS NULL
           OR v_kolicina IS NULL
           OR v_kolicina <= 0
           OR v_fakturisana IS NULL
           OR v_fakturisana < 0
           OR v_nabavna IS NULL
           OR v_nabavna < 0 THEN

            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Neispravna stavka za storno';

        END IF;

        INSERT INTO ziralni.kalkulacija_po (
            sifra_kalkulacije,
            sifra_proizvoda,
            kolicina,
            cijena,
            rabat,
            fakturisana_cijena,
            vpc,
            nasa_ulazna_cijena,
            akcijski_rabat,
            stornirano,
            sinhronizovano
        )
        VALUES (
            v_nova_sifra,
            v_proizvod,
            -v_kolicina,
            v_cijena,
            v_rabat,
            v_fakturisana,
            v_vpc,
            v_nabavna,
            v_akcijski_rabat,
            0,
            0
        );

        -- =================================================
        -- 6.1 ERP ARTIKLI
        -- =================================================

        SET v_done = 0;

        SELECT kolicina_proizvoda, cijena_bez
        INTO v_trenutna_kolicina, v_trenutna_cijena
        FROM erp.artikli
        WHERE sifra_proizvoda = v_proizvod
        FOR UPDATE;

        IF v_done = 1 THEN
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Artikal ne postoji u ERP';
        END IF;

        IF v_trenutna_kolicina IS NULL
           OR v_trenutna_kolicina < v_kolicina THEN

            SET v_poruka = CONCAT(
                'Nedovoljno stanje artikla ', v_proizvod, ' u ERP'
            );
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = v_poruka;

        END IF;

        -- OBRNUTI PONDER NABAVNE CIJENE
        IF v_trenutna_kolicina > v_kolicina THEN
            SET v_nova_cijena =
                (v_trenutna_kolicina * COALESCE(v_trenutna_cijena, 0)
                 - v_kolicina * v_nabavna)
                / (v_trenutna_kolicina - v_kolicina);
        ELSE
            -- NOVO STANJE 0: ZADRZAVA SE POSTOJECA NABAVNA CIJENA
            SET v_nova_cijena = COALESCE(v_trenutna_cijena, 0);
        END IF;

        IF v_nova_cijena < 0 THEN
            SET v_poruka = CONCAT(
                'STORNO PREKINUT - ERP artikal ', v_proizvod,
                ': negativna nabavna cijena'
            );
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = v_poruka;
        END IF;

        UPDATE erp.artikli
        SET
            cijena_bez = ROUND(v_nova_cijena, 5),
            kolicina_proizvoda = kolicina_proizvoda - v_kolicina
        WHERE sifra_proizvoda = v_proizvod;

        IF ROW_COUNT() <> 1 THEN
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Greska azuriranja ERP artikla';
        END IF;

        -- =================================================
        -- 6.2 ZIRALNI PROIZVODI
        -- =================================================

        SET v_done = 0;

        SELECT kolicina_proizvoda, cijena_bez
        INTO v_trenutna_kolicina, v_trenutna_cijena
        FROM ziralni.proizvodi
        WHERE sifra_proizvoda = v_proizvod
        FOR UPDATE;

        IF v_done = 1 THEN
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Artikal ne postoji u ZIRALNI';
        END IF;

        IF v_trenutna_kolicina IS NULL
           OR v_trenutna_kolicina < v_kolicina THEN

            SET v_poruka = CONCAT(
                'Nedovoljno stanje artikla ', v_proizvod, ' u ZIRALNI'
            );
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = v_poruka;

        END IF;

        IF v_trenutna_kolicina > v_kolicina THEN
            SET v_nova_cijena =
                (v_trenutna_kolicina * COALESCE(v_trenutna_cijena, 0)
                 - v_kolicina * v_nabavna)
                / (v_trenutna_kolicina - v_kolicina);
        ELSE
            SET v_nova_cijena = COALESCE(v_trenutna_cijena, 0);
        END IF;

        IF v_nova_cijena < 0 THEN
            SET v_poruka = CONCAT(
                'STORNO PREKINUT - ZIRALNI artikal ', v_proizvod,
                ': negativna nabavna cijena'
            );
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = v_poruka;
        END IF;

        UPDATE ziralni.proizvodi
        SET
            cijena_bez = ROUND(v_nova_cijena, 5),
            kolicina_proizvoda = kolicina_proizvoda - v_kolicina
        WHERE sifra_proizvoda = v_proizvod;

        IF ROW_COUNT() <> 1 THEN
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Greska azuriranja ZIRALNI artikla';
        END IF;

        -- MAGACINI
        CALL erp.magacin_promet_knjizenje(
            v_datum, 2, NULL, v_proizvod, 'KALK_STORNO', v_nova_sifra,
            CONCAT('KO-', v_nova_sifra, '/', RIGHT(YEAR(CURDATE()), 2)),
            0, v_kolicina, v_nabavna, NULL
        );

        SET v_i = v_i + 1;

    END WHILE;

    -- =====================================================
    -- 7. POTVRDA TRANSAKCIJE
    -- =====================================================

    -- PROBA: bez COMMIT

    DO RELEASE_LOCK('erp_kalkulacija_storno');
    SET v_lock = 0;

  SET @proba_sifra = v_nova_sifra;

END$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.proba_radni_nalog_magacin_1_magacin_2_prenos(IN p_json JSON)
BEGIN
  -- ulaz
  DECLARE v_sifra          INT;
  DECLARE v_kolicina       DECIMAL(10,3);
  DECLARE v_transferna     DECIMAL(12,5);
  DECLARE v_vpc_unos       DECIMAL(10,2);
  -- magacin 1
  DECLARE v_m1_postoji     TINYINT DEFAULT 0;
  DECLARE v_m1_kolicina    DECIMAL(10,3);
  DECLARE v_m1_proizvodna  DECIMAL(12,5);
  -- magacin 2
  DECLARE v_m2_postoji     TINYINT DEFAULT 0;
  DECLARE v_m2_kolicina    DECIMAL(10,3);
  DECLARE v_m2_cijena_bez  DECIMAL(13,5);
  DECLARE v_m2_vpc         DECIMAL(10,2);
  -- obračun
  DECLARE v_nova_m1        DECIMAL(10,3);
  DECLARE v_nova_m2        DECIMAL(10,3);
  DECLARE v_ponderisana    DECIMAL(13,5);
  DECLARE v_vpc            DECIMAL(10,2);
  DECLARE v_sifra_tabele   INT;
  DECLARE v_sada           DATETIME DEFAULT NOW();

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  -- 1) Čitanje JSON-a
  SET v_sifra      = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.sifra_proizvoda'))   AS SIGNED);
  SET v_kolicina   = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.kolicina'))          AS DECIMAL(10,3));
  SET v_transferna = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.transferna_cijena')) AS DECIMAL(12,5));
  SET v_vpc_unos   = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.vpc'))               AS DECIMAL(10,2));

  IF v_sifra IS NULL OR v_kolicina IS NULL OR v_kolicina <= 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Neispravna šifra proizvoda ili količina.';
  END IF;
  IF v_transferna IS NULL OR v_transferna <= 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Transferna cijena mora biti veća od 0.';
  END IF;

  -- PROBA: bez START TRANSACTION

  -- 2) Magacin 1 (zaključavamo red)
  SELECT 1, IFNULL(kolicina_proizvoda, 0), IFNULL(proizvodna_cijena, 0)
    INTO v_m1_postoji, v_m1_kolicina, v_m1_proizvodna
    FROM ziralni.radni_nalog_prenos
   WHERE sifra_proizvoda = v_sifra
   LIMIT 1
   FOR UPDATE;

  IF v_m1_postoji = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Proizvod ne postoji u magacinu 1.';
  END IF;
  IF v_kolicina > v_m1_kolicina THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Količina za prenos je veća od stanja u magacinu 1.';
  END IF;

  -- 3) Magacin 2 (zaključavamo red)
  SELECT 1, IFNULL(kolicina_proizvoda, 0), IFNULL(cijena_bez, 0), IFNULL(VPC, 0)
    INTO v_m2_postoji, v_m2_kolicina, v_m2_cijena_bez, v_m2_vpc
    FROM ziralni.proizvodi
   WHERE sifra_proizvoda = v_sifra
   FOR UPDATE;

  IF v_m2_postoji = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Proizvod ne postoji u magacinu 2.';
  END IF;

  -- 4) Ponderisana cijena i VPC
  IF v_m2_kolicina > 0 THEN
    SET v_ponderisana = ROUND(
          (v_m2_kolicina * v_m2_cijena_bez + v_kolicina * v_transferna)
          / (v_m2_kolicina + v_kolicina), 5);
  ELSE
    SET v_ponderisana = v_transferna;
  END IF;

  -- ima stanja u M2 -> VPC iz M2; nema stanja -> VPC koji je operater unio
  IF v_m2_kolicina > 0 AND v_m2_vpc > 0 THEN
    SET v_vpc = v_m2_vpc;
  ELSE
    SET v_vpc = v_vpc_unos;
  END IF;

  IF v_vpc IS NULL OR v_vpc <= 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'VPC mora biti veći od 0.';
  END IF;

  SET v_nova_m2 = v_m2_kolicina + v_kolicina;
  -- sve skinuto -> 0, djelimično -> razlika
  SET v_nova_m1 = IF(v_kolicina >= v_m1_kolicina, 0, v_m1_kolicina - v_kolicina);

  -- 5) Evidencija transfera (sifra_tabele = MAX + 1)
  SELECT IFNULL(MAX(sifra_tabele), 0) + 1
    INTO v_sifra_tabele
    FROM ziralni.radni_nalog_transfer_magacin_1_2
   FOR UPDATE;

  INSERT INTO ziralni.radni_nalog_transfer_magacin_1_2
    (sifra_tabele, sifra_proizvoda, kolicina_proizvoda, proizvodna_cijena,
     transferna_cijena, datum_prebacivanja, VPC)
  VALUES
    (v_sifra_tabele, v_sifra, v_kolicina, v_m1_proizvodna,
     v_transferna, v_sada, v_vpc);

  -- 6) Magacin 1 – ažuriranje stanja
  UPDATE ziralni.radni_nalog_prenos
     SET kolicina_proizvoda = v_nova_m1,
         vrijeme_unosa      = v_sada
   WHERE sifra_proizvoda = v_sifra;

  -- 7) Magacin 2 – ziralni.proizvodi i erp.artikli (isti podaci)
  UPDATE ziralni.proizvodi
     SET kolicina_proizvoda = v_nova_m2,
         cijena_bez         = v_ponderisana,
         VPC                = v_vpc
   WHERE sifra_proizvoda = v_sifra;

  UPDATE erp.artikli
     SET kolicina_proizvoda = v_nova_m2,
         cijena_bez         = v_ponderisana,
         vpc                = v_vpc
   WHERE sifra_proizvoda = v_sifra;

  -- MAGACINI
  CALL erp.magacin_promet_knjizenje(
      v_sada, 1, 2, v_sifra, 'PRENOS', v_sifra_tabele,
      CONCAT('PR-', v_sifra_tabele, '/', RIGHT(YEAR(CURDATE()), 2)),
      0, v_kolicina, v_m1_proizvodna, v_vpc
  );
  -- MAGACINI
  CALL erp.magacin_promet_knjizenje(
      v_sada, 2, 1, v_sifra, 'PRENOS', v_sifra_tabele,
      CONCAT('PR-', v_sifra_tabele, '/', RIGHT(YEAR(CURDATE()), 2)),
      v_kolicina, 0, v_transferna, v_vpc
  );

  -- PROBA: bez COMMIT

  -- 8) Rezultat za aplikaciju
  SET @proba_sifra = v_sifra_tabele;

END$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.proba_proizvodi_unos_podataka_magacin_1(IN p_json JSON)
BEGIN
  DECLARE v_lock          INT DEFAULT 0;
  DECLARE v_sada          DATETIME DEFAULT NOW();
  DECLARE v_nalog         INT DEFAULT 0;
  DECLARE v_broj_stavki   INT DEFAULT 0;
  DECLARE v_broj_naloga   INT DEFAULT 0;
  DECLARE v_i             INT DEFAULT 0;
  DECLARE v_poruka        VARCHAR(255);

  -- stavka u petlji (M1)
  DECLARE v_sifra         INT;
  DECLARE v_kolicina      DECIMAL(10,3);
  DECLARE v_kostanje      DECIMAL(13,5);
  DECLARE v_vpc           DECIMAL(10,2);
  DECLARE v_m1_postoji    TINYINT;
  DECLARE v_m1_kolicina   DECIMAL(10,3);
  DECLARE v_m1_proizvodna DECIMAL(12,5);
  DECLARE v_m1_transferna DECIMAL(12,5);
  DECLARE v_ponderisana   DECIMAL(12,5);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    IF v_lock = 1 THEN
      DO RELEASE_LOCK('erp_proizvodi_unos_magacin_1');
    END IF;
    RESIGNAL;
  END;

  -- ── 0) Osnovna provjera JSON-a ─────────────────────────────────────
  IF p_json IS NULL OR JSON_TYPE(p_json) <> 'OBJECT' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Neispravan JSON.';
  END IF;

  IF COALESCE(JSON_TYPE(JSON_EXTRACT(p_json, '$.stavke')), '') <> 'ARRAY'
     OR JSON_LENGTH(p_json, '$.stavke') = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Nema stavki za unos u magacin 1.';
  END IF;

  -- ── 1) Raspakivanje u privremene tabele ───────────────────────────
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_stavke;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_sirovine;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_sir_ukupno;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_nalozi;

  CREATE TEMPORARY TABLE tmp_m1_stavke (
    rb              INT PRIMARY KEY,
    sifra_proizvoda INT,
    kolicina        DECIMAL(10,3),
    vpc             DECIMAL(10,2)  DEFAULT 0,
    kostanje        DECIMAL(13,5)  DEFAULT 0
  );

  CREATE TEMPORARY TABLE tmp_m1_sirovine (
    rb              INT,
    red             INT,
    sifra_sirovine  INT,
    kolicina        DECIMAL(10,3),
    cijena          DECIMAL(13,5) DEFAULT 0,
    PRIMARY KEY (rb, red)
  );

  CREATE TEMPORARY TABLE tmp_m1_sir_ukupno (
    sifra_sirovine  INT PRIMARY KEY,
    ukupno          DECIMAL(13,3)
  );

  CREATE TEMPORARY TABLE tmp_m1_nalozi (
    sifra_naloga    INT PRIMARY KEY
  );

  INSERT INTO tmp_m1_stavke (rb, sifra_proizvoda, kolicina)
  SELECT jt.rb, jt.sifra_proizvoda, jt.kolicina
    FROM JSON_TABLE(p_json, '$.stavke[*]' COLUMNS (
           rb              FOR ORDINALITY,
           sifra_proizvoda INT           PATH '$.sifra_proizvoda',
           kolicina        DECIMAL(10,3) PATH '$.kolicina'
         )) jt;

  INSERT INTO tmp_m1_sirovine (rb, red, sifra_sirovine, kolicina)
  SELECT jt.rb, jt.red, jt.sifra_sirovine, jt.kolicina
    FROM JSON_TABLE(p_json, '$.stavke[*]' COLUMNS (
           rb FOR ORDINALITY,
           NESTED PATH '$.sirovine[*]' COLUMNS (
             red            FOR ORDINALITY,
             sifra_sirovine INT           PATH '$.sifra_sirovine',
             kolicina       DECIMAL(10,3) PATH '$.kolicina'
           )
         )) jt
   WHERE jt.red IS NOT NULL;

  IF JSON_CONTAINS_PATH(p_json, 'one', '$.nalozi_proizvodnje') = 1 THEN
    INSERT IGNORE INTO tmp_m1_nalozi (sifra_naloga)
    SELECT jt.sifra_naloga
      FROM JSON_TABLE(p_json, '$.nalozi_proizvodnje[*]' COLUMNS (
             sifra_naloga INT PATH '$'
           )) jt
     WHERE jt.sifra_naloga IS NOT NULL;
  END IF;

  SELECT COUNT(*) INTO v_broj_stavki FROM tmp_m1_stavke;
  SELECT COUNT(*) INTO v_broj_naloga FROM tmp_m1_nalozi;

  -- ── 2) Validacija stavki ──────────────────────────────────────────
  SET v_poruka = NULL;
  SELECT CONCAT('Stavka ', s.rb, ': neispravna šifra proizvoda ili količina.')
    INTO v_poruka
    FROM tmp_m1_stavke s
   WHERE s.sifra_proizvoda IS NULL OR s.sifra_proizvoda <= 0
      OR s.kolicina IS NULL OR s.kolicina <= 0
   ORDER BY s.rb LIMIT 1;
  IF v_poruka IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka; END IF;

  SET v_poruka = NULL;
  SELECT CONCAT('Proizvod ', s.sifra_proizvoda, ' ne postoji u artiklima.')
    INTO v_poruka
    FROM tmp_m1_stavke s
    LEFT JOIN erp.artikli a ON a.sifra_proizvoda = s.sifra_proizvoda
   WHERE a.sifra_proizvoda IS NULL
   ORDER BY s.rb LIMIT 1;
  IF v_poruka IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka; END IF;

  SET v_poruka = NULL;
  SELECT CONCAT('Stavka ', s.rb, ' (proizvod ', s.sifra_proizvoda, ') nema sirovina.')
    INTO v_poruka
    FROM tmp_m1_stavke s
   WHERE NOT EXISTS (SELECT 1 FROM tmp_m1_sirovine x WHERE x.rb = s.rb)
   ORDER BY s.rb LIMIT 1;
  IF v_poruka IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka; END IF;

  SET v_poruka = NULL;
  SELECT CONCAT('Stavka ', x.rb, ': neispravna šifra sirovine ili količina.')
    INTO v_poruka
    FROM tmp_m1_sirovine x
   WHERE x.sifra_sirovine IS NULL OR x.sifra_sirovine <= 0
      OR x.kolicina IS NULL OR x.kolicina <= 0
   ORDER BY x.rb, x.red LIMIT 1;
  IF v_poruka IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka; END IF;

  SET v_poruka = NULL;
  SELECT CONCAT('Sirovina ', x.sifra_sirovine, ' ne postoji u artiklima.')
    INTO v_poruka
    FROM tmp_m1_sirovine x
    LEFT JOIN erp.artikli a ON a.sifra_proizvoda = x.sifra_sirovine
   WHERE a.sifra_proizvoda IS NULL
   ORDER BY x.rb, x.red LIMIT 1;
  IF v_poruka IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka; END IF;

  -- nalozi proizvodnje: moraju postojati i ne smiju biti već preneseni
  SET v_poruka = NULL;
  SELECT CONCAT('Nalog proizvodnje ', n.sifra_naloga,
                IF(o.sifra_naloga IS NULL, ' ne postoji.',
                   CONCAT(' je već prenesen (RN ', o.broj_rn, ').')))
    INTO v_poruka
    FROM tmp_m1_nalozi n
    LEFT JOIN aplikacija_kese.otvaranje_radnog_naloga o ON o.sifra_naloga = n.sifra_naloga
   WHERE o.sifra_naloga IS NULL OR o.broj_rn > 0
   ORDER BY n.sifra_naloga LIMIT 1;
  IF v_poruka IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka; END IF;

  -- ── 3) Lock + transakcija ─────────────────────────────────────────
  SELECT GET_LOCK('erp_proizvodi_unos_magacin_1', 10) INTO v_lock;
  IF COALESCE(v_lock, 0) <> 1 THEN
    SET v_lock = 0;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unos u magacin 1 je zauzet. Pokušajte ponovo.';
  END IF;

  -- PROBA: bez START TRANSACTION

  -- zaključavanje sirovina i provjera stanja (erp.artikli)
  INSERT INTO tmp_m1_sir_ukupno (sifra_sirovine, ukupno)
  SELECT sifra_sirovine, SUM(kolicina)
    FROM tmp_m1_sirovine
   GROUP BY sifra_sirovine;

  SELECT COUNT(*) INTO v_i
    FROM erp.artikli a
    JOIN tmp_m1_sir_ukupno u ON u.sifra_sirovine = a.sifra_proizvoda
     FOR UPDATE;

  SET v_poruka = NULL;
  SELECT CONCAT('Nema dovoljno sirovine: ', a.naziv_proizvoda, ' (', a.sifra_proizvoda,
                ') — stanje ', CAST(IFNULL(a.kolicina_proizvoda, 0) AS CHAR),
                ', traženo ', CAST(u.ukupno AS CHAR),
                ', nedostaje ', CAST(u.ukupno - IFNULL(a.kolicina_proizvoda, 0) AS CHAR))
    INTO v_poruka
    FROM tmp_m1_sir_ukupno u
    JOIN erp.artikli a ON a.sifra_proizvoda = u.sifra_sirovine
   WHERE IFNULL(a.kolicina_proizvoda, 0) < u.ukupno
   LIMIT 1;
  IF v_poruka IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka; END IF;

  -- cijene iz erp.artikli
  UPDATE tmp_m1_sirovine x
    JOIN erp.artikli a ON a.sifra_proizvoda = x.sifra_sirovine
     SET x.cijena = IFNULL(a.cijena_bez, 0);

  UPDATE tmp_m1_stavke s
    JOIN erp.artikli a ON a.sifra_proizvoda = s.sifra_proizvoda
     SET s.vpc = IFNULL(a.vpc, 0);

  UPDATE tmp_m1_stavke s
    JOIN (SELECT rb, SUM(kolicina * cijena) AS vrijednost
            FROM tmp_m1_sirovine
           GROUP BY rb) v ON v.rb = s.rb
     SET s.kostanje = ROUND(v.vrijednost / s.kolicina, 5);

  -- ── 4) Glavna tabela ──────────────────────────────────────────────
  SET v_nalog = (SELECT IFNULL(MAX(sifra_naloga), 0) + 1 FROM ziralni.radni_nalog_gl);
  INSERT INTO ziralni.radni_nalog_gl
    (sifra_naloga, datum_naloga, vreme_naloga, ukupno, sifra_knjizenja, storniran, sinhronizovano)
  VALUES
    (v_nalog, CURDATE(), v_sada, 0, 0, 0, 0);


  -- ── 5) Stavke: prva sirovina nosi proizvod, ostale sifra_proizvoda = 0 ──
  INSERT INTO ziralni.radni_nalog_po_proizvod
    (sifra_naloga, sifra_tabele, sifra_proizvoda, kolicina_proizvoda, cijena_vpc,
     sifra_sirovine, kolicina_sirovine, cijena_sirovine, kostanje_proizvoda, sinhronizovano)
  SELECT v_nalog,
         x.rb,
         IF(x.red = 1, s.sifra_proizvoda, 0),
         IF(x.red = 1, s.kolicina, 0),
         IF(x.red = 1, s.vpc, 0),
         x.sifra_sirovine,
         x.kolicina,
         x.cijena,
         IF(x.red = 1, s.kostanje, 0),
         0
    FROM tmp_m1_sirovine x
    JOIN tmp_m1_stavke s ON s.rb = x.rb
   ORDER BY x.rb, x.red;

  -- ── 6) Magacin 1 (ziralni.radni_nalog_prenos), stavku po stavku ────
  SET v_i = 1;
  WHILE v_i <= v_broj_stavki DO
    SELECT sifra_proizvoda, kolicina, kostanje, vpc
      INTO v_sifra, v_kolicina, v_kostanje, v_vpc
      FROM tmp_m1_stavke
     WHERE rb = v_i;

    SET v_m1_postoji = 0, v_m1_kolicina = 0, v_m1_proizvodna = 0, v_m1_transferna = 0;

    SELECT 1, IFNULL(kolicina_proizvoda, 0), IFNULL(proizvodna_cijena, 0), IFNULL(transferna_cijena, 0)
      INTO v_m1_postoji, v_m1_kolicina, v_m1_proizvodna, v_m1_transferna
      FROM ziralni.radni_nalog_prenos
     WHERE sifra_proizvoda = v_sifra
     LIMIT 1
       FOR UPDATE;

    IF v_m1_kolicina > 0 THEN
      SET v_ponderisana = ROUND(
            (v_m1_kolicina * v_m1_proizvodna + v_kolicina * v_kostanje)
            / (v_m1_kolicina + v_kolicina), 5);
    ELSE
      SET v_ponderisana = v_kostanje;
    END IF;

    IF v_m1_kolicina + v_kolicina <= 0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Količina u magacinu 1 je neodgovarajuća.';
    END IF;

    IF v_m1_postoji = 1 THEN
      UPDATE ziralni.radni_nalog_prenos
         SET kolicina_proizvoda = v_m1_kolicina + v_kolicina,
             proizvodna_cijena  = v_ponderisana,
             VPC                = v_vpc,
             transferna_cijena  = v_m1_transferna,
             vrijeme_unosa      = v_sada
       WHERE sifra_proizvoda = v_sifra;
    ELSE
      INSERT INTO ziralni.radni_nalog_prenos
        (sifra_proizvoda, kolicina_proizvoda, proizvodna_cijena, transferna_cijena, VPC, vrijeme_unosa)
      VALUES
        (v_sifra, v_kolicina, v_ponderisana, 0, v_vpc, v_sada);
    END IF;

    -- MAGACINI
    CALL erp.magacin_promet_knjizenje(
        v_sada, 1, NULL, v_sifra, 'PROIZVODNJA', v_nalog,
        CONCAT('RN-', v_nalog, '/', RIGHT(YEAR(CURDATE()), 2)),
        v_kolicina, 0, v_kostanje, v_vpc
    );

    SET v_i = v_i + 1;
  END WHILE;

  -- ── 7) Skidanje sirovina sa stanja (obe tabele) ───────────────────
  UPDATE erp.artikli a
    JOIN tmp_m1_sir_ukupno u ON u.sifra_sirovine = a.sifra_proizvoda
     SET a.kolicina_proizvoda = IFNULL(a.kolicina_proizvoda, 0) - u.ukupno;

  UPDATE ziralni.proizvodi p
    JOIN tmp_m1_sir_ukupno u ON u.sifra_sirovine = p.sifra_proizvoda
     SET p.kolicina_proizvoda = IFNULL(p.kolicina_proizvoda, 0) - u.ukupno;

  -- MAGACINI: sirovine izlaze iz magacina 2
  INSERT IGNORE INTO erp.magacin_zalihe (magacin_id, sifra_proizvoda, kolicina, nabavna_cijena)
  SELECT 2, u.sifra_sirovine, 0, IFNULL(a.cijena_bez, 0)
  FROM tmp_m1_sir_ukupno u
  JOIN erp.artikli a ON a.sifra_proizvoda = u.sifra_sirovine
  WHERE a.vrsta <> 3;

  UPDATE erp.magacin_zalihe z
  JOIN tmp_m1_sir_ukupno u ON u.sifra_sirovine = z.sifra_proizvoda
  SET z.kolicina = z.kolicina - u.ukupno
  WHERE z.magacin_id = 2;

  INSERT INTO erp.magacin_promet
    (godina, datum, magacin_id, sifra_proizvoda, vrsta_dokumenta, dokument_id,
     broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena)
  SELECT YEAR(CURDATE()), v_sada, 2, u.sifra_sirovine, 'SIROVINA', v_nalog,
         CONCAT('RN-', v_nalog, '/', RIGHT(YEAR(CURDATE()), 2)),
         0, u.ukupno, IFNULL(a.cijena_bez, 0), IFNULL(a.vpc, 0)
  FROM tmp_m1_sir_ukupno u
  JOIN erp.artikli a ON a.sifra_proizvoda = u.sifra_sirovine
  WHERE a.vrsta <> 3;

  -- ── 8) Veza sa proizvodnjom: nalog postaje "prenesen" ─────────────
  UPDATE aplikacija_kese.otvaranje_radnog_naloga o
    JOIN tmp_m1_nalozi n ON n.sifra_naloga = o.sifra_naloga
     SET o.broj_rn = v_nalog;

  -- PROBA: bez COMMIT

  DO RELEASE_LOCK('erp_proizvodi_unos_magacin_1');
  SET v_lock = 0;

  DROP TEMPORARY TABLE IF EXISTS tmp_m1_stavke;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_sirovine;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_sir_ukupno;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_nalozi;

  -- ── 9) Rezultat ───────────────────────────────────────────────────
  SET @proba_sifra = v_nalog;

END$$

CREATE PROCEDURE erp.magacin_proba()
BEGIN
  DECLARE v_a INT; DECLARE v_aq DECIMAL(15,3); DECLARE v_ac DECIMAL(13,5); DECLARE v_av DECIMAL(13,2);
  DECLARE v_s INT; DECLARE v_sq DECIMAL(15,3);
  DECLARE v_p INT; DECLARE v_pq DECIMAL(15,3);
  DECLARE v_dob INT; DECLARE v_kalk INT;
  DECLARE v_k0 INT; DECLARE v_r0 INT; DECLARE v_p0 INT; DECLARE v_promet_max BIGINT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SELECT COUNT(*) INTO v_k0 FROM ziralni.kalkulacija_gl;
  SELECT COUNT(*) INTO v_r0 FROM ziralni.radni_nalog_gl;
  SELECT COUNT(*), IFNULL(MAX(promet_id), 0) INTO v_p0, v_promet_max FROM erp.magacin_promet;

  -- roba, sirovina i proizvod za probu
  SELECT p.sifra_proizvoda, p.kolicina_proizvoda, p.cijena_bez, p.VPC INTO v_a, v_aq, v_ac, v_av
  FROM ziralni.proizvodi p JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
  WHERE a.vrsta = 2 AND a.sirovina_da = 0 AND p.kolicina_proizvoda >= 10 AND p.cijena_bez > 0 AND p.VPC > 0
  ORDER BY p.sifra_proizvoda LIMIT 1;

  SELECT p.sifra_proizvoda, p.kolicina_proizvoda INTO v_s, v_sq
  FROM ziralni.proizvodi p JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
  WHERE a.sirovina_da = 1 AND a.vrsta <> 3 AND p.kolicina_proizvoda >= 10 AND p.cijena_bez > 0
  ORDER BY p.sifra_proizvoda LIMIT 1;

  SELECT p.sifra_proizvoda, IFNULL(p.kolicina_proizvoda, 0) INTO v_p, v_pq
  FROM ziralni.proizvodi p JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
  WHERE a.vrsta = 1 AND a.sirovina_da = 0 AND p.VPC > 0 AND p.kolicina_proizvoda >= 0
  ORDER BY p.sifra_proizvoda LIMIT 1;

  SELECT MIN(sifra_partnera) INTO v_dob FROM ziralni.partneri WHERE sifra_partnera > 0;

  IF v_a IS NULL OR v_s IS NULL OR v_p IS NULL OR v_dob IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Nema artikala ili partnera za probu.';
  END IF;

  DROP TEMPORARY TABLE IF EXISTS tmp_proba;
  CREATE TEMPORARY TABLE tmp_proba (
    rb INT PRIMARY KEY, korak VARCHAR(40), sifra INT, treba_m2 DECIMAL(15,3),
    ziralni DECIMAL(15,3), erp DECIMAL(15,3), m2 DECIMAL(15,3),
    treba_m1 DECIMAL(15,3), stari_m1 DECIMAL(15,3), m1 DECIMAL(15,3)
  ) ENGINE=InnoDB;

  START TRANSACTION;

  CALL erp.proba_kalkulacija_unos_podataka(JSON_OBJECT(
    'datum_kalkulacije', DATE_FORMAT(CURDATE(), '%Y-%m-%d'), 'sifra_dobavljaca', v_dob, 'broj_racuna', 'PROBA',
    'ukupno_km', 50, 'ukupno_rab', 0, 'valuta', DATE_FORMAT(CURDATE(), '%Y-%m-%d'),
    'kalkulacija_robe', 2, 'u_sistemu_pdv', 1, 'vp_vrednost', 50, 'duzi_se_za_iznos', 50,
    'stavke', JSON_ARRAY(JSON_OBJECT('sifra_proizvoda', v_a, 'kolicina', 5, 'cijena', v_ac, 'rabat', 0,
      'fakturisana_cijena', v_ac, 'nasa_ulazna_cijena', v_ac, 'vpc', v_av, 'akcijski_rabat', 0))));
  SET v_kalk = @proba_sifra;

  INSERT INTO tmp_proba
  SELECT 1, '1 Kalkulacija (+5)', v_a, v_aq + 5,
         (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_a),
         (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_a),
         (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_a),
         0,
         IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.radni_nalog_prenos WHERE sifra_proizvoda = v_a), 0),
         IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 1 AND sifra_proizvoda = v_a), 0);

  CALL erp.proba_kalkulacija_unos_storno(v_kalk);

  INSERT INTO tmp_proba
  SELECT 2, '2 Storno cijele (-5)', v_a, v_aq,
         (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_a),
         (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_a),
         (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_a),
         0,
         IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.radni_nalog_prenos WHERE sifra_proizvoda = v_a), 0),
         IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 1 AND sifra_proizvoda = v_a), 0);

  CALL erp.proba_kalkulacija_unos_storno_stavke(JSON_OBJECT(
    'datum_kalkulacije', DATE_FORMAT(CURDATE(), '%Y-%m-%d'), 'sifra_dobavljaca', v_dob, 'broj_racuna', 'PROBA',
    'ukupno_km', 50, 'ukupno_rab', 0, 'valuta', DATE_FORMAT(CURDATE(), '%Y-%m-%d'),
    'kalkulacija_robe', 2, 'u_sistemu_pdv', 1, 'vp_vrednost', 50, 'duzi_se_za_iznos', 50,
    'stavke', JSON_ARRAY(JSON_OBJECT('sifra_proizvoda', v_a, 'kolicina', 2, 'cijena', v_ac, 'rabat', 0,
      'fakturisana_cijena', v_ac, 'nasa_ulazna_cijena', v_ac, 'vpc', v_av, 'akcijski_rabat', 0))));

  INSERT INTO tmp_proba
  SELECT 3, '3 Storno stavke (-2)', v_a, v_aq - 2,
         (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_a),
         (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_a),
         (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_a),
         0,
         IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.radni_nalog_prenos WHERE sifra_proizvoda = v_a), 0),
         IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 1 AND sifra_proizvoda = v_a), 0);

  CALL erp.proba_proizvodi_unos_podataka_magacin_1(JSON_OBJECT('stavke', JSON_ARRAY(JSON_OBJECT(
    'sifra_proizvoda', v_p, 'kolicina', 10,
    'sirovine', JSON_ARRAY(JSON_OBJECT('sifra_sirovine', v_s, 'kolicina', 2))))));

  INSERT INTO tmp_proba
  SELECT 4, '4 Proizvodnja: proizvod (M1 +10)', v_p, v_pq,
         (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_p),
         (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_p),
         (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_p),
         10,
         IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.radni_nalog_prenos WHERE sifra_proizvoda = v_p), 0),
         IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 1 AND sifra_proizvoda = v_p), 0);

  INSERT INTO tmp_proba
  SELECT 5, '5 Proizvodnja: sirovina (-2)', v_s, v_sq - 2,
         (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_s),
         (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_s),
         (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_s),
         0,
         IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.radni_nalog_prenos WHERE sifra_proizvoda = v_s), 0),
         IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 1 AND sifra_proizvoda = v_s), 0);

  CALL erp.proba_radni_nalog_magacin_1_magacin_2_prenos(JSON_OBJECT(
    'sifra_proizvoda', v_p, 'kolicina', 4, 'transferna_cijena', 1, 'vpc', 2));

  INSERT INTO tmp_proba
  SELECT 6, '6 Prenos M1 - M2 (4)', v_p, v_pq + 4,
         (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_p),
         (SELECT kolicina_proizvoda FROM erp.artikli WHERE sifra_proizvoda = v_p),
         (SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 2 AND sifra_proizvoda = v_p),
         6,
         IFNULL((SELECT SUM(kolicina_proizvoda) FROM ziralni.radni_nalog_prenos WHERE sifra_proizvoda = v_p), 0),
         IFNULL((SELECT kolicina FROM erp.magacin_zalihe WHERE magacin_id = 1 AND sifra_proizvoda = v_p), 0);

  -- Rezultat 1: stanja po koracima
  SELECT korak, sifra, treba_m2, ziralni, erp, m2, treba_m1, stari_m1, m1,
         IF(ziralni = treba_m2 AND erp = treba_m2 AND IFNULL(m2, 0) = treba_m2
            AND stari_m1 = treba_m1 AND m1 = treba_m1, 'OK', 'GRESKA') AS ocjena
  FROM tmp_proba ORDER BY rb;

  -- Rezultat 2: upisani promet (treba 7 redova)
  SELECT magacin_id, magacin_veza_id, sifra_proizvoda, vrsta_dokumenta, broj_dokumenta,
         ulaz, izlaz, nabavna_cijena, prodajna_cijena
  FROM erp.magacin_promet WHERE promet_id > v_promet_max ORDER BY promet_id;

  ROLLBACK;

  -- Rezultat 3: sve je ponisteno
  SELECT IF((SELECT COUNT(*) FROM ziralni.kalkulacija_gl) = v_k0
        AND (SELECT COUNT(*) FROM ziralni.radni_nalog_gl) = v_r0
        AND (SELECT COUNT(*) FROM erp.magacin_promet) = v_p0
        AND (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_a) = v_aq
        AND (SELECT kolicina_proizvoda FROM ziralni.proizvodi WHERE sifra_proizvoda = v_s) = v_sq,
        'OK, nista nije ostalo u bazi', 'GRESKA: provjeriti bazu') AS ponistavanje;
END$$

DELIMITER ;

CALL erp.magacin_proba();

DROP PROCEDURE IF EXISTS erp.magacin_proba;
DROP PROCEDURE IF EXISTS erp.proba_kalkulacija_unos_podataka;
DROP PROCEDURE IF EXISTS erp.proba_kalkulacija_unos_storno;
DROP PROCEDURE IF EXISTS erp.proba_kalkulacija_unos_storno_stavke;
DROP PROCEDURE IF EXISTS erp.proba_radni_nalog_magacin_1_magacin_2_prenos;
DROP PROCEDURE IF EXISTS erp.proba_proizvodi_unos_podataka_magacin_1;
