-- =====================================================================
-- MAGACINI 2027 — KORAK 13: stanje i cijene artikala čitaju se iz erp.artikli
--
-- ziralni.proizvodi se i dalje puni, ali kao pomoćna tabela.
-- PRIJE OVOGA pokrenuti magacini_12_erp_kontrola.sql: sve razlike moraju
-- biti 0. Ova skripta mijenja samo procedure, podatke ne dira.
-- =====================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS erp.artikli_pregled_sve$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.artikli_pregled_sve()
BEGIN
 CREATE TEMPORARY TABLE IF NOT EXISTS temp_proizvodi (
        sifra_proizvoda   VARCHAR(50),
        naziv_proizvoda   VARCHAR(255),
        jm                VARCHAR(20),
        vpc               DECIMAL(15,2),
        mpc               DECIMAL(15,2),
        kolicina_proizvoda DECIMAL(15,4),
        grupa_proizvoda   VARCHAR(50),
        naziv_grupe       VARCHAR(255),
        vrsta_proizvoda   INT(1),
        nabavna_cijena	DECIMAL(15,4),
        barkod VARCHAR(30),
        sirovina INT(1),
        koristiti_za_ponudu INT(1)
    );

    INSERT INTO temp_proizvodi (
        sifra_proizvoda,
        naziv_proizvoda,
        jm,
        vpc,
        mpc,
        kolicina_proizvoda,
        grupa_proizvoda,
        naziv_grupe,
        vrsta_proizvoda,
        nabavna_cijena,
        barkod,
        sirovina,
koristiti_za_ponudu
    )
    SELECT
        a.sifra_proizvoda,
        a.naziv_proizvoda,
        a.jm,
        a.vpc,
        a.vpc * 1.17,
        a.kolicina_proizvoda,
        a.grupa_proizvoda,
        g.naziv_grupe,
        a.vrsta,
        a.cijena_bez,
        a.barkod,
        a.sirovina_da,
        a.koristiti_za_ponudu
    FROM
        erp.artikli a
        LEFT JOIN erp.artikli_grupe_artikla g ON g.sifra_grupe = a.grupa_proizvoda;

    SELECT
      *
    FROM
      temp_proizvodi
    ORDER BY
      naziv_proizvoda;

    DROP TEMPORARY TABLE IF EXISTS temp_proizvodi;
END$$

DROP PROCEDURE IF EXISTS erp.artikli_bez_sirovine_pregled$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.artikli_bez_sirovine_pregled()
BEGIN
   CREATE TEMPORARY TABLE IF NOT EXISTS temp_proizvodi (
        sifra_proizvoda   VARCHAR(50),
        naziv_proizvoda   VARCHAR(255),
        jm                VARCHAR(20),
        vpc               DECIMAL(15,2),
        mpc               DECIMAL(15,2),
        kolicina_proizvoda DECIMAL(15,4),
        grupa_proizvoda   VARCHAR(50),
        naziv_grupe       VARCHAR(255),
        vrsta_proizvoda   INT(1),
        nabavna_cijena	DECIMAL(15,4),
        barkod VARCHAR(30)
    );

    INSERT INTO temp_proizvodi (
        sifra_proizvoda,
        naziv_proizvoda,
        jm,
        vpc,
        mpc,
        kolicina_proizvoda,
        grupa_proizvoda,
        naziv_grupe,
        vrsta_proizvoda,
        nabavna_cijena,
        barkod
    )
    SELECT
        a.sifra_proizvoda,
        a.naziv_proizvoda,
        a.jm,
        a.vpc,
        a.vpc * 1.17,
        a.kolicina_proizvoda,
        a.grupa_proizvoda,
        g.naziv_grupe,
        a.vrsta,
        a.cijena_bez, a.barkod
    FROM
        erp.artikli a
        LEFT JOIN erp.artikli_grupe_artikla g ON g.sifra_grupe = a.grupa_proizvoda
    WHERE
        a.sirovina_da = 0;

    SELECT
      *
    FROM
      temp_proizvodi
    ORDER BY
      naziv_proizvoda;

    DROP TEMPORARY TABLE IF EXISTS temp_proizvodi;

END$$

DROP PROCEDURE IF EXISTS erp.artikli_dogovorene_cijene_pregled_potpun$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.artikli_dogovorene_cijene_pregled_potpun()
BEGIN
 DROP TEMPORARY TABLE IF EXISTS tmp_dogovorene_cijene_potpun;

    CREATE TEMPORARY TABLE tmp_dogovorene_cijene_potpun
    (
        sifra_tbl INT UNSIGNED NOT NULL,
        partner_id INT UNSIGNED NOT NULL,
        naziv_partnera VARCHAR(255) NULL,
        proizvod_id INT UNSIGNED NOT NULL,
        naziv_proizvoda VARCHAR(255) NULL,
        jm VARCHAR(20) NULL,
        dogovorena_cijena_vpc DECIMAL(10,3) NULL,
        dogovorena_cijena_mpc DECIMAL(10,3) NULL,
        rabat_1_proc DECIMAL(10,2) NULL,
        sinhronizovano TINYINT NULL,
        vreme_izmjene DATETIME NULL,
        PRIMARY KEY (sifra_tbl)
    ) ENGINE=MEMORY;

    INSERT INTO tmp_dogovorene_cijene_potpun
    (
        sifra_tbl,
        partner_id,
        naziv_partnera,
        proizvod_id,
        naziv_proizvoda,
        jm,
        dogovorena_cijena_vpc,
        dogovorena_cijena_mpc,
        rabat_1_proc,
        sinhronizovano,
        vreme_izmjene
    )
    SELECT
        dc.sifra_tbl,
        dc.partner_id,
        p.naziv,
        dc.proizvod_id,
        pr.naziv_proizvoda,
        pr.jm,
        dc.dogovorena_cijena_vpc,
        dc.dogovorena_cijena_mpc,
        dc.rabat_1_proc,
        dc.sinhronizovano,
        dc.vreme_izmjene
    FROM erp.partneri_dogovorene_cijene dc
    LEFT JOIN erp.partneri p
           ON p.partner_id = dc.partner_id
    LEFT JOIN erp.artikli pr
           ON pr.sifra_proizvoda = dc.proizvod_id WHERE dc.aktivno=1;

    SELECT
        sifra_tbl,
        partner_id,
        IFNULL(naziv_partnera, 'Ne mogu naci partnera') AS 'naziv_pertnera',
        proizvod_id,
        naziv_proizvoda,
        jm,
        dogovorena_cijena_vpc,
        dogovorena_cijena_mpc,
       IFNULL(rabat_1_proc,0),
        sinhronizovano,
        vreme_izmjene
    FROM tmp_dogovorene_cijene_potpun
    ORDER BY naziv_partnera, naziv_proizvoda;

    DROP TEMPORARY TABLE IF EXISTS tmp_dogovorene_cijene_potpun;

END$$

DROP PROCEDURE IF EXISTS erp.nivelacije_aktivne_pregled$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.nivelacije_aktivne_pregled()
BEGIN
 SELECT
        t.sifra_proizvoda,
        p.naziv_proizvoda,
        t.vpc_stvarna   AS cijena_bazna,
        p.vpc           AS cijena_trenutna,
        ng.datum_nivelacije,
        t.sifra_nivelacije,
        t.sifra_tabele
    FROM erp.nivelacija_trenutna_pregled t
    INNER JOIN erp.artikli p
        ON p.sifra_proizvoda = t.sifra_proizvoda
    LEFT JOIN ziralni.nivelacija_gl ng
        ON ng.sifra_nivelacije = t.sifra_nivelacije
    WHERE t.aktivno = 1;
END$$

-- Ranije je mijenjala VPC samo u ziralni.proizvodi.
DROP PROCEDURE IF EXISTS erp.sp_nivelacija_unos$$

CREATE DEFINER=`root`@`%` PROCEDURE erp.sp_nivelacija_unos( IN p_datum_nivelacije DATETIME,
    IN p_ukupno_staro DECIMAL(12,2),
    IN p_ukupno_novo DECIMAL(12,2),
    IN p_nivelacija_robe TINYINT,
    IN p_json_stavke JSON)
BEGIN
    DECLARE v_sifra_nivelacije INT;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT COALESCE(MAX(sifra_nivelacije), 0) + 1
    INTO v_sifra_nivelacije
    FROM ziralni.nivelacija_gl;

    DROP TEMPORARY TABLE IF EXISTS tmp_nivelacija_stavke;

    CREATE TEMPORARY TABLE tmp_nivelacija_stavke
    (
        sifra_proizvoda INT,
        kolicina_proizvoda DECIMAL(12,3),
        cijena_stara DECIMAL(12,2),
        cijena_nova DECIMAL(12,2)
    );

    INSERT INTO tmp_nivelacija_stavke
    (
        sifra_proizvoda,
        kolicina_proizvoda,
        cijena_stara,
        cijena_nova
    )
    SELECT
        sifra_proizvoda,
        kolicina_proizvoda,
        cijena_stara,
        cijena_nova
    FROM JSON_TABLE
    (
        p_json_stavke,
        '$[*]' COLUMNS
        (
            sifra_proizvoda INT PATH '$.sifra_proizvoda',
            kolicina_proizvoda DECIMAL(12,3) PATH '$.kolicina_proizvoda',
            cijena_stara DECIMAL(12,2) PATH '$.cijena_stara',
            cijena_nova DECIMAL(12,2) PATH '$.cijena_nova'
        )
    ) AS jt;

    INSERT INTO ziralni.nivelacija_gl
    (
        sifra_nivelacije,
        datum_nivelacije,
        ukupno_staro,
        ukupno_novo,
        nivelacija_robe
    )
    VALUES
    (
        v_sifra_nivelacije,
        p_datum_nivelacije,
        p_ukupno_staro,
        p_ukupno_novo,
        p_nivelacija_robe
    );

    INSERT INTO ziralni.nivelacija_po
    (
        sifra_nivelacije,
        sifra_proizvoda,
        kolicina_proizvoda,
        cijena_stara,
        cijena_nova
    )
    SELECT
        v_sifra_nivelacije,
        sifra_proizvoda,
        kolicina_proizvoda,
        cijena_stara,
        cijena_nova
    FROM tmp_nivelacija_stavke;

    UPDATE erp.artikli a
    INNER JOIN tmp_nivelacija_stavke t
        ON a.sifra_proizvoda = t.sifra_proizvoda
    SET a.vpc = t.cijena_nova;

    UPDATE ziralni.proizvodi p
    INNER JOIN tmp_nivelacija_stavke t
        ON p.sifra_proizvoda = t.sifra_proizvoda
    SET p.vpc = t.cijena_nova;

    COMMIT;

    SELECT v_sifra_nivelacije AS sifra_nivelacije;

END$$

DELIMITER ;

-- Kontrola: treba da vrati 5 redova, svuda cita_ziralni = 0.
-- (nivelacija u ziralni.proizvodi samo piše)
SELECT ROUTINE_NAME,
       ROUTINE_DEFINITION LIKE '%ziralni.q_proizvodi%'
    OR ROUTINE_DEFINITION LIKE '%JOIN ziralni.proizvodi%' AS cita_ziralni
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = 'erp'
  AND ROUTINE_NAME IN ('artikli_pregled_sve', 'artikli_bez_sirovine_pregled',
                       'artikli_dogovorene_cijene_pregled_potpun',
                       'nivelacije_aktivne_pregled', 'sp_nivelacija_unos');
