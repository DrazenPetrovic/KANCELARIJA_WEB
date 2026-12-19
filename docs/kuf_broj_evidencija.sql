-- KUF redni broj koji operater upisuje na fakturu — pamti se u bazi, a ne
-- samo izračuna i prikaže pri unosu.
--
--   ziralni.kalkulacija_gl.broj_kufa_za_vodjenje_evidencije  (KALK, ZT)
--   ziralni.kuf.broj_kufa_za_vodjenje_evidencije             (troškovi)
--
-- Brojeve dijeli erp.kuf_brojac: jedan red po godini, numeracija kreće od 1
-- svake godine. Broj se uzima preko erp.kuf_brojac_unos UNUTAR transakcije
-- koja upisuje dokument — red brojača ostaje zaključan do COMMIT-a, pa dva
-- operatera (kalkulacija i trošak u isto vrijeme) ne mogu dobiti isti broj,
-- a ROLLBACK vraća broj (nema rupa).


-- =====================================================================
-- 1. Kolona u ziralni.kuf (već dodata — ne pokretati ponovo)
-- =====================================================================
-- ALTER TABLE ziralni.kuf
--     ADD COLUMN broj_kufa_za_vodjenje_evidencije INT DEFAULT 0
--         COMMENT 'podatak koji se vodi evidencija za kalkulaciju i kuf'
--         AFTER tip_dokumenta_el_kuf;


-- =====================================================================
-- 2. Tabela brojača
-- =====================================================================

CREATE TABLE IF NOT EXISTS erp.kuf_brojac (
    godina       INT      NOT NULL,
    zadnji_broj  INT      NOT NULL DEFAULT 0
                 COMMENT 'zadnji dodijeljeni KUF redni broj u godini',
    azurirano    DATETIME DEFAULT NULL,
    PRIMARY KEY (godina)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='KUF redni broj po godini (kalkulacije + troskovi)';


-- =====================================================================
-- 3. Početno stanje za tekuću godinu
-- =====================================================================
-- Nastavlja se na dosadašnju numeraciju (broj redova q_kalkulacija_gl +
-- q_kuf, isto kao erp.kalkulacija_kuf_broj_odredjivanje). Računa se u
-- trenutku pokretanja; na dan 18.12.2026. to je 1147 + 905 = 2052, pa
-- sljedeći dokument dobija 2053.
-- INSERT IGNORE: ako red za godinu već postoji, ne dira ga.

INSERT IGNORE INTO erp.kuf_brojac (godina, zadnji_broj, azurirano)
SELECT
    YEAR(CURRENT_DATE()),
    (SELECT COUNT(*) FROM ziralni.q_kalkulacija_gl) +
    (SELECT COUNT(*) FROM ziralni.q_kuf),
    NOW();


-- =====================================================================
-- 4. erp.kuf_brojac_unos(p_godina, p_broj_dokumenata, OUT p_prvi_broj,
--                        OUT p_zadnji_broj)
-- =====================================================================
-- Rezerviše p_broj_dokumenata uzastopnih KUF brojeva u godini p_godina
-- (NULL = tekuća godina) i vraća prvi i zadnji.
--   - kalkulacija: 1 + broj ZT računa (KALK dobija prvi, ZT-ovi redom)
--   - trošak: 1
-- Prvi dokument u novoj godini automatski dobija 1.
--
-- Nema svoj START TRANSACTION / COMMIT: poziva se iz procedure koja upisuje
-- dokument, unutar njene transakcije. Tako je red brojača zaključan dok se
-- dokument ne upiše, a ROLLBACK te procedure vraća i brojač.
-- (Poziv van transakcije, uz autocommit, odmah trajno troši brojeve.)

DROP PROCEDURE IF EXISTS erp.kuf_brojac_unos;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.kuf_brojac_unos(
    IN  p_godina          INT,
    IN  p_broj_dokumenata INT,
    OUT p_prvi_broj       INT,
    OUT p_zadnji_broj     INT
)
BEGIN

    DECLARE v_godina INT;
    DECLARE v_broj   INT;

    SET v_godina = COALESCE(p_godina, YEAR(CURRENT_DATE()));
    SET v_broj   = COALESCE(p_broj_dokumenata, 1);

    IF v_broj < 1 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Broj dokumenata za KUF mora biti najmanje 1';
    END IF;

    IF v_godina < 2000 OR v_godina > 2100 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravna godina za KUF brojac';
    END IF;

    -- Atomsko povećanje; za novu godinu red se pravi i kreće od 1.
    -- Red ostaje zaključan do kraja transakcije pozivaoca.
    INSERT INTO erp.kuf_brojac (godina, zadnji_broj, azurirano)
    VALUES (v_godina, v_broj, NOW())
    ON DUPLICATE KEY UPDATE
        zadnji_broj = zadnji_broj + v_broj,
        azurirano   = NOW();

    SELECT zadnji_broj
    INTO p_zadnji_broj
    FROM erp.kuf_brojac
    WHERE godina = v_godina;

    SET p_prvi_broj = p_zadnji_broj - v_broj + 1;

END$$

DELIMITER ;


-- =====================================================================
-- 5. Test (ne troši brojeve — ROLLBACK na kraju)
-- =====================================================================
-- START TRANSACTION;
-- CALL erp.kuf_brojac_unos(NULL, 1, @prvi, @zadnji);
-- SELECT @prvi, @zadnji;                 -- trošak: npr. 2053, 2053
-- CALL erp.kuf_brojac_unos(NULL, 3, @prvi, @zadnji);
-- SELECT @prvi, @zadnji;                 -- KALK + 2 ZT: npr. 2054, 2056
-- CALL erp.kuf_brojac_unos(2027, 1, @prvi, @zadnji);
-- SELECT @prvi, @zadnji;                 -- nova godina: 1, 1
-- ROLLBACK;
-- SELECT * FROM erp.kuf_brojac;          -- stanje nepromijenjeno
