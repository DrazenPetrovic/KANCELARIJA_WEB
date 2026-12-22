-- erp.ruc_kretanje_proizvoda(p_sifra_proizvoda, p_od, p_do)
-- Koliko je jednog proizvoda uzeo svaki kupac, za izabrani period i isti
-- period 1 i 2 godine ranije, za oba magacina:
--   magacin 1 = ziralni.q_ruc_po_racunima           (datum_racuna, kupac iz računa)
--   magacin 2 = ziralni.q_ruc_po_racunima_magacin_1 (datum_prebacivanja,
--               kupac je uvijek 1001 Karpas transfer)
--
-- period: 0 = izabrani, 1 = godinu ranije, 2 = dvije godine ranije.
--
-- Baza se bira po godini datuma: ziralni_GGGG ako postoji, inače ziralni
-- (tekuća godina). Period koji prelazi preko Nove godine dijeli se po
-- godinama. Baze/view-ovi koji ne postoje se preskaču.
-- Isti princip kao erp.ruc_po_proizvodima_pregled.

DROP PROCEDURE IF EXISTS erp.ruc_kretanje_proizvoda;

DELIMITER $$

CREATE PROCEDURE erp.ruc_kretanje_proizvoda(
    IN p_sifra_proizvoda INT,
    IN p_od              DATE,
    IN p_do              DATE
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

            -- Magacin 1 — kupci iz računa
            SELECT COUNT(*) INTO v_ima
              FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = v_baza AND TABLE_NAME = 'q_ruc_po_racunima';
            IF v_ima > 0 THEN
                SET v_sql = CONCAT(v_sql, IF(v_sql = '', '', ' UNION ALL '),
                    'SELECT 1 AS magacin, ', v_period, ' AS period, ',
                    'v.sifra_partnera, MAX(v.naziv_partnera) AS naziv_partnera, v.jm, ',
                    'SUM(v.kolicina) AS kolicina, ',
                    'SUM(v.Nabavna_vrednost) AS nabavna_vrednost, ',
                    'SUM(v.Prodajna_vrednost) AS prodajna_vrednost, ',
                    'SUM(v.RUC) AS ruc ',
                    'FROM `', v_baza, '`.q_ruc_po_racunima v ',
                    'WHERE v.sifra_proizvoda = ', p_sifra_proizvoda, ' ',
                    'AND v.datum_racuna BETWEEN ''', v_seg_od, ''' AND ''', v_seg_do, ''' ',
                    'GROUP BY v.sifra_partnera, v.jm');
            END IF;

            -- Magacin 2 — prebacivanje, kupac uvijek 1001
            SELECT COUNT(*) INTO v_ima
              FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = v_baza AND TABLE_NAME = 'q_ruc_po_racunima_magacin_1';
            IF v_ima > 0 THEN
                SET v_sql = CONCAT(v_sql, IF(v_sql = '', '', ' UNION ALL '),
                    'SELECT 2 AS magacin, ', v_period, ' AS period, ',
                    '1001 AS sifra_partnera, ''Karpas transfer'' AS naziv_partnera, v.jm, ',
                    'SUM(v.kolicina_proizvoda) AS kolicina, ',
                    'SUM(v.nabavna_vrednost) AS nabavna_vrednost, ',
                    'SUM(v.Prodajna_vrednost) AS prodajna_vrednost, ',
                    'SUM(v.RUC) AS ruc ',
                    'FROM `', v_baza, '`.q_ruc_po_racunima_magacin_1 v ',
                    'WHERE v.sifra_proizvoda = ', p_sifra_proizvoda, ' ',
                    'AND v.datum_prebacivanja BETWEEN ''', v_seg_od, ''' AND ''', v_seg_do, ''' ',
                    'GROUP BY v.jm');
            END IF;

            SET v_god = v_god + 1;
        END WHILE;

        SET v_period = v_period + 1;
    END WHILE;

    IF v_sql = '' THEN
        SELECT NULL AS magacin, NULL AS period, NULL AS sifra_partnera,
               NULL AS naziv_partnera, NULL AS jm, NULL AS kolicina,
               NULL AS nabavna_vrednost, NULL AS prodajna_vrednost, NULL AS ruc
        LIMIT 0;
    ELSE
        SET @ruc_kp_sql = CONCAT('SELECT * FROM (', v_sql,
                                 ') x ORDER BY period, kolicina DESC');
        PREPARE ruc_kp_stmt FROM @ruc_kp_sql;
        EXECUTE ruc_kp_stmt;
        DEALLOCATE PREPARE ruc_kp_stmt;
    END IF;
END$$

DELIMITER ;
