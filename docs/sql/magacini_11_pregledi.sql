-- =====================================================================
-- MAGACINI 2027 — KORAK 11: pregledi (samo čitaju, ništa ne mijenjaju)
--   erp.magacin_lager_pregled(magacin)        — ekran Lager liste
--   erp.magacin_prenosi_2_3_pregled(od, do)   — ekran Prenosi M2 - M3
-- =====================================================================

DROP PROCEDURE IF EXISTS erp.magacin_lager_pregled;
DROP PROCEDURE IF EXISTS erp.magacin_prenosi_2_3_pregled;

DELIMITER $$

-- Trenutno stanje magacina: svi proizvodi i roba (i kad su na nuli), a
-- ostali artikli samo ako imaju količinu.
CREATE DEFINER=`root`@`%` PROCEDURE erp.magacin_lager_pregled(IN p_magacin TINYINT UNSIGNED)
    READS SQL DATA
BEGIN
    SELECT
        a.sifra_proizvoda,
        a.naziv_proizvoda,
        a.jm,
        IFNULL(z.kolicina, 0)        AS kolicina_proizvoda,
        IFNULL(z.nabavna_cijena, 0)  AS nabavna_cijena,
        a.vpc,
        ROUND(a.vpc * 1.17, 2)       AS mpc,
        g.naziv_grupe,
        a.vrsta                      AS vrsta_proizvoda
    FROM erp.artikli a
    LEFT JOIN erp.magacin_zalihe z
           ON z.sifra_proizvoda = a.sifra_proizvoda
          AND z.magacin_id = p_magacin
    LEFT JOIN erp.artikli_grupe_artikla g ON g.sifra_grupe = a.grupa_proizvoda
    WHERE a.vrsta IN (1, 2)
       OR z.kolicina <> 0
    ORDER BY a.naziv_proizvoda;
END$$

-- Prenos se u erp.magacin_promet vodi sa dva reda; ovdje se čita samo red
-- magacina 2: izlaz = prenos u M3 (MP račun), ulaz = povrat iz M3 (storno).
-- Količina povrata je negativna, da zbirovi budu stvarno preneseno.
CREATE DEFINER=`root`@`%` PROCEDURE erp.magacin_prenosi_2_3_pregled(IN p_od DATE, IN p_do DATE)
    READS SQL DATA
BEGIN
    SELECT
        p.promet_id,
        p.datum,
        IF(p.ulaz > 0, 1, 0)  AS povrat,
        p.broj_dokumenta,
        p.sifra_proizvoda,
        a.naziv_proizvoda,
        a.jm,
        p.izlaz - p.ulaz      AS kolicina,
        p.nabavna_cijena,
        p.prodajna_cijena     AS vpc,
        ROUND((p.izlaz - p.ulaz) * p.nabavna_cijena, 2)  AS nabavna_vrijednost,
        ROUND((p.izlaz - p.ulaz) * p.prodajna_cijena, 2) AS vp_vrijednost
    FROM erp.magacin_promet p
    LEFT JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
    WHERE p.magacin_id = 2
      AND p.magacin_veza_id = 3
      AND p.vrsta_dokumenta = 'PRENOS'
      AND p.datum >= p_od
      AND p.datum < p_do + INTERVAL 1 DAY
    ORDER BY p.datum DESC, p.promet_id DESC;
END$$

DELIMITER ;

-- Kontrola: treba da vrati 2 reda.
SELECT ROUTINE_NAME
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = 'erp'
  AND ROUTINE_NAME IN ('magacin_lager_pregled', 'magacin_prenosi_2_3_pregled');
