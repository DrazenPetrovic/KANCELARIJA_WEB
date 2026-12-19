-- erp.ruc_po_racunima_pregled(p_od, p_do, p_po_vrsti)
-- Zamjena za stare ruc_po_racunima + ruc_po_racunima_dodatno (jedan poziv).
--
-- p_po_vrsti: 0 = jedan red po računu (PDV iz zaglavlja računa)
--             1 = red po računu i vrsti artikla (PDV sabran iz stavki)
--
-- Vraća DVA result seta:
--   1) redovi RUC-a po računima
--   2) jedan red sa brojem računa po vrstama (bivša "_dodatno")
--
-- Procenti su u % (×100, 2 decimale); kad je osnova 0 vraća se NULL.

DROP PROCEDURE IF EXISTS erp.ruc_po_racunima_pregled;

DELIMITER $$

CREATE PROCEDURE erp.ruc_po_racunima_pregled(
    IN p_od       DATE,
    IN p_do       DATE,
    IN p_po_vrsti TINYINT
)
BEGIN

    -- 1) RUC po računima
    SELECT
        r.sifra_tabele,
        r.broj_racuna,
        r.vrsta_racuna,
        r.vrsta_racuna_pod,
        r.datum_racuna,
        r.sifra_partnera,
        r.naziv_partnera,
        r.napomena,
        r.vrsta_artikla,
        r.nabavna_vrednost,
        r.prodajna_vrednost,
        r.pdv,
        r.ruc_1,
        ROUND(r.ruc_1 / NULLIF(r.nabavna_vrednost, 0) * 100, 2)            AS ruc_1_proc,
        r.vrednost_proizvoda,
        r.ruc_2,
        ROUND(r.ruc_2 / NULLIF(r.vrednost_proizvoda, 0) * 100, 2)          AS ruc_2_proc,
        r.ruc_1 + r.ruc_2                                                  AS ruc,
        ROUND((r.ruc_1 + r.ruc_2) / NULLIF(r.nabavna_vrednost, 0) * 100, 2) AS ruc_proc
    FROM (
        SELECT
            gl.sifra_tabele,
            gl.broj_racuna,
            gl.vrsta_racuna_novi                         AS vrsta_racuna,
            gl.vrsta_racuna_pod,
            gl.datum_racuna,
            gl.sifra_partnera,
            gl.naziv_partnera,
            gl.napomena,
            IF(p_po_vrsti = 0, NULL, po.vrsta)           AS vrsta_artikla,
            SUM(po.nabavna_vrednost_za_ruc)              AS nabavna_vrednost,
            SUM(po.vpc_vrednost)                         AS prodajna_vrednost,
            IF(p_po_vrsti = 0, gl.pdv, SUM(po.pdv_po_artiklu)) AS pdv,
            SUM(po.ruc)                                  AS ruc_1,
            SUM(po.nabavna_vrednost_proizvoda)           AS vrednost_proizvoda,
            SUM(po.ruc_2)                                AS ruc_2
        FROM ziralni.q_racun_gl gl
        JOIN ziralni.q_racun_po po ON po.sifra_tabele = gl.sifra_tabele
        WHERE gl.datum_racuna BETWEEN p_od AND p_do
        GROUP BY
            gl.sifra_tabele, gl.broj_racuna, gl.vrsta_racuna_novi,
            gl.vrsta_racuna_pod, gl.datum_racuna, gl.sifra_partnera,
            gl.naziv_partnera, gl.napomena, gl.pdv,
            IF(p_po_vrsti = 0, NULL, po.vrsta)
    ) r
    ORDER BY r.sifra_tabele DESC, r.vrsta_artikla;

    -- 2) Broj računa po vrstama (300 = razni kupac)
    SELECT
        COUNT(*)                                                  AS ukupan_broj_racuna,
        IFNULL(SUM(vrsta_racuna_novi = 2), 0)                     AS broj_ziralnih,
        IFNULL(SUM(vrsta_racuna_novi = 4), 0)                     AS broj_ziralnih_ko,
        IFNULL(SUM(vrsta_racuna_novi = 1), 0)                     AS broj_gotovinskih,
        IFNULL(SUM(vrsta_racuna_novi = 3), 0)                     AS broj_gotovinskih_ko,
        IFNULL(SUM(vrsta_racuna_novi = 1 AND sifra_partnera = 300), 0) AS broj_razni_kupac,
        IFNULL(SUM(vrsta_racuna_novi = 3 AND sifra_partnera = 300), 0) AS broj_razni_kupac_ko
    FROM ziralni.q_racun_gl
    WHERE datum_racuna BETWEEN p_od AND p_do;

END$$

DELIMITER ;
