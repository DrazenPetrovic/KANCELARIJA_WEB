-- =====================================================================
-- MAGACINI 2027 — KORAK 1a: kontrola prelaza godine
--
-- SAMO ČITA PODATKE, ništa ne mijenja. Može se pokretati više puta.
-- =====================================================================

-- ── Upit 1: zbirna kontrola ──────────────────────────────────────────
SELECT 1 AS rb, 'Kopija ziralni_2026 postoji (1 = da)' AS provjera,
       CAST(COUNT(*) AS CHAR) AS rezultat
FROM information_schema.SCHEMATA
WHERE SCHEMA_NAME = 'ziralni_2026'

UNION ALL
SELECT 2, 'Početno stanje: broj proizvoda', CAST(COUNT(*) AS CHAR)
FROM ziralni.proizvodi_pocetnostanje

UNION ALL
SELECT 3, 'Početno stanje: datum od - do',
       CONCAT(IFNULL(MIN(vreme), '-'), ' / ', IFNULL(MAX(vreme), '-'))
FROM ziralni.proizvodi_pocetnostanje

UNION ALL
SELECT 4, 'Računi MP/VP/KO (vrsta 1-4): broj, datum od - do',
       CONCAT(COUNT(*), ' | ', IFNULL(MIN(datum_racuna), '-'), ' / ', IFNULL(MAX(datum_racuna), '-'))
FROM ziralni.racun_gl
WHERE vrsta_racuna_novi IN (1, 2, 3, 4)

UNION ALL
SELECT 5, 'Kalkulacije: broj, datum od - do',
       CONCAT(COUNT(*), ' | ', IFNULL(MIN(datum_kalkulacije), '-'), ' / ', IFNULL(MAX(datum_kalkulacije), '-'))
FROM ziralni.kalkulacija_gl

UNION ALL
SELECT 6, 'Radni nalozi: broj, datum od - do',
       CONCAT(COUNT(*), ' | ', IFNULL(MIN(datum_naloga), '-'), ' / ', IFNULL(MAX(datum_naloga), '-'))
FROM ziralni.radni_nalog_gl

UNION ALL
SELECT 7, 'Prenosi M1 -> M2: broj, datum od - do',
       CONCAT(COUNT(*), ' | ', IFNULL(MIN(datum_prebacivanja), '-'), ' / ', IFNULL(MAX(datum_prebacivanja), '-'))
FROM ziralni.radni_nalog_transfer_magacin_1_2

UNION ALL
SELECT 8, 'Prenosnica VP -> MP: broj, datum od - do',
       CONCAT(COUNT(*), ' | ', IFNULL(MIN(datum_prenosnice), '-'), ' / ', IFNULL(MAX(datum_prenosnice), '-'))
FROM ziralni.prenosnica_vp_mp

UNION ALL
SELECT 9, 'Magacin 1: broj proizvoda sa količinom (treba 0)', CAST(COUNT(*) AS CHAR)
FROM ziralni.radni_nalog_prenos
WHERE IFNULL(kolicina_proizvoda, 0) <> 0

UNION ALL
SELECT 10, 'Razlika stanja erp.artikli / ziralni.proizvodi: broj artikala', CAST(COUNT(*) AS CHAR)
FROM erp.artikli a
JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
WHERE a.vrsta <> 3
  AND IFNULL(a.kolicina_proizvoda, 0) <> IFNULL(p.kolicina_proizvoda, 0)

UNION ALL
SELECT 11, 'Artikli u minusu (ziralni.proizvodi)', CAST(COUNT(*) AS CHAR)
FROM erp.artikli a
JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
WHERE a.vrsta <> 3
  AND p.kolicina_proizvoda < 0

UNION ALL
SELECT 12, 'Artikli koji postoje samo u jednoj bazi', CAST(
         (SELECT COUNT(*) FROM erp.artikli a
          LEFT JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
          WHERE p.sifra_proizvoda IS NULL)
       + (SELECT COUNT(*) FROM ziralni.proizvodi p
          LEFT JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
          WHERE a.sifra_proizvoda IS NULL) AS CHAR)
ORDER BY rb;


-- ── Upit 2: artikli sa razlikom stanja ili u minusu (detalji) ────────
SELECT
  a.sifra_proizvoda,
  a.naziv_proizvoda,
  a.kolicina_proizvoda AS stanje_erp,
  p.kolicina_proizvoda AS stanje_ziralni
FROM erp.artikli a
JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
WHERE a.vrsta <> 3
  AND (IFNULL(a.kolicina_proizvoda, 0) <> IFNULL(p.kolicina_proizvoda, 0)
       OR p.kolicina_proizvoda < 0)
ORDER BY a.sifra_proizvoda;
