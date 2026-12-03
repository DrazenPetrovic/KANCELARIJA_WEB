-- erp.poslovanje_mjesecni_pregled()
-- Tekuća + dvije prethodne godine (ziralni, ziralni_<g-1>, ziralni_<g-2>),
-- ukupno po godini, mjesecu i podgrupi računa (vrsta_racuna_pod).
-- Frontend (PoslovanjeMjesecno.tsx) sabira samo čekirane podgrupe.

DROP PROCEDURE IF EXISTS erp.poslovanje_mjesecni_pregled;

DELIMITER $$

CREATE PROCEDURE erp.poslovanje_mjesecni_pregled()
BEGIN
    DECLARE v_godina INT;
    DECLARE v_i INT DEFAULT 0;
    DECLARE v_baza VARCHAR(64);
    DECLARE v_sql LONGTEXT DEFAULT '';
    DECLARE v_postoji INT DEFAULT 0;

    SET v_godina = YEAR(CURDATE());

    WHILE v_i < 3 DO

        IF v_i = 0 THEN
            SET v_baza = 'ziralni';
        ELSE
            SET v_baza = CONCAT('ziralni_', v_godina - v_i);
        END IF;

        SELECT COUNT(*)
        INTO v_postoji
        FROM information_schema.VIEWS
        WHERE TABLE_SCHEMA = v_baza
          AND TABLE_NAME = 'q_racun_gl';

        IF v_postoji > 0 THEN

            IF v_sql <> '' THEN
                SET v_sql = CONCAT(v_sql, ' UNION ALL ');
            END IF;

            SET v_sql = CONCAT(
                v_sql,
                'SELECT ',
                v_godina - v_i, ' AS godina, ',
                'MONTH(datum_racuna) AS mjesec, ',
                'IFNULL(vrsta_racuna_pod, 0) AS vrsta_racuna_pod, ',
                'SUM(ukupno) AS ukupno ',
                'FROM `', v_baza, '`.q_racun_gl ',
                'WHERE datum_racuna >= ''',
                    v_godina - v_i, '-01-01'' ',
                'AND datum_racuna < ''',
                    v_godina - v_i + 1, '-01-01'' ',
                'GROUP BY MONTH(datum_racuna), IFNULL(vrsta_racuna_pod, 0)'
            );

        END IF;

        SET v_i = v_i + 1;

    END WHILE;

    IF v_sql = '' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nisu pronadjeni podaci za posljednje tri godine';
    END IF;

    SET @sql_poslovanje = CONCAT(
        'SELECT godina, mjesec, vrsta_racuna_pod, SUM(ukupno) AS ukupno ',
        'FROM (', v_sql, ') AS poslovanje ',
        'GROUP BY godina, mjesec, vrsta_racuna_pod ',
        'ORDER BY mjesec ASC, godina DESC, vrsta_racuna_pod ASC'
    );

    PREPARE stmt FROM @sql_poslovanje;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;

END$$

DELIMITER ;
