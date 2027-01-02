-- =====================================================================
-- MAGACINI 2027: erp.artikli = ziralni.proizvodi
-- Prepisuje količinu, nabavnu cijenu i VPC. ziralni se ne mijenja.
-- Pokrenuti dok niko ne unosi račune, kalkulacije i proizvodnju.
-- =====================================================================

-- 1) Kopija starog stanja (pri ponovnom pokretanju ostaje prva kopija)
CREATE TABLE IF NOT EXISTS erp.bkp_artikli_20270102 AS
SELECT * FROM erp.artikli;

-- 2) Prepisivanje
SET @stari_safe = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

UPDATE erp.artikli a
JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
SET a.kolicina_proizvoda = IFNULL(p.kolicina_proizvoda, 0),
    a.cijena_bez         = IFNULL(p.cijena_bez, 0),
    a.vpc                = IFNULL(p.VPC, 0);

COMMIT;

SET SQL_SAFE_UPDATES = @stari_safe;

-- 3) Kontrola: razlika treba da bude 0
SELECT
  (SELECT COUNT(*) FROM erp.bkp_artikli_20270102) AS artikala_u_kopiji,
  COUNT(*) AS razlika
FROM erp.artikli a
JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
WHERE IFNULL(a.kolicina_proizvoda, 0) <> IFNULL(p.kolicina_proizvoda, 0)
   OR ROUND(IFNULL(a.cijena_bez, 0), 5) <> ROUND(IFNULL(p.cijena_bez, 0), 5)
   OR ROUND(a.vpc, 2) <> ROUND(IFNULL(p.VPC, 0), 2);

-- Povrat na staro, samo ako zatreba:
-- UPDATE erp.artikli a
-- JOIN erp.bkp_artikli_20270102 b ON b.sifra_proizvoda = a.sifra_proizvoda
-- SET a.kolicina_proizvoda = b.kolicina_proizvoda,
--     a.cijena_bez = b.cijena_bez,
--     a.vpc = b.vpc;
