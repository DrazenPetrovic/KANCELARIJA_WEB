-- Procedure za evidenciju IOS-a (tabela erp.ios_evidencija, vidi ios_evidencija.sql).
--
-- Statusi:
--   1 = ODŠTAMPAN, 2 = POSLAN, 3 = VRAĆEN - SAGLASAN, 4 = VRAĆEN - OSPOREN,
--   5 = PREĆUTNO USAGLAŠEN, 6 = ZAMIJENJEN


-- =============================================================================
-- erp.ios_unos — kreiranje ili osvježavanje IOS-a pri štampi
-- =============================================================================
-- JSON:
-- {
--   "partner_id": 732,
--   "na_dan": "2026-12-31",
--   "mjesto": "Banja Luka",
--   "rok_dana": 8,
--   "ukupno_duguje": 395747.93,
--   "ukupno_potrazuje": 314660.38,
--   "saldo": 81087.55,
--   "stavke": [ ... ],            -- snimak stavki koje su odštampane
--   "operater": "Marko"
-- }
--
-- Pravila:
--  - Ako partner već ima NEPOSLAN IOS (status 1) → isti red se osvježava
--    (novi snimak stanja, broj_stampanja + 1) — token ostaje isti.
--  - Inače se pravi novi red sa sljedećim rednim brojem u godini stanja
--    (YEAR(na_dan) — IOS na 31.12.2026 štampan u januaru 2027 je 2026).
--  - Ako za istog partnera i isti datum stanja postoji POSLAN IOS (status 2,
--    nije vraćen), on postaje ZAMIJENJEN (6) i pokazuje na novi.
-- Vraća red sa ios_id, tokenom, statusom i oznakom da li je novi.

DROP PROCEDURE IF EXISTS erp.ios_unos;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.ios_unos(
    IN p_json JSON
)
BEGIN
    DECLARE v_partner_id INT;
    DECLARE v_na_dan DATE;
    DECLARE v_mjesto VARCHAR(100);
    DECLARE v_rok_dana SMALLINT;
    DECLARE v_duguje DECIMAL(15,2);
    DECLARE v_potrazuje DECIMAL(15,2);
    DECLARE v_saldo DECIMAL(15,2);
    DECLARE v_stavke JSON;
    DECLARE v_operater VARCHAR(100);
    DECLARE v_godina SMALLINT;
    DECLARE v_redni_broj INT UNSIGNED;
    DECLARE v_ios_id INT UNSIGNED DEFAULT NULL;
    DECLARE v_novi TINYINT DEFAULT 0;
    DECLARE v_postoji_partner INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET v_partner_id = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.partner_id')) AS SIGNED);
    SET v_na_dan     = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.na_dan')) AS DATE);
    SET v_mjesto     = NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.mjesto'))), '');
    SET v_rok_dana   = COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.rok_dana')) AS SIGNED), 8);
    SET v_duguje     = COALESCE(CAST(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.ukupno_duguje')), 'null') AS DECIMAL(15,2)), 0);
    SET v_potrazuje  = COALESCE(CAST(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.ukupno_potrazuje')), 'null') AS DECIMAL(15,2)), 0);
    SET v_saldo      = COALESCE(CAST(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.saldo')), 'null') AS DECIMAL(15,2)), 0);
    SET v_stavke     = JSON_EXTRACT(p_json, '$.stavke');
    SET v_operater   = NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.operater'))), '');

    -- JSON null → SQL 'null' string nakon JSON_UNQUOTE
    IF v_mjesto = 'null' THEN SET v_mjesto = NULL; END IF;
    IF v_operater = 'null' THEN SET v_operater = NULL; END IF;

    IF v_partner_id IS NULL OR v_partner_id <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Neispravna sifra partnera';
    END IF;

    IF v_na_dan IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Neispravan datum stanja';
    END IF;

    IF v_rok_dana IS NULL OR v_rok_dana <= 0 THEN
        SET v_rok_dana = 8;
    END IF;

    SELECT COUNT(*) INTO v_postoji_partner
    FROM erp.partneri
    WHERE partner_id = v_partner_id;

    IF v_postoji_partner = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Partner ne postoji';
    END IF;

    START TRANSACTION;

    -- Postojeći neposlan IOS partnera (najviše jedan — uq_ios_otvoren_partner).
    SELECT ios_id INTO v_ios_id
    FROM erp.ios_evidencija
    WHERE partner_id = v_partner_id
      AND status = 1
    LIMIT 1
    FOR UPDATE;

    IF v_ios_id IS NOT NULL THEN

        UPDATE erp.ios_evidencija
        SET na_dan              = v_na_dan,
            mjesto              = v_mjesto,
            rok_dana            = v_rok_dana,
            ukupno_duguje       = v_duguje,
            ukupno_potrazuje    = v_potrazuje,
            saldo               = v_saldo,
            stavke_json         = v_stavke,
            datum_zadnje_stampe = NOW(),
            operater_stampe     = v_operater,
            broj_stampanja      = broj_stampanja + 1
        WHERE ios_id = v_ios_id;

    ELSE

        SET v_godina = YEAR(v_na_dan);

        SELECT COALESCE(MAX(redni_broj), 0) + 1 INTO v_redni_broj
        FROM erp.ios_evidencija
        WHERE godina = v_godina
        FOR UPDATE;

        INSERT INTO erp.ios_evidencija (
            godina, redni_broj, partner_id, na_dan, mjesto, rok_dana,
            ukupno_duguje, ukupno_potrazuje, saldo, stavke_json,
            status, operater_kreiranja, datum_zadnje_stampe, operater_stampe,
            broj_stampanja
        ) VALUES (
            v_godina, v_redni_broj, v_partner_id, v_na_dan, v_mjesto, v_rok_dana,
            v_duguje, v_potrazuje, v_saldo, v_stavke,
            1, v_operater, NOW(), v_operater,
            1
        );

        SET v_ios_id = LAST_INSERT_ID();
        SET v_novi = 1;

    END IF;

    -- Poslan, a nevraćen IOS za isti datum stanja je zamijenjen ovim.
    UPDATE erp.ios_evidencija
    SET status = 6,
        zamijenjen_sa_ios_id = v_ios_id
    WHERE partner_id = v_partner_id
      AND na_dan = v_na_dan
      AND status = 2
      AND ios_id <> v_ios_id;

    COMMIT;

    SELECT
        e.ios_id,
        e.token,
        e.godina,
        e.redni_broj,
        e.partner_id,
        e.na_dan,
        e.saldo,
        e.status,
        e.broj_stampanja,
        v_novi AS novi
    FROM erp.ios_evidencija e
    WHERE e.ios_id = v_ios_id;

END$$

DELIMITER ;


-- =============================================================================
-- erp.ios_pregled — lista IOS-a (frontend razvrstava po statusu)
-- =============================================================================
-- p_godina: godina stanja; NULL = sve godine.
-- stavke_json se ne vraća (može biti veliko) — za ponovnu štampu se čita
-- pojedinačno po ios_id.
-- rok_istekao = 1 ako je IOS poslan, nije vraćen, a prošao je rok za odgovor.

DROP PROCEDURE IF EXISTS erp.ios_pregled;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.ios_pregled(
    IN p_godina INT
)
BEGIN
    SELECT
        e.ios_id,
        e.token,
        e.godina,
        e.redni_broj,
        e.partner_id,
        p.naziv,
        p.skraceni_naziv,
        p.jib,
        p.pib,
        p.adresa,
        p.grad,
        p.postanski_broj,
        e.na_dan,
        e.mjesto,
        e.rok_dana,
        e.ukupno_duguje,
        e.ukupno_potrazuje,
        e.saldo,
        e.status,
        CASE e.status
            WHEN 1 THEN 'ODŠTAMPAN'
            WHEN 2 THEN 'POSLAN'
            WHEN 3 THEN 'VRAĆEN - SAGLASAN'
            WHEN 4 THEN 'VRAĆEN - OSPOREN'
            WHEN 5 THEN 'PREĆUTNO USAGLAŠEN'
            WHEN 6 THEN 'ZAMIJENJEN'
        END AS status_opis,
        e.datum_kreiranja,
        e.operater_kreiranja,
        e.datum_zadnje_stampe,
        e.operater_stampe,
        e.broj_stampanja,
        e.datum_slanja,
        e.operater_slanja,
        e.datum_povrata,
        e.operater_povrata,
        e.osporeni_iznos,
        e.napomena_povrata,
        e.zamijenjen_sa_ios_id,
        z.token AS zamijenjen_sa_token,
        CASE
            WHEN e.status = 2
             AND DATE_ADD(DATE(e.datum_slanja), INTERVAL e.rok_dana DAY) < CURDATE()
            THEN 1 ELSE 0
        END AS rok_istekao
    FROM erp.ios_evidencija e
    LEFT JOIN erp.partneri p ON p.partner_id = e.partner_id
    LEFT JOIN erp.ios_evidencija z ON z.ios_id = e.zamijenjen_sa_ios_id
    WHERE p_godina IS NULL OR e.godina = p_godina
    ORDER BY e.godina DESC, e.redni_broj DESC;
END$$

DELIMITER ;


-- =============================================================================
-- erp.ios_azuriranje — promjena statusa na osnovu skeniranog barkoda (tokena)
-- =============================================================================
-- JSON:
-- {
--   "token": "IOS-2026-000123",
--   "status": 3,                  -- 2 = poslan, 3 = vraćen saglasan,
--                                 -- 4 = vraćen osporen, 5 = prećutno usaglašen
--   "osporeni_iznos": 1250.00,    -- samo za status 4 (nije obavezno)
--   "napomena": "...",            -- nije obavezno
--   "operater": "Marko"
-- }
--
-- Dozvoljeni prelazi:
--   1 → 2              (skeniranje pri pakovanju u kovertu)
--   1, 2, 5 → 3 ili 4  (povrat; i kad nije skeniran pri slanju, i kad stigne
--                       nakon što je proglašen prećutno usaglašenim)
--   2 → 5              (istekao rok bez odgovora)
-- Zamijenjen (6) i već vraćen (3, 4) IOS se ne mijenja — greška sa opisom.
-- Vraća ažurirani red.

DROP PROCEDURE IF EXISTS erp.ios_azuriranje;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.ios_azuriranje(
    IN p_json JSON
)
BEGIN
    -- Ista kolacija kao kolona token — inače "Illegal mix of collations".
    DECLARE v_token VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    DECLARE v_novi_status TINYINT;
    DECLARE v_osporeni DECIMAL(15,2);
    DECLARE v_napomena VARCHAR(500);
    DECLARE v_operater VARCHAR(100);
    DECLARE v_ios_id INT UNSIGNED DEFAULT NULL;
    DECLARE v_status TINYINT;
    DECLARE v_datum_povrata DATETIME;
    DECLARE v_zamjena VARCHAR(20);
    DECLARE v_poruka VARCHAR(255);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET v_token       = UPPER(TRIM(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.token'))));
    SET v_novi_status = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.status')) AS SIGNED);
    SET v_osporeni    = CAST(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.osporeni_iznos')), 'null') AS DECIMAL(15,2));
    SET v_napomena    = NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.napomena'))), '');
    SET v_operater    = NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.operater'))), '');

    IF v_napomena = 'null' THEN SET v_napomena = NULL; END IF;
    IF v_operater = 'null' THEN SET v_operater = NULL; END IF;

    IF v_token IS NULL OR v_token = '' OR v_token = 'NULL' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Nije unesen barkod IOS-a';
    END IF;

    IF v_novi_status IS NULL OR v_novi_status NOT IN (2, 3, 4, 5) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Neispravan novi status IOS-a';
    END IF;

    START TRANSACTION;

    SELECT e.ios_id, e.status, e.datum_povrata, z.token
      INTO v_ios_id, v_status, v_datum_povrata, v_zamjena
    FROM erp.ios_evidencija e
    LEFT JOIN erp.ios_evidencija z ON z.ios_id = e.zamijenjen_sa_ios_id
    WHERE e.token = v_token
    LIMIT 1
    FOR UPDATE;

    IF v_ios_id IS NULL THEN
        SET v_poruka = CONCAT('IOS ', v_token, ' ne postoji');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka;
    END IF;

    IF v_status = 6 THEN
        SET v_poruka = CONCAT('IOS ', v_token, ' je zamijenjen novim: ', COALESCE(v_zamjena, '?'));
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka;
    END IF;

    IF v_status IN (3, 4) THEN
        SET v_poruka = CONCAT('IOS ', v_token, ' je vec vracen ',
                              DATE_FORMAT(v_datum_povrata, '%d.%m.%Y'));
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka;
    END IF;

    IF v_novi_status = 2 AND v_status <> 1 THEN
        SET v_poruka = CONCAT('IOS ', v_token, ' je vec poslan');
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_poruka;
    END IF;

    IF v_novi_status = 5 AND v_status <> 2 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Precutno usaglasen moze biti samo poslan IOS';
    END IF;

    IF v_novi_status = 2 THEN

        UPDATE erp.ios_evidencija
        SET status = 2,
            datum_slanja = NOW(),
            operater_slanja = v_operater
        WHERE ios_id = v_ios_id;

    ELSEIF v_novi_status = 5 THEN

        UPDATE erp.ios_evidencija
        SET status = 5,
            napomena_povrata = COALESCE(v_napomena, napomena_povrata)
        WHERE ios_id = v_ios_id;

    ELSE

        UPDATE erp.ios_evidencija
        SET status = v_novi_status,
            datum_povrata = NOW(),
            operater_povrata = v_operater,
            osporeni_iznos = IF(v_novi_status = 4, v_osporeni, NULL),
            napomena_povrata = v_napomena
        WHERE ios_id = v_ios_id;

    END IF;

    COMMIT;

    SELECT
        e.ios_id,
        e.token,
        e.partner_id,
        p.naziv,
        e.na_dan,
        e.saldo,
        e.status,
        CASE e.status
            WHEN 1 THEN 'ODŠTAMPAN'
            WHEN 2 THEN 'POSLAN'
            WHEN 3 THEN 'VRAĆEN - SAGLASAN'
            WHEN 4 THEN 'VRAĆEN - OSPOREN'
            WHEN 5 THEN 'PREĆUTNO USAGLAŠEN'
            WHEN 6 THEN 'ZAMIJENJEN'
        END AS status_opis,
        e.datum_slanja,
        e.datum_povrata,
        e.osporeni_iznos,
        e.napomena_povrata
    FROM erp.ios_evidencija e
    LEFT JOIN erp.partneri p ON p.partner_id = e.partner_id
    WHERE e.ios_id = v_ios_id;

END$$

DELIMITER ;
