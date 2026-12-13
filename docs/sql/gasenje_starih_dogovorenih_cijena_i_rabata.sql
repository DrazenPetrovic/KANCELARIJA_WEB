-- Gašenje (aktivno = 0) dogovorenih cijena i rabata koji nisu mijenjani od
-- 01.01.2026. Ništa se ne briše — redovi ostaju, samo se stavljaju van snage.
--   stara: erp.partneri_dogovorene_cijene   (i redovi bez datuma izmjene)
--   nova:  erp.partneri_dogovoreni_rabati
-- sinhronizovano = 0 da sinhronizacija pokupi promjenu.

-- ============================================================
-- 0) REZERVNA KOPIJA (preporučeno)
-- ============================================================
CREATE TABLE erp.bkp_partneri_dogovorene_cijene_20261213 AS
SELECT * FROM erp.partneri_dogovorene_cijene;

CREATE TABLE erp.bkp_partneri_dogovoreni_rabati_20261213 AS
SELECT * FROM erp.partneri_dogovoreni_rabati;

-- ============================================================
-- 1) PREGLED — koliko će se ugasiti
-- ============================================================
SELECT 'stara' AS tabela, COUNT(*) AS za_gasenje
  FROM erp.partneri_dogovorene_cijene
 WHERE aktivno = 1
   AND (vreme_izmjene < '2026-01-01' OR vreme_izmjene IS NULL)
UNION ALL
SELECT 'nova', COUNT(*)
  FROM erp.partneri_dogovoreni_rabati
 WHERE aktivno = 1
   AND vreme_izmjene < '2026-01-01';

-- ============================================================
-- 2) GAŠENJE
-- ============================================================
START TRANSACTION;

UPDATE erp.partneri_dogovorene_cijene
   SET aktivno = 0,
       sinhronizovano = 0
 WHERE aktivno = 1
   AND (vreme_izmjene < '2026-01-01' OR vreme_izmjene IS NULL);

-- vreme_izmjene se ne dira — ostaje datum zadnje stvarne izmjene rabata.
UPDATE erp.partneri_dogovoreni_rabati
   SET aktivno = 0,
       sinhronizovano = 0,
       vreme_izmjene = vreme_izmjene
 WHERE aktivno = 1
   AND vreme_izmjene < '2026-01-01';

-- Ako su brojevi u redu: COMMIT;   inače: ROLLBACK;
