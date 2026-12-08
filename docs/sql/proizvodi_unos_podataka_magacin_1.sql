-- =====================================================================
-- erp.proizvodi_unos_podataka_magacin_1
--
-- Unos proizvoda u magacin 1 (radni nalog) — zamjena za staru aplikaciju.
--
-- Ulaz (JSON):
-- {
--   "nalozi_proizvodnje": [14249, 14250],        -- opciono: aplikacija_kese.otvaranje_radnog_naloga.sifra_naloga
--   "stavke": [
--     {
--       "sifra_proizvoda": 70,
--       "kolicina": 1000,
--       "sirovine": [
--         { "sifra_sirovine": 365, "kolicina": 334 },
--         { "sifra_sirovine": 927, "kolicina": 1 }
--       ]
--     }
--   ]
-- }
--
-- Tok:
--   1) validacija (proizvodi/sirovine postoje u erp.artikli, količine > 0,
--      stanje sirovina u erp.artikli dovoljno, nalozi proizvodnje nisu već preneseni)
--   2) ziralni.radni_nalog_gl                -> novi nalog (sifra_naloga AUTO_INCREMENT)
--   3) ziralni.radni_nalog_po_proizvod       -> svaka stavka = sifra_tabele 1..n;
--                                              prva sirovina nosi podatke proizvoda,
--                                              ostale sirovine sifra_proizvoda = 0 (kao stara app)
--   4) ziralni.radni_nalog_prenos (M1)       -> količina +, proizvodna cijena ponderisana,
--                                              VPC iz erp.artikli, transferna ostaje stara
--   5) skidanje sirovina                     -> erp.artikli i ziralni.proizvodi
--   6) aplikacija_kese.otvaranje_radnog_naloga.broj_rn = novi sifra_naloga
--
-- Sve cijene se uzimaju iz erp.artikli:
--   cijena_sirovine    = erp.artikli.cijena_bez (sirovina)
--   cijena_vpc         = erp.artikli.vpc        (proizvod)
--   kostanje_proizvoda = SUM(kolicina_sirovine * cijena_sirovine) / kolicina_proizvoda
-- =====================================================================

DROP PROCEDURE IF EXISTS erp.proizvodi_unos_podataka_magacin_1;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.proizvodi_unos_podataka_magacin_1(IN p_json JSON)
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

  START TRANSACTION;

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
  INSERT INTO ziralni.radni_nalog_gl
    (datum_naloga, vreme_naloga, ukupno, sifra_knjizenja, storniran, sinhronizovano)
  VALUES
    (CURDATE(), v_sada, 0, 0, 0, 0);

  SET v_nalog = LAST_INSERT_ID();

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

    SET v_i = v_i + 1;
  END WHILE;

  -- ── 7) Skidanje sirovina sa stanja (obe tabele) ───────────────────
  UPDATE erp.artikli a
    JOIN tmp_m1_sir_ukupno u ON u.sifra_sirovine = a.sifra_proizvoda
     SET a.kolicina_proizvoda = IFNULL(a.kolicina_proizvoda, 0) - u.ukupno;

  UPDATE ziralni.proizvodi p
    JOIN tmp_m1_sir_ukupno u ON u.sifra_sirovine = p.sifra_proizvoda
     SET p.kolicina_proizvoda = IFNULL(p.kolicina_proizvoda, 0) - u.ukupno;

  -- ── 8) Veza sa proizvodnjom: nalog postaje "prenesen" ─────────────
  UPDATE aplikacija_kese.otvaranje_radnog_naloga o
    JOIN tmp_m1_nalozi n ON n.sifra_naloga = o.sifra_naloga
     SET o.broj_rn = v_nalog;

  COMMIT;

  DO RELEASE_LOCK('erp_proizvodi_unos_magacin_1');
  SET v_lock = 0;

  DROP TEMPORARY TABLE IF EXISTS tmp_m1_stavke;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_sirovine;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_sir_ukupno;
  DROP TEMPORARY TABLE IF EXISTS tmp_m1_nalozi;

  -- ── 9) Rezultat ───────────────────────────────────────────────────
  SELECT 1             AS success,
         v_nalog       AS sifra_naloga,
         v_broj_stavki AS broj_stavki,
         v_broj_naloga AS broj_naloga_proizvodnje,
         'Unos u magacin 1 je uspješno sačuvan.' AS poruka;
END$$

DELIMITER ;
