-- =====================================================================
-- MAGACINI 2027 — KORAK 1b: nove tabele
--
-- Samo dodaje dvije prazne tabele; postojeće tabele i procedure se ne
-- mijenjaju, pa program radi isto kao i do sada.
--
-- Magacini:
--   1 = proizvodi iz proizvodnje
--   2 = veleprodaja (i sirovine)
--   3 = maloprodaja
-- =====================================================================

-- Trenutno stanje: jedan red po magacinu i proizvodu.
CREATE TABLE IF NOT EXISTS erp.magacin_zalihe (
  magacin_id       TINYINT UNSIGNED NOT NULL COMMENT '1 = proizvodnja, 2 = veleprodaja, 3 = maloprodaja',
  sifra_proizvoda  INT UNSIGNED     NOT NULL,
  kolicina         DECIMAL(15,3)    NOT NULL DEFAULT 0.000,
  nabavna_cijena   DECIMAL(13,5)    NOT NULL DEFAULT 0.00000 COMMENT 'ponderisana; za magacin 1 = proizvodna cijena',
  vrijeme_izmjene  TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (magacin_id, sifra_proizvoda),
  KEY idx_magacin_zalihe_proizvod (sifra_proizvoda)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Svaki ulaz i izlaz. Prenos između magacina = DVA reda: izlaz iz jednog
-- i ulaz u drugi, a smjer se vidi iz kolone magacin_veza_id.
CREATE TABLE IF NOT EXISTS erp.magacin_promet (
  promet_id        BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  godina           SMALLINT UNSIGNED NOT NULL COMMENT 'obavezna uz dokument_id: šifre u ziralni svake godine kreću od 1',
  datum            DATETIME          NOT NULL COMMENT 'datum dokumenta',
  magacin_id       TINYINT UNSIGNED  NOT NULL COMMENT '1 = proizvodnja, 2 = veleprodaja, 3 = maloprodaja',
  magacin_veza_id  TINYINT UNSIGNED  DEFAULT NULL COMMENT 'samo za prenos: drugi magacin (kod izlaza = u koji, kod ulaza = iz kojeg)',
  sifra_proizvoda  INT UNSIGNED      NOT NULL,
  vrsta_dokumenta  VARCHAR(20)       NOT NULL COMMENT 'POCETNO, KALK, KALK_STORNO, PROIZVODNJA, SIROVINA, PRENOS, MP, VP, KO_MP, KO_VP',
  dokument_id      INT UNSIGNED      NOT NULL DEFAULT 0 COMMENT 'šifra dokumenta u ziralni; za M2-M3 šifra računa (sifra_tabele)',
  broj_dokumenta   VARCHAR(50)       DEFAULT NULL COMMENT 'broj za prikaz',
  ulaz             DECIMAL(15,3)     NOT NULL DEFAULT 0.000,
  izlaz            DECIMAL(15,3)     NOT NULL DEFAULT 0.000,
  nabavna_cijena   DECIMAL(13,5)     NOT NULL DEFAULT 0.00000,
  prodajna_cijena  DECIMAL(13,5)     NOT NULL DEFAULT 0.00000 COMMENT 'bez PDV-a; 0 gdje ne postoji',
  vrijeme_unosa    TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (promet_id),
  KEY idx_magacin_promet_kartica (sifra_proizvoda, magacin_id, datum),
  KEY idx_magacin_promet_magacin (magacin_id, datum),
  KEY idx_magacin_promet_dokument (godina, vrsta_dokumenta, dokument_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Kontrola: treba da vrati 2 reda.
SELECT TABLE_NAME, CREATE_TIME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'erp'
  AND TABLE_NAME IN ('magacin_zalihe', 'magacin_promet');
