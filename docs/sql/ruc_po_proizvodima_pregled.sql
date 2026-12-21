-- erp.ruc_po_proizvodima_pregled(p_od, p_do)
-- Zamjena za stare ruc_po_proizvodima, ruc_po_proizvodima_jm,
-- ruc_po_proizvodima_magacin_2 i ruc_po_proizvodima_jm_magacin_2.
--
-- Vraća RUC po proizvodima za izabrani period i isti period
-- 1 i 2 godine ranije, za oba magacina:
--   magacin 1 = ziralni.q_ruc_po_racunima           (datum_racuna)
--   magacin 2 = ziralni.q_ruc_po_racunima_magacin_1 (datum_prebacivanja)
--
-- period: 0 = izabrani, 1 = godinu ranije, 2 = dvije godine ranije.
--
-- Baza se bira po godini datuma: ziralni_GGGG ako postoji, inače ziralni
-- (tekuća godina). Period koji prelazi preko Nove godine dijeli se po
-- godinama. Baze/view-ovi koji ne postoje se preskaču.
--
-- Filter po magacinu i grupi, pretraga, sortiranje, procenti i zbir po JM
-- rade se na frontendu (nema više posebne _jm procedure).

DROP PROCEDURE IF EXISTS erp.ruc_po_proizvodima_pregled;

DELIMITER $$

CREATE PROCEDURE erp.ruc_po_proizvodima_pregled(
    IN p_od DATE,
    IN p_do DATE
)
BEGIN
    DECLARE v_period  INT DEFAULT 0;
    DECLARE v_od      DATE;
    DECLARE v_do      DATE;
    DECLARE v_god     INT;
    DECLARE v_seg_od  DATE;
    DECLARE v_seg_do  DATE;
    DECLARE v_baza    VARCHAR(64);
    DECLARE v_ima     INT;
    DECLARE v_naziv_g VARCHAR(40);
    DECLARE v_sql     LONGTEXT DEFAULT '';

    WHILE v_period <= 2 DO
        SET v_od  = DATE_SUB(p_od, INTERVAL v_period YEAR);
        SET v_do  = DATE_SUB(p_do, INTERVAL v_period YEAR);
        SET v_god = YEAR(v_od);

        WHILE v_god <= YEAR(v_do) DO
            SET v_seg_od = GREATEST(v_od, MAKEDATE(v_god, 1));
            SET v_seg_do = LEAST(v_do, MAKEDATE(v_god + 1, 1) - INTERVAL 1 DAY);

            SET v_baza = CONCAT('ziralni_', v_god);
            SELECT COUNT(*) INTO v_ima
              FROM information_schema.SCHEMATA
             WHERE SCHEMA_NAME = v_baza;
            IF v_ima = 0 THEN
                SET v_baza = 'ziralni';
            END IF;

            -- Magacin 1
            SELECT COUNT(*) INTO v_ima
              FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = v_baza AND TABLE_NAME = 'q_ruc_po_racunima';
            IF v_ima > 0 THEN
                SELECT IF(COUNT(*) > 0, 'MAX(v.Naziv_grupe)', 'NULL') INTO v_naziv_g
                  FROM information_schema.COLUMNS
                 WHERE TABLE_SCHEMA = v_baza AND TABLE_NAME = 'q_ruc_po_racunima'
                   AND COLUMN_NAME = 'Naziv_grupe';

                SET v_sql = CONCAT(v_sql, IF(v_sql = '', '', ' UNION ALL '),
                    'SELECT 1 AS magacin, ', v_period, ' AS period, ',
                    'v.sifra_proizvoda, MAX(v.naziv_proizvoda) AS naziv_proizvoda, v.jm, ',
                    'v.sifra_grupe, ', v_naziv_g, ' AS naziv_grupe, ',
                    'SUM(v.kolicina) AS kolicina, ',
                    'SUM(v.Nabavna_vrednost) AS nabavna_vrednost, ',
                    'SUM(v.Prodajna_vrednost) AS prodajna_vrednost, ',
                    'SUM(v.RUC) AS ruc ',
                    'FROM `', v_baza, '`.q_ruc_po_racunima v ',
                    'WHERE v.datum_racuna BETWEEN ''', v_seg_od, ''' AND ''', v_seg_do, ''' ',
                    'GROUP BY v.sifra_proizvoda, v.jm, v.sifra_grupe');
            END IF;

            -- Magacin 2
            SELECT COUNT(*) INTO v_ima
              FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = v_baza AND TABLE_NAME = 'q_ruc_po_racunima_magacin_1';
            IF v_ima > 0 THEN
                SELECT IF(COUNT(*) > 0, 'MAX(v.Naziv_grupe)', 'NULL') INTO v_naziv_g
                  FROM information_schema.COLUMNS
                 WHERE TABLE_SCHEMA = v_baza AND TABLE_NAME = 'q_ruc_po_racunima_magacin_1'
                   AND COLUMN_NAME = 'Naziv_grupe';

                SET v_sql = CONCAT(v_sql, IF(v_sql = '', '', ' UNION ALL '),
                    'SELECT 2 AS magacin, ', v_period, ' AS period, ',
                    'v.sifra_proizvoda, MAX(v.naziv_proizvoda) AS naziv_proizvoda, v.jm, ',
                    'v.grupa_proizvoda AS sifra_grupe, ', v_naziv_g, ' AS naziv_grupe, ',
                    'SUM(v.kolicina_proizvoda) AS kolicina, ',
                    'SUM(v.nabavna_vrednost) AS nabavna_vrednost, ',
                    'SUM(v.Prodajna_vrednost) AS prodajna_vrednost, ',
                    'SUM(v.RUC) AS ruc ',
                    'FROM `', v_baza, '`.q_ruc_po_racunima_magacin_1 v ',
                    'WHERE v.datum_prebacivanja BETWEEN ''', v_seg_od, ''' AND ''', v_seg_do, ''' ',
                    'GROUP BY v.sifra_proizvoda, v.jm, v.grupa_proizvoda');
            END IF;

            SET v_god = v_god + 1;
        END WHILE;

        SET v_period = v_period + 1;
    END WHILE;

    IF v_sql = '' THEN
        SELECT NULL AS magacin, NULL AS period, NULL AS sifra_proizvoda,
               NULL AS naziv_proizvoda, NULL AS jm, NULL AS sifra_grupe,
               NULL AS naziv_grupe, NULL AS kolicina, NULL AS nabavna_vrednost,
               NULL AS prodajna_vrednost, NULL AS ruc
        LIMIT 0;
    ELSE
        SET @ruc_pp_sql = CONCAT('SELECT * FROM (', v_sql,
                                 ') x ORDER BY sifra_proizvoda, period, magacin');
        PREPARE ruc_pp_stmt FROM @ruc_pp_sql;
        EXECUTE ruc_pp_stmt;
        DEALLOCATE PREPARE ruc_pp_stmt;
    END IF;
END$$

DELIMITER ;
