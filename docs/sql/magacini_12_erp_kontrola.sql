-- =====================================================================
-- MAGACINI 2027 — KORAK 12: da li je erp.artikli isti kao ziralni.proizvodi
-- Samo čita, ništa ne mijenja.
-- =====================================================================

-- Upit 1: broj razlika po koloni, sve mora biti 0
SELECT
  IFNULL(SUM(NOT (BINARY IFNULL(a.naziv_proizvoda, '') = BINARY IFNULL(p.naziv_proizvoda, ''))), 0) AS naziv,
  IFNULL(SUM(NOT (BINARY IFNULL(a.jm, '') = BINARY IFNULL(p.jm, ''))), 0) AS jm,
  IFNULL(SUM(IFNULL(a.kolicina_proizvoda, 0) <> IFNULL(p.kolicina_proizvoda, 0)), 0) AS kolicina,
  IFNULL(SUM(IFNULL(a.cijena_bez, 0) <> IFNULL(p.cijena_bez, 0)), 0) AS nabavna,
  IFNULL(SUM(IFNULL(a.vpc, 0) <> IFNULL(p.vpc, 0)), 0) AS vpc,
  IFNULL(SUM(IFNULL(a.grupa_proizvoda, 0) <> IFNULL(p.grupa_proizvoda, 0)), 0) AS grupa,
  IFNULL(SUM(IFNULL(a.vrsta, 0) <> IFNULL(p.vrsta, 0)), 0) AS vrsta,
  IFNULL(SUM(IFNULL(a.sirovina_da, 0) <> IFNULL(p.sirovina_da, 0)), 0) AS sirovina,
  IFNULL(SUM(NOT (BINARY IFNULL(a.barkod, '') = BINARY IFNULL(p.barkod, ''))), 0) AS barkod,
  IFNULL(SUM(IFNULL(a.koristiti_za_ponudu, 0) <> IFNULL(p.koristiti_za_ponudu, 0)), 0) AS za_ponudu,
  (SELECT COUNT(*) FROM ziralni.proizvodi x
    LEFT JOIN erp.artikli y ON y.sifra_proizvoda = x.sifra_proizvoda
    WHERE y.sifra_proizvoda IS NULL) AS nema_u_erp,
  (SELECT COUNT(*) FROM erp.artikli y
    LEFT JOIN ziralni.proizvodi x ON x.sifra_proizvoda = y.sifra_proizvoda
    WHERE x.sifra_proizvoda IS NULL) AS nema_u_ziralni,
  (SELECT COUNT(*) FROM erp.artikli y
    LEFT JOIN erp.artikli_grupe_artikla g ON g.sifra_grupe = y.grupa_proizvoda
    LEFT JOIN ziralni.grupe_proizvoda gz ON gz.sifra_grupe = y.grupa_proizvoda
    WHERE g.sifra_grupe IS NULL OR gz.sifra_grupe IS NULL
       OR NOT (BINARY IFNULL(g.naziv_grupe, '') = BINARY IFNULL(gz.Naziv_grupe, ''))) AS grupe_razlika
FROM erp.artikli a
JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda;

-- Upit 2: koji su to artikli (prazno ako je sve isto)
SELECT a.sifra_proizvoda,
       a.naziv_proizvoda AS erp_naziv, p.naziv_proizvoda AS ziralni_naziv,
       a.jm AS erp_jm, p.jm AS ziralni_jm,
       a.kolicina_proizvoda AS erp_kol, p.kolicina_proizvoda AS ziralni_kol,
       a.cijena_bez AS erp_nab, p.cijena_bez AS ziralni_nab,
       a.vpc AS erp_vpc, p.VPC AS ziralni_vpc,
       a.grupa_proizvoda AS erp_grupa, p.grupa_proizvoda AS ziralni_grupa,
       a.vrsta AS erp_vrsta, p.vrsta AS ziralni_vrsta,
       a.sirovina_da AS erp_sir, p.sirovina_da AS ziralni_sir,
       a.barkod AS erp_barkod, p.barkod AS ziralni_barkod,
       a.koristiti_za_ponudu AS erp_ponuda, p.koristiti_za_ponudu AS ziralni_ponuda
FROM erp.artikli a
JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
WHERE NOT (BINARY IFNULL(a.naziv_proizvoda, '') = BINARY IFNULL(p.naziv_proizvoda, ''))
   OR NOT (BINARY IFNULL(a.jm, '') = BINARY IFNULL(p.jm, ''))
   OR IFNULL(a.kolicina_proizvoda, 0) <> IFNULL(p.kolicina_proizvoda, 0)
   OR IFNULL(a.cijena_bez, 0) <> IFNULL(p.cijena_bez, 0)
   OR IFNULL(a.vpc, 0) <> IFNULL(p.vpc, 0)
   OR IFNULL(a.grupa_proizvoda, 0) <> IFNULL(p.grupa_proizvoda, 0)
   OR IFNULL(a.vrsta, 0) <> IFNULL(p.vrsta, 0)
   OR IFNULL(a.sirovina_da, 0) <> IFNULL(p.sirovina_da, 0)
   OR NOT (BINARY IFNULL(a.barkod, '') = BINARY IFNULL(p.barkod, ''))
   OR IFNULL(a.koristiti_za_ponudu, 0) <> IFNULL(p.koristiti_za_ponudu, 0)
ORDER BY a.sifra_proizvoda;
