-- =====================================================================
-- MAGACINI 2027: početno stanje magacina 2 (veleprodaja + sirovine)
--
-- Izvor: ziralni.proizvodi (bez usluga, vrsta = 3).
-- Magacini 1 i 3 kreću od 0.
-- Procedura se zaustavlja ako je već pokrenuta, ako M1 ima robe ili ako
-- u novoj godini već ima računa, kalkulacija, naloga ili prenosa.
-- Pokrenuti dok niko ne radi u programu.
-- =====================================================================

DROP PROCEDURE IF EXISTS erp.magacin_pocetno_stanje_unos;

DELIMITER $$

CREATE PROCEDURE erp.magacin_pocetno_stanje_unos(IN p_godina SMALLINT UNSIGNED)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_godina IS NULL OR p_godina < 2027 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Neispravna godina.';
  END IF;

  START TRANSACTION;

  IF EXISTS (SELECT 1 FROM erp.magacin_promet)
     OR EXISTS (SELECT 1 FROM erp.magacin_zalihe) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Tabele magacina nisu prazne: početno stanje je već uneseno.';
  END IF;

  IF EXISTS (SELECT 1 FROM ziralni.radni_nalog_prenos
             WHERE IFNULL(kolicina_proizvoda, 0) <> 0) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'U magacinu 1 ima robe: prvo je prebaciti u magacin 2.';
  END IF;

  IF EXISTS (SELECT 1 FROM ziralni.racun_gl WHERE vrsta_racuna_novi IN (1, 2, 3, 4))
     OR EXISTS (SELECT 1 FROM ziralni.kalkulacija_gl)
     OR EXISTS (SELECT 1 FROM ziralni.radni_nalog_gl)
     OR EXISTS (SELECT 1 FROM ziralni.radni_nalog_transfer_magacin_1_2) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'U novoj godini već postoje dokumenti: početno stanje nije uneseno.';
  END IF;

  -- Stanje: svi artikli osim usluga
  INSERT INTO erp.magacin_zalihe (magacin_id, sifra_proizvoda, kolicina, nabavna_cijena)
  SELECT 2, p.sifra_proizvoda, IFNULL(p.kolicina_proizvoda, 0), IFNULL(p.cijena_bez, 0)
  FROM ziralni.proizvodi p
  JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
  WHERE a.vrsta <> 3;

  -- Promet: samo artikli sa količinom (minus ide kao izlaz)
  INSERT INTO erp.magacin_promet
    (godina, datum, magacin_id, sifra_proizvoda, vrsta_dokumenta, dokument_id,
     broj_dokumenta, ulaz, izlaz, nabavna_cijena, prodajna_cijena)
  SELECT p_godina, CONCAT(p_godina, '-01-01 08:00:00'), 2, p.sifra_proizvoda, 'POCETNO', 0,
         CONCAT('Početno stanje ', p_godina),
         GREATEST(p.kolicina_proizvoda, 0), GREATEST(-p.kolicina_proizvoda, 0),
         IFNULL(p.cijena_bez, 0), IFNULL(p.VPC, 0)
  FROM ziralni.proizvodi p
  JOIN erp.artikli a ON a.sifra_proizvoda = p.sifra_proizvoda
  WHERE a.vrsta <> 3
    AND IFNULL(p.kolicina_proizvoda, 0) <> 0;

  COMMIT;
END$$

DELIMITER ;

CALL erp.magacin_pocetno_stanje_unos(2027);

-- Kontrola: razlika_stanje i razlika_promet treba da budu 0
SELECT
  COUNT(*) AS artikala_u_m2,
  SUM(z.kolicina <> IFNULL(p.kolicina_proizvoda, 0)) AS razlika_stanje,
  SUM(z.kolicina <> IFNULL(pr.saldo, 0)) AS razlika_promet,
  ROUND(SUM(z.kolicina * z.nabavna_cijena), 2) AS nabavna_vrijednost
FROM erp.magacin_zalihe z
JOIN ziralni.proizvodi p ON p.sifra_proizvoda = z.sifra_proizvoda
LEFT JOIN (
  SELECT sifra_proizvoda, SUM(ulaz - izlaz) AS saldo
  FROM erp.magacin_promet
  WHERE magacin_id = 2
  GROUP BY sifra_proizvoda
) pr ON pr.sifra_proizvoda = z.sifra_proizvoda
WHERE z.magacin_id = 2;
