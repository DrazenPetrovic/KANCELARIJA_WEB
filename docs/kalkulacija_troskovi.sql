-- Unos troškova (Ulazi -> Unos troškova, TroskoviUnos.tsx)
--
--   erp.kalkulacija_troskovi_unos(p_json)              -> upis računa u ziralni.kuf
--   erp.kalkulacija_troskovi_opis_troska_pregled()     -> šifarnik ziralni.kuf_troskovi
--   erp.kalkulacija_troskovi_opis_unos(p_json)         -> novi opis u ziralni.kuf_troskovi
--   erp.kontni_plan_pregled()                          -> kontni plan za izbor konta
--   erp.kalkulacija_troskovi_pregled()                 -> Pregledi -> Pregled troškova
--
-- Jedan račun troška = jedan red u ziralni.kuf. Tabele nemaju
-- AUTO_INCREMENT, pa se šifra računa kao MAX + 1 pod lock-om.


-- =====================================================================
-- 1. erp.kalkulacija_troskovi_unos(p_json)
-- =====================================================================
-- JSON:
--   { sifra_dobavljaca, broj_racuna, datum_racuna ('YYYY-MM-DD'),
--     sifra_opisa (ziralni.kuf_troskovi.sif_tabele),
--     dodatni_opis_troska, ukupno (sa PDV-om), iskazani_pdv, ulazni_pdv,
--     vrsta_pdv (0 domaći, 1 ino, 2 ino ali se knjiži i vrijednost),
--     tip_dokumenta_el_kuf ('01'..'05') }
--
-- sifra_tabele = sifra_kuf = MAX(sifra_tabele) + 1, vrsta_kuf = 1.
-- opis se uzima iz kuf_troskovi (operater bira, ne kuca slobodno).
-- Pravila: ukupno > 0, 0 <= ulazni_pdv <= iskazani_pdv <= ukupno.
-- Isti dobavljač + isti broj računa ne može dva puta u KUF.
--
-- KUF redni broj: uzima se iz erp.kuf_brojac (erp.kuf_brojac_unos) u istoj
-- transakciji, za godinu unosa, i upisuje u
-- kuf.broj_kufa_za_vodjenje_evidencije. Brojač dijele kalkulacije i
-- troškovi, pa dva operatera ne mogu dobiti isti broj.
--
-- Vraća: uspjesno, poruka, sifra_kuf, kuf_broj.

DROP PROCEDURE IF EXISTS erp.kalkulacija_troskovi_unos;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.kalkulacija_troskovi_unos(
    IN p_json JSON
)
BEGIN

    DECLARE v_lock INT DEFAULT 0;
    DECLARE v_sifra INT;
    DECLARE v_kuf_broj INT;
    DECLARE v_kuf_zadnji INT;

    DECLARE v_dobavljac INT;
    DECLARE v_broj_racuna VARCHAR(100);
    DECLARE v_datum DATE;
    DECLARE v_sifra_opisa INT;
    DECLARE v_opis VARCHAR(254);
    DECLARE v_dodatni TEXT;
    DECLARE v_ukupno DECIMAL(10,3);
    DECLARE v_iskazani DECIMAL(10,3);
    DECLARE v_ulazni DECIMAL(10,3);
    DECLARE v_vrsta_pdv TINYINT;
    DECLARE v_tip VARCHAR(4);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        IF v_lock = 1 THEN
            DO RELEASE_LOCK('ziralni_kalkulacija_unos');
        END IF;
        RESIGNAL;
    END;

    -- ==========================================
    -- 1. VALIDACIJA JSON-a
    -- ==========================================

    IF p_json IS NULL OR JSON_TYPE(p_json) <> 'OBJECT' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravan JSON troska';
    END IF;

    SELECT
        j.sifra_dobavljaca,
        NULLIF(TRIM(j.broj_racuna), ''),
        j.datum_racuna,
        j.sifra_opisa,
        NULLIF(TRIM(j.dodatni_opis_troska), ''),
        j.ukupno,
        COALESCE(j.iskazani_pdv, 0),
        COALESCE(j.ulazni_pdv, 0),
        COALESCE(j.vrsta_pdv, 0),
        COALESCE(NULLIF(TRIM(j.tip_dokumenta_el_kuf), ''), '01')
    INTO
        v_dobavljac,
        v_broj_racuna,
        v_datum,
        v_sifra_opisa,
        v_dodatni,
        v_ukupno,
        v_iskazani,
        v_ulazni,
        v_vrsta_pdv,
        v_tip
    FROM JSON_TABLE(
        p_json,
        '$'
        COLUMNS (
            sifra_dobavljaca     INT           PATH '$.sifra_dobavljaca',
            broj_racuna          VARCHAR(100)  PATH '$.broj_racuna',
            datum_racuna         DATE          PATH '$.datum_racuna',
            sifra_opisa          INT           PATH '$.sifra_opisa',
            dodatni_opis_troska  TEXT          PATH '$.dodatni_opis_troska',
            ukupno               DECIMAL(10,3) PATH '$.ukupno',
            iskazani_pdv         DECIMAL(10,3) PATH '$.iskazani_pdv',
            ulazni_pdv           DECIMAL(10,3) PATH '$.ulazni_pdv',
            vrsta_pdv            TINYINT       PATH '$.vrsta_pdv',
            tip_dokumenta_el_kuf VARCHAR(4)    PATH '$.tip_dokumenta_el_kuf'
        )
    ) AS j;

    IF v_dobavljac IS NULL OR v_dobavljac <= 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Dobavljac nije izabran';
    END IF;

    IF v_broj_racuna IS NULL THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nedostaje broj racuna';
    END IF;

    IF v_datum IS NULL THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravan datum racuna';
    END IF;

    IF v_ukupno IS NULL OR v_ukupno <= 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Ukupan iznos mora biti veci od nule';
    END IF;

    IF v_iskazani < 0 OR v_iskazani > v_ukupno THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Iskazani PDV mora biti izmedju 0 i ukupnog iznosa';
    END IF;

    IF v_ulazni < 0 OR v_ulazni > v_iskazani THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Ulazni PDV ne moze biti veci od iskazanog';
    END IF;

    IF v_vrsta_pdv NOT IN (0, 1, 2) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravna vrsta PDV-a';
    END IF;

    IF v_tip NOT IN ('01', '02', '03', '04', '05') THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravan tip dokumenta za KUF';
    END IF;

    -- Opis se bira iz šifarnika
    SELECT opis_troska
    INTO v_opis
    FROM ziralni.kuf_troskovi
    WHERE sif_tabele = v_sifra_opisa;

    IF v_opis IS NULL OR TRIM(v_opis) = '' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Opis troska nije izabran iz sifarnika';
    END IF;

    -- ==========================================
    -- 2. ZASTITA OD PARALELNIH UNOSA
    -- ==========================================

    SELECT GET_LOCK('ziralni_kalkulacija_unos', 10) INTO v_lock;

    IF COALESCE(v_lock, 0) <> 1 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Unos je zauzet. Pokusajte ponovo.';
    END IF;

    START TRANSACTION;

    -- Duplikat: isti dobavljač + broj računa
    IF EXISTS (
        SELECT 1
        FROM ziralni.kuf
        WHERE sifra_dobavljaca = v_dobavljac
          AND TRIM(broj_racuna) = v_broj_racuna
    ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Racun ovog dobavljaca sa tim brojem vec postoji u KUF-u';
    END IF;

    -- ==========================================
    -- 3. NOVA SIFRA I UPIS
    -- ==========================================

    SELECT COALESCE(MAX(sifra_tabele), 0) + 1
    INTO v_sifra
    FROM ziralni.kuf;

    -- KUF redni broj; red brojača ostaje zaključan do COMMIT-a.
    CALL erp.kuf_brojac_unos(
        YEAR(CURRENT_DATE()),
        1,
        v_kuf_broj,
        v_kuf_zadnji
    );

    INSERT INTO ziralni.kuf
    (
        sifra_tabele,
        sifra_kuf,
        vrsta_kuf,
        sifra_dobavljaca,
        broj_racuna,
        datum_racuna,
        opis,
        iskazani_pdv,
        ulazni_pdv,
        ukupno,
        datum_unosa,
        racun_placen,
        vrsta_pdv,
        sifra_knjizenja,
        dodatni_opis_troska,
        sinhronizovano,
        tip_dokumenta_el_kuf,
        broj_kufa_za_vodjenje_evidencije
    )
    VALUES
    (
        v_sifra,
        v_sifra,
        1,
        v_dobavljac,
        v_broj_racuna,
        v_datum,
        v_opis,
        v_iskazani,
        v_ulazni,
        v_ukupno,
        NOW(),
        0,
        v_vrsta_pdv,
        0,
        COALESCE(v_dodatni, '-'),
        0,
        v_tip,
        v_kuf_broj
    );

    COMMIT;

    DO RELEASE_LOCK('ziralni_kalkulacija_unos');
    SET v_lock = 0;

    SELECT
        1 AS uspjesno,
        'Trosak je upisan u KUF.' AS poruka,
        v_sifra AS sifra_kuf,
        v_kuf_broj AS kuf_broj;

END$$

DELIMITER ;


-- =====================================================================
-- 2. erp.kalkulacija_troskovi_opis_troska_pregled()
-- =====================================================================
-- Šifarnik opisa troška za izbor na ekranu.

DROP PROCEDURE IF EXISTS erp.kalkulacija_troskovi_opis_troska_pregled;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.kalkulacija_troskovi_opis_troska_pregled()
BEGIN

    SELECT
        sif_tabele,
        opis_troska,
        koto_knjizenja
    FROM ziralni.kuf_troskovi
    WHERE opis_troska IS NOT NULL
      AND TRIM(opis_troska) <> ''
    ORDER BY opis_troska;

END$$

DELIMITER ;


-- =====================================================================
-- 3. erp.kalkulacija_troskovi_opis_unos(p_json)
-- =====================================================================
-- JSON: { opis_troska, koto_knjizenja }
-- sif_tabele = MAX + 1. Isti opis (bez obzira na velika/mala slova i
-- razmake na krajevima) ne može dva puta.
-- Konto je obavezan, mora postojati u erp.kontni_plan i imati najmanje 4
-- cifre (konta sa 1-3 cifre su noseća / sintetička i ne knjiže se).
-- Vraća: uspjesno, poruka, sif_tabele, opis_troska, koto_knjizenja.

DROP PROCEDURE IF EXISTS erp.kalkulacija_troskovi_opis_unos;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.kalkulacija_troskovi_opis_unos(
    IN p_json JSON
)
BEGIN

    DECLARE v_lock INT DEFAULT 0;
    DECLARE v_sifra INT;
    DECLARE v_opis VARCHAR(100);
    DECLARE v_konto VARCHAR(20);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        IF v_lock = 1 THEN
            DO RELEASE_LOCK('ziralni_kuf_troskovi_unos');
        END IF;
        RESIGNAL;
    END;

    IF p_json IS NULL OR JSON_TYPE(p_json) <> 'OBJECT' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravan JSON opisa troska';
    END IF;

    SET v_opis = NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.opis_troska'))), '');
    SET v_konto = NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.koto_knjizenja'))), '');

    IF v_opis IS NULL OR v_opis = 'null' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Unesite opis troska';
    END IF;

    IF v_konto IS NULL OR v_konto = 'null' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Izaberite konto iz kontnog plana';
    END IF;

    IF CHAR_LENGTH(v_konto) < 4 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Konto mora imati najmanje 4 cifre (noseca konta se ne biraju)';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM erp.kontni_plan
        WHERE TRIM(konto) = CONVERT(v_konto USING utf8mb4) COLLATE utf8mb4_unicode_ci
    ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Konto ne postoji u kontnom planu';
    END IF;

    SELECT GET_LOCK('ziralni_kuf_troskovi_unos', 10) INTO v_lock;

    IF COALESCE(v_lock, 0) <> 1 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Unos opisa je zauzet. Pokusajte ponovo.';
    END IF;

    START TRANSACTION;

    IF EXISTS (
        SELECT 1
        FROM ziralni.kuf_troskovi
        WHERE LOWER(TRIM(opis_troska)) = LOWER(v_opis)
    ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Taj opis troska vec postoji';
    END IF;

    SELECT COALESCE(MAX(sif_tabele), 0) + 1
    INTO v_sifra
    FROM ziralni.kuf_troskovi;

    INSERT INTO ziralni.kuf_troskovi
    (
        sif_tabele,
        opis_troska,
        koto_knjizenja,
        sinhronizovano
    )
    VALUES
    (
        v_sifra,
        v_opis,
        v_konto,
        0
    );

    COMMIT;

    DO RELEASE_LOCK('ziralni_kuf_troskovi_unos');
    SET v_lock = 0;

    SELECT
        1 AS uspjesno,
        'Opis troska je dodat.' AS poruka,
        v_sifra AS sif_tabele,
        v_opis AS opis_troska,
        v_konto AS koto_knjizenja;

END$$

DELIMITER ;


-- =====================================================================
-- 4. erp.kontni_plan_pregled()
-- =====================================================================
-- Cijeli kontni plan za izbor konta. Sortirano po kontu kao tekstu, pa
-- noseća konta stoje iznad svojih podkonta (5, 51, 513, 5130, 5131...).
--   nivo     = broj cifara konta
--   za_izbor = 1 samo za konta sa najmanje 4 cifre; noseća (1-3 cifre) se
--              prikazuju, ali se ne mogu izabrati.

DROP PROCEDURE IF EXISTS erp.kontni_plan_pregled;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.kontni_plan_pregled()
BEGIN

    SELECT
        sifra_tabele,
        TRIM(konto) AS konto,
        naziv,
        trazi_partnera,
        bilans,
        prenos,
        CHAR_LENGTH(TRIM(konto)) AS nivo,
        IF(CHAR_LENGTH(TRIM(konto)) >= 4, 1, 0) AS za_izbor
    FROM erp.kontni_plan
    WHERE konto IS NOT NULL
      AND TRIM(konto) <> ''
    ORDER BY TRIM(konto);

END$$

DELIMITER ;


-- =====================================================================
-- 5. erp.kalkulacija_troskovi_pregled()
-- =====================================================================
-- Svi računi troškova iz ziralni.kuf sa podacima dobavljača, za ekran
-- "Pregledi -> Pregled troškova" (TroskoviPregled.tsx). Period i pretraga se
-- filtriraju na ekranu (kao kod erp.kalkulacija_gl_pregled).
--   konto    = konto iz kuf_troskovi za taj opis (opis je u kuf upisan kao
--              tekst, pa se veže po nazivu; kod duplih naziva uzima se prvi)
--   osnovica = ukupno - iskazani_pdv

DROP PROCEDURE IF EXISTS erp.kalkulacija_troskovi_pregled;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.kalkulacija_troskovi_pregled()
BEGIN

    SELECT
        k.sifra_kuf,
        k.datum_racuna,
        k.datum_unosa,
        k.sifra_dobavljaca,
        d.naziv_partnera  AS naziv_dobavljaca,
        d.adresa_partnera AS adresa_dobavljaca,
        d.Naziv_grada     AS grad_dobavljaca,
        d.Naziv_drzave    AS drzava_dobavljaca,
        d.jib             AS jib_dobavljaca,
        d.pib             AS pib_dobavljaca,
        k.broj_racuna,
        k.opis,
        (
            SELECT t.koto_knjizenja
            FROM ziralni.kuf_troskovi t
            WHERE TRIM(t.opis_troska) = TRIM(k.opis)
            ORDER BY t.sif_tabele
            LIMIT 1
        ) AS konto,
        k.dodatni_opis_troska,
        ROUND(COALESCE(k.ukupno, 0) - COALESCE(k.iskazani_pdv, 0), 2) AS osnovica,
        k.iskazani_pdv,
        k.ulazni_pdv,
        k.ukupno,
        k.racun_placen,
        k.vrsta_pdv,
        k.tip_dokumenta_el_kuf
    FROM ziralni.kuf k
    LEFT JOIN ziralni.q_dobavljaci d
        ON d.sifra_dobavljaca = k.sifra_dobavljaca
    ORDER BY k.sifra_kuf DESC;

END$$

DELIMITER ;
