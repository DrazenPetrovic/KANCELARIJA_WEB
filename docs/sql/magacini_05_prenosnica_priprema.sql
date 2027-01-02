-- =====================================================================
-- MAGACINI 2027: priprema ziralni.prenosnica_vp_mp
-- U tabeli su samo stari redovi iz 2020. Pravi kopiju, prazni tabelu i
-- dodaje zastitu: jedan prenos po racunu i proizvodu.
-- Pokrenuti JEDNOM, prije magacini_06.
-- =====================================================================

CREATE TABLE ziralni.bkp_prenosnica_vp_mp_2020 AS
SELECT * FROM ziralni.prenosnica_vp_mp;

SET @stari_safe = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

DELETE FROM ziralni.prenosnica_vp_mp
WHERE datum_prenosnice < '2027-01-01';

COMMIT;

SET SQL_SAFE_UPDATES = @stari_safe;

ALTER TABLE ziralni.prenosnica_vp_mp
  ADD UNIQUE KEY uq_prenosnica_racun_proizvod (sifra_tabele_racuna, sifra_proizvoda);

-- Kontrola: u_kopiji = 9491, u_tabeli = 0
SELECT
  (SELECT COUNT(*) FROM ziralni.bkp_prenosnica_vp_mp_2020) AS u_kopiji,
  (SELECT COUNT(*) FROM ziralni.prenosnica_vp_mp) AS u_tabeli;
