-- erp.mjesecni_prihodi_pregled — mjesečni prihodi po kategoriji, načinu
-- plaćanja i storno flagu.
--
-- Kategorija USLUGA: računi usluga se kreiraju sa vrsta_racuna_novi 1/2 (storno
-- 3/4) i podgrupom (vrsta_racuna_pod) 20–30, pa se prepoznaju po podgrupi.
-- Stare vrste 5/6 (račun usluga / storno usluga) ostaju podržane.
-- Način plaćanja i storno idu po vrsta_racuna_novi:
--   1 MP, 3 KO MP          -> GOTOVINSKI
--   2 VP, 4 KO VP, 5, 6    -> ZIRALNO
--   3, 4, 6                -> storno = 1

DROP PROCEDURE IF EXISTS erp.mjesecni_prihodi_pregled;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.mjesecni_prihodi_pregled(
  IN p_datum_od DATE,
  IN p_datum_do DATE
)
BEGIN
    WITH agregirano_promet AS (
        SELECT
            CASE
                WHEN gl.vrsta_racuna_novi IN (5, 6)
                  OR gl.vrsta_racuna_pod BETWEEN 20 AND 30 THEN 'USLUGA'
                WHEN po.vrsta = 1 THEN 'PROIZVOD'
                ELSE 'ROBA'
            END AS kategorija,

            CASE
                WHEN gl.vrsta_racuna_novi IN (1, 3) THEN 'GOTOVINSKI'
                ELSE 'ZIRALNO'
            END AS nacin_placanja,

            CASE
                WHEN gl.vrsta_racuna_novi IN (3, 4, 6) THEN 1
                ELSE 0
            END AS storno,

            SUM(po.Prodajna_vrednost) AS ukupno,

            SUM(COALESCE(po.pdv_po_artiklu, 0)) AS pdv,

            SUM(
                COALESCE(po.rabat_km, 0) +
                COALESCE(po.rabat_km_2, 0) +
                COALESCE(po.rabat_km_3, 0)
            ) AS rabat,

            SUM(po.VPC_vrednost_bez_rabata) AS veleprodajna_vrednost

        FROM ziralni.q_racun_gl gl
        INNER JOIN ziralni.q_racun_po po
            ON po.sifra_tabele = gl.sifra_tabele
        WHERE gl.datum_racuna BETWEEN p_datum_od AND p_datum_do
        GROUP BY
            kategorija,
            nacin_placanja,
            storno
    )
    SELECT
        kategorija,
        nacin_placanja,
        storno,
        ukupno,
        pdv,
        rabat,
        veleprodajna_vrednost
    FROM agregirano_promet
    ORDER BY
        storno,
        kategorija,
        nacin_placanja;
END$$

DELIMITER ;
