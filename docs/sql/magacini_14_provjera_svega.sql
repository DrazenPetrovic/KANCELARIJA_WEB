-- =====================================================================
-- MAGACINI 2027 — KORAK 14: provjera svega odjednom
-- Samo čita, ništa ne mijenja. U koloni ocjena svuda treba da piše OK
-- (zadnji red je samo informacija).
-- =====================================================================

SELECT x.rb, x.provjera, x.treba, x.ima,
       IF(x.treba IS NULL, 'INFO', IF(x.ima = x.treba, 'OK', 'GRESKA')) AS ocjena
FROM (
  -- A) da li su u bazi NOVE verzije procedura
  SELECT 1 AS rb, '06 racuni_unos cita erp' AS provjera, 1 AS treba,
    (SELECT COUNT(*) FROM information_schema.ROUTINES
      WHERE ROUTINE_SCHEMA = 'erp' AND ROUTINE_NAME = 'racuni_unos'
        AND ROUTINE_DEFINITION LIKE '%IFNULL(a.kolicina_proizvoda, 0) + IF(v_mp = 1%') AS ima
  UNION ALL
  SELECT 2, '07 racuni_unos_storno cita erp', 1,
    (SELECT COUNT(*) FROM information_schema.ROUTINES
      WHERE ROUTINE_SCHEMA = 'erp' AND ROUTINE_NAME = 'racuni_unos_storno'
        AND ROUTINE_DEFINITION LIKE '%SET t.vpc_artikla = IFNULL(a.vpc, 0)%')
  UNION ALL
  SELECT 3, '09 knjizenje i prenos M1-M2 citaju erp', 2,
    (SELECT COUNT(*) FROM information_schema.ROUTINES
      WHERE ROUTINE_SCHEMA = 'erp'
        AND ((ROUTINE_NAME = 'magacin_promet_knjizenje'
              AND ROUTINE_DEFINITION LIKE '%MAX(cijena_bez) FROM erp.artikli%')
          OR (ROUTINE_NAME = 'radni_nalog_magacin_1_magacin_2_prenos'
              AND ROUTINE_DEFINITION LIKE '%FROM erp.artikli%')))
  UNION ALL
  SELECT 4, '09 kalkulacije i proizvodnja pisu promet', 5,
    (SELECT COUNT(*) FROM information_schema.ROUTINES
      WHERE ROUTINE_SCHEMA = 'erp'
        AND ROUTINE_NAME IN ('kalkulacija_unos_podataka', 'kalkulacija_unos_storno',
                             'kalkulacija_unos_storno_stavke', 'proizvodi_unos_podataka_magacin_1',
                             'radni_nalog_magacin_1_magacin_2_prenos')
        AND ROUTINE_DEFINITION LIKE '%CALL erp.magacin_promet_knjizenje%')
  UNION ALL
  SELECT 5, '11 pregledi M3 i prenosa', 2,
    (SELECT COUNT(*) FROM information_schema.ROUTINES
      WHERE ROUTINE_SCHEMA = 'erp'
        AND ((ROUTINE_NAME = 'magacin_lager_pregled'
              AND ROUTINE_DEFINITION LIKE '%a.vrsta IN (1, 2)%')
          OR ROUTINE_NAME = 'magacin_prenosi_2_3_pregled'))
  UNION ALL
  SELECT 6, '13 pregledi i nivelacija koriste erp', 5,
    (SELECT COUNT(*) FROM information_schema.ROUTINES
      WHERE ROUTINE_SCHEMA = 'erp'
        AND ((ROUTINE_NAME IN ('artikli_pregled_sve', 'artikli_bez_sirovine_pregled')
              AND ROUTINE_DEFINITION LIKE '%erp.artikli a%')
          OR (ROUTINE_NAME = 'artikli_dogovorene_cijene_pregled_potpun'
              AND ROUTINE_DEFINITION LIKE '%JOIN erp.artikli pr%')
          OR (ROUTINE_NAME = 'nivelacije_aktivne_pregled'
              AND ROUTINE_DEFINITION LIKE '%JOIN erp.artikli p%')
          OR (ROUTINE_NAME = 'sp_nivelacija_unos'
              AND ROUTINE_DEFINITION LIKE '%UPDATE erp.artikli a%')))
  UNION ALL
  SELECT 7, 'probne procedure obrisane', 0,
    (SELECT COUNT(*) FROM information_schema.ROUTINES
      WHERE ROUTINE_SCHEMA = 'erp'
        AND ROUTINE_NAME IN ('magacin_proba', 'racuni_unos_proba', 'racuni_unos_storno_proba',
                             'proba_kalkulacija_unos_podataka', 'proba_kalkulacija_unos_storno',
                             'proba_kalkulacija_unos_storno_stavke',
                             'proba_radni_nalog_magacin_1_magacin_2_prenos',
                             'proba_proizvodi_unos_podataka_magacin_1'))

  -- B) da li se podaci slažu
  UNION ALL
  SELECT 8, 'erp i ziralni: artikli sa razlikom (kolicina, cijene, vrsta)', 0,
    (SELECT COUNT(*) FROM erp.artikli a
      JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
      WHERE IFNULL(a.kolicina_proizvoda, 0) <> IFNULL(p.kolicina_proizvoda, 0)
         OR IFNULL(a.cijena_bez, 0) <> IFNULL(p.cijena_bez, 0)
         OR IFNULL(a.vpc, 0) <> IFNULL(p.VPC, 0)
         OR IFNULL(a.vrsta, 0) <> IFNULL(p.vrsta, 0))
  UNION ALL
  SELECT 9, 'artikli koji postoje samo u jednoj bazi', 0,
    (SELECT COUNT(*) FROM ziralni.proizvodi p
      LEFT JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
      WHERE a.sifra_proizvoda IS NULL)
    + (SELECT COUNT(*) FROM erp.artikli a
      LEFT JOIN ziralni.proizvodi p ON p.sifra_proizvoda = a.sifra_proizvoda
      WHERE p.sifra_proizvoda IS NULL)
  UNION ALL
  SELECT 10, 'M2: zalihe se razlikuju od erp.artikli (bez usluga)', 0,
    (SELECT COUNT(*) FROM erp.artikli a
      LEFT JOIN erp.magacin_zalihe z ON z.sifra_proizvoda = a.sifra_proizvoda AND z.magacin_id = 2
      WHERE IFNULL(a.vrsta, 0) <> 3
        AND IFNULL(a.kolicina_proizvoda, 0) <> IFNULL(z.kolicina, 0))
  UNION ALL
  SELECT 11, 'zalihe se razlikuju od zbira prometa', 0,
    (SELECT COUNT(*) FROM erp.magacin_zalihe z
      LEFT JOIN (SELECT magacin_id, sifra_proizvoda, SUM(ulaz - izlaz) AS saldo
                 FROM erp.magacin_promet
                 GROUP BY magacin_id, sifra_proizvoda) s
             ON s.magacin_id = z.magacin_id AND s.sifra_proizvoda = z.sifra_proizvoda
      WHERE z.kolicina <> IFNULL(s.saldo, 0))
  UNION ALL
  SELECT 12, 'artikala sa kolicinom u M3', 0,
    (SELECT COUNT(*) FROM erp.magacin_zalihe WHERE magacin_id = 3 AND kolicina <> 0)
  UNION ALL
  SELECT 13, 'promjena poslije pocetnog stanja (0 ako nije bilo unosa)', NULL,
    (SELECT COUNT(*) FROM erp.magacin_promet WHERE vrsta_dokumenta <> 'POCETNO')
) x
ORDER BY x.rb;
