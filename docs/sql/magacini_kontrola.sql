-- =====================================================================
-- MAGACINI: kontrola, samo čita. Pokretati kad god zatreba.
-- =====================================================================

-- Upit 1: sve tri kolone razlika treba da budu 0
SELECT
  SUM(z.magacin_id = 2 AND z.kolicina <> IFNULL(p.kolicina_proizvoda, 0)) AS razlika_ziralni,
  SUM(z.magacin_id = 2 AND z.kolicina <> IFNULL(a.kolicina_proizvoda, 0)) AS razlika_erp,
  SUM(z.kolicina <> IFNULL(pr.saldo, 0))                                  AS razlika_promet,
  SUM(z.magacin_id = 3 AND z.kolicina <> 0)                               AS artikala_u_m3
FROM erp.magacin_zalihe z
LEFT JOIN ziralni.proizvodi p ON p.sifra_proizvoda = z.sifra_proizvoda
LEFT JOIN erp.artikli a ON a.sifra_proizvoda = z.sifra_proizvoda
LEFT JOIN (
  SELECT magacin_id, sifra_proizvoda, SUM(ulaz - izlaz) AS saldo
  FROM erp.magacin_promet
  GROUP BY magacin_id, sifra_proizvoda
) pr ON pr.magacin_id = z.magacin_id AND pr.sifra_proizvoda = z.sifra_proizvoda;

-- Upit 2: zadnjih 30 promjena
SELECT promet_id, datum, magacin_id, magacin_veza_id, sifra_proizvoda,
       vrsta_dokumenta, broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena
FROM erp.magacin_promet
WHERE vrsta_dokumenta <> 'POCETNO'
ORDER BY promet_id DESC
LIMIT 30;
