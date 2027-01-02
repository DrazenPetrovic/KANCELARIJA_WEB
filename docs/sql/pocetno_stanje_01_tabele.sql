-- =====================================================================
-- POČETNO STANJE: erp.artikli_pocetno_stanje i erp.partneri_pocetno_stanje
--
-- Uzor: ziralni.proizvodi_pocetnostanje i ziralni.pocetno_stanje_partnera.
-- Razlika: kolona godina, pa u istoj tabeli ostaju sve godine.
-- ziralni se ne mijenja.
-- =====================================================================

CREATE TABLE IF NOT EXISTS erp.artikli_pocetno_stanje (
  godina           SMALLINT UNSIGNED NOT NULL,
  sifra_proizvoda  INT UNSIGNED      NOT NULL,
  kolicina         DECIMAL(15,3)     NOT NULL DEFAULT 0.000,
  nabavna_cijena   DECIMAL(13,5)     NOT NULL DEFAULT 0.00000,
  vpc              DECIMAL(10,2)     NOT NULL DEFAULT 0.00,
  datum            DATETIME          NOT NULL,
  vrijeme_unosa    TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (godina, sifra_proizvoda),
  KEY idx_artikli_ps_proizvod (sifra_proizvoda)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS erp.partneri_pocetno_stanje (
  godina           SMALLINT UNSIGNED NOT NULL,
  partner_id       INT               NOT NULL COMMENT 'erp.partneri.partner_id = ziralni.sifra_partnera',
  duguje           DECIMAL(15,2)     NOT NULL DEFAULT 0.00 COMMENT 'partner kao KUPAC: koliko on duguje nama',
  potrazuje        DECIMAL(15,2)     NOT NULL DEFAULT 0.00 COMMENT 'partner kao DOBAVLJAČ: koliko mi dugujemo njemu',
  racun_placen     TINYINT           NOT NULL DEFAULT 0,
  datum            DATETIME          NOT NULL,
  vrijeme_unosa    TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (godina, partner_id),
  KEY idx_partneri_ps_partner (partner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Prepisivanje 2027 (drugo pokretanje prijavljuje grešku i ne mijenja ništa)
INSERT INTO erp.artikli_pocetno_stanje
  (godina, sifra_proizvoda, kolicina, nabavna_cijena, vpc, datum)
SELECT 2027, sifra_proizvoda, IFNULL(kolicina_na_stanju, 0),
       IFNULL(nabavna_cijena, 0), IFNULL(vpc, 0), vreme
FROM ziralni.proizvodi_pocetnostanje
WHERE YEAR(vreme) = 2027;

INSERT INTO erp.partneri_pocetno_stanje
  (godina, partner_id, duguje, potrazuje, racun_placen, datum)
SELECT 2027, sifra_partnera, IFNULL(duguje, 0), IFNULL(potrazuje, 0),
       IFNULL(racun_placen, 0), datum
FROM ziralni.pocetno_stanje_partnera
WHERE YEAR(datum) = 2027;

COMMIT;

-- Kontrola: u svakom redu erp i ziralni treba da budu isti
SELECT 'Artikli: broj' AS provjera,
       (SELECT COUNT(*) FROM erp.artikli_pocetno_stanje WHERE godina = 2027) AS erp,
       (SELECT COUNT(*) FROM ziralni.proizvodi_pocetnostanje) AS ziralni
UNION ALL
SELECT 'Artikli: nabavna vrijednost',
       (SELECT ROUND(SUM(kolicina * nabavna_cijena), 2) FROM erp.artikli_pocetno_stanje WHERE godina = 2027),
       (SELECT ROUND(SUM(kolicina_na_stanju * nabavna_cijena), 2) FROM ziralni.proizvodi_pocetnostanje)
UNION ALL
SELECT 'Partneri: broj',
       (SELECT COUNT(*) FROM erp.partneri_pocetno_stanje WHERE godina = 2027),
       (SELECT COUNT(*) FROM ziralni.pocetno_stanje_partnera)
UNION ALL
SELECT 'Partneri: duguje (kupci)',
       (SELECT SUM(duguje) FROM erp.partneri_pocetno_stanje WHERE godina = 2027),
       (SELECT SUM(duguje) FROM ziralni.pocetno_stanje_partnera)
UNION ALL
SELECT 'Partneri: potražuje (dobavljači)',
       (SELECT SUM(potrazuje) FROM erp.partneri_pocetno_stanje WHERE godina = 2027),
       (SELECT SUM(potrazuje) FROM ziralni.pocetno_stanje_partnera);
