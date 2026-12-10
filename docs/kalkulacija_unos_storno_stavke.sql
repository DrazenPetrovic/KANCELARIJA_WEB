-- erp.kalkulacija_unos_storno_stavke(p_json)
--
-- Storno pojedinačnih stavki sa ekrana "Ulazi -> Storno stavki kalkulacije"
-- (KalkulacijaUnos.tsx, režim storno). Operater unosi podatke sa dokumenta
-- dobavljača (dobavljač, broj, datum, valuta) i stornirane proizvode — forma
-- je ista kao unos kalkulacije, bez zavisnih troškova.
--
-- Izvršenje i šifre isti kao erp.kalkulacija_unos_storno:
--   ziralni.kalkulacija_gl -> jedan red, vrsta_kalkulacije 'KO',
--     tip_dokumenta_el_kuf '06', iznosi u minusu, veza = KALK na koju se
--     odnosi ili '0'.
--   ziralni.kalkulacija_po -> količina u minusu, cijene pozitivne.
--   erp.artikli / ziralni.proizvodi -> roba se skida sa lagera, nabavna
--     cijena (cijena_bez) se vraća obrnutim ponderom. VPC se ne mijenja.
--   Ako je na stanju manje od stornirane količine -> greška, ništa se ne upisuje.
--
-- JSON je isti kao za erp.kalkulacija_unos_podataka (iznosi pozitivni,
-- procedura okreće predznak); zavisni_troskovi se ignorišu.
--
-- $.veza (opciono) = šifra KALK kalkulacije na koju se storno odnosi, samo
--   za praćenje -> kalkulacija_gl.veza. Mora postojati, biti KALK, istog
--   dobavljača i nestornirana. Original se NE označava kao storniran
--   (kalkulacija_stornirana ostaje 0) jer nije storniran u potpunosti.
--   0 / nema = veza '0'.

DROP PROCEDURE IF EXISTS erp.kalkulacija_unos_storno_stavke;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.kalkulacija_unos_storno_stavke(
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

    START TRANSACTION;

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

        SET v_i = v_i + 1;

    END WHILE;

    -- =====================================================
    -- 7. POTVRDA TRANSAKCIJE
    -- =====================================================

    COMMIT;

    DO RELEASE_LOCK('erp_kalkulacija_storno');
    SET v_lock = 0;

    SELECT
        1 AS success,
        v_nova_sifra AS storno_kalkulacija,
        v_count AS broj_storniranih_stavki,
        NOW() AS vrijeme_storna,
        'Stavke uspjesno stornirane' AS poruka;

END$$

DELIMITER ;
