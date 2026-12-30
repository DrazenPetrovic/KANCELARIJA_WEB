-- erp.kalkulacija_financijsko_odobrenje_unos(p_json)
--
-- Financijsko odobrenje dobavljača (npr. 2% na godišnji promet) sa ekrana
-- "Ulazi -> Financijsko odobrenje" (FinancijskoOdobrenjeUnos.tsx).
-- Umanjuje dug prema dobavljaču (kartica partnera, sintetika, KUF), a stanje
-- i nabavne cijene se NE diraju.
--
--   ziralni.kalkulacija_gl -> jedan red, vrsta_kalkulacije 'KO',
--     tip_dokumenta_el_kuf '06', iznosi u minusu.
--     kalkulacija_robe = 0: triger unosenje_u_trgovacku_knjigu upisuje u
--     trgovačku knjigu samo kad je 2, pa odobrenje tamo ne ulazi.
--     u_sistemu_pdv = 1 samo ako odobrenje ima PDV — po tome pregled i štampa
--     kalkulacija obračunavaju 17%.
--   ziralni.kalkulacija_po -> jedna stavka: proizvod 2000 (Financijsko
--     zaduženje), količina -1, cijena = iznos bez PDV-a. Kolonu stornirano
--     triger kalk_po_ko sam postavlja na 1 jer je količina negativna.
--
-- KUF redni broj: uzima se iz erp.kuf_brojac (erp.kuf_brojac_unos) u istoj
-- transakciji, za godinu unosa, isto kao kalkulacije i troškovi. Upisuje se u
-- broj_kufa_za_vodjenje_evidencije i vraća kao kuf_broj.
--
-- JSON (iznosi pozitivni, procedura okreće predznak):
--   { sifra_dobavljaca, broj_racuna, datum_kalkulacije, valuta,
--     ukupno_km, ukupno_pdv }
--   ukupno_pdv = uneseni iznos sa PDV-om minus uneseni iznos bez PDV-a.
--   INO dobavljač (ziralni.partneri.sifra_drzave <> 1) ne može imati PDV.

DROP PROCEDURE IF EXISTS erp.kalkulacija_financijsko_odobrenje_unos;

DELIMITER $$

CREATE DEFINER=`root`@`%` PROCEDURE erp.kalkulacija_financijsko_odobrenje_unos(
    IN p_json JSON
)
BEGIN
    DECLARE c_proizvod INT DEFAULT 2000;

    DECLARE v_lock INT DEFAULT 0;
    DECLARE v_nova_sifra INT;
    DECLARE v_postoji INT DEFAULT 0;
    DECLARE v_kuf_broj INT;
    DECLARE v_kuf_zadnji INT;

    DECLARE v_dobavljac INT;
    DECLARE v_drzava INT;
    -- utf8mb4 izričito: poredi se sa utf8mb3 kolonom u ziralni.
    DECLARE v_broj_racuna VARCHAR(254) CHARACTER SET utf8mb4;
    DECLARE v_datum DATE;
    DECLARE v_valuta DATE;
    DECLARE v_iznos DECIMAL(13,2);
    DECLARE v_pdv DECIMAL(13,2);

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;

        IF v_lock = 1 THEN
            DO RELEASE_LOCK('ziralni_kalkulacija_unos');
        END IF;

        RESIGNAL;
    END;

    -- 1. PODACI

    IF p_json IS NULL
       OR JSON_TYPE(p_json) <> 'OBJECT' THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Neispravan JSON';

    END IF;

    SET v_dobavljac = JSON_EXTRACT(p_json, '$.sifra_dobavljaca');
    SET v_broj_racuna = TRIM(JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.broj_racuna')));
    SET v_datum = JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.datum_kalkulacije'));
    SET v_valuta = JSON_UNQUOTE(JSON_EXTRACT(p_json, '$.valuta'));
    SET v_iznos = JSON_EXTRACT(p_json, '$.ukupno_km');
    SET v_pdv = COALESCE(JSON_EXTRACT(p_json, '$.ukupno_pdv'), 0);

    IF v_dobavljac IS NULL
       OR COALESCE(v_broj_racuna, '') = ''
       OR v_datum IS NULL
       OR v_valuta IS NULL THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Nedostaju podaci zaglavlja';

    END IF;

    IF COALESCE(v_iznos, 0) <= 0
       OR v_pdv < 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Iznos odobrenja mora biti veci od nule';

    END IF;

    SELECT MAX(sifra_drzave)
    INTO v_drzava
    FROM ziralni.partneri
    WHERE sifra_partnera = v_dobavljac;

    IF v_pdv > 0
       AND COALESCE(v_drzava, 1) <> 1 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'INO dobavljac ne moze imati PDV na odobrenju';

    END IF;

    -- 2. ZAKLJUCAVANJE (isti lock kao unos kalkulacije, zbog MAX(sifra) + 1)

    SELECT GET_LOCK('ziralni_kalkulacija_unos', 10)
    INTO v_lock;

    IF COALESCE(v_lock, 0) <> 1 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Kalkulacija je zauzeta';

    END IF;

    START TRANSACTION;

    -- 3. PROVJERE

    SELECT COUNT(*)
    INTO v_postoji
    FROM ziralni.proizvodi
    WHERE sifra_proizvoda = c_proizvod;

    IF v_postoji = 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Proizvod 2000 (Financijsko zaduzenje) ne postoji u ziralni';

    END IF;

    -- ISTI DOKUMENT ISTOG DOBAVLJACA SE NE MOZE UPISATI DVA PUTA

    SELECT COUNT(*)
    INTO v_postoji
    FROM ziralni.kalkulacija_gl gl
    JOIN ziralni.kalkulacija_po po
        ON po.sifra_kalkulacije = gl.sifra_kalkulacije
    WHERE gl.sifra_dobavljaca = v_dobavljac
      AND gl.broj_racuna = v_broj_racuna
      AND YEAR(gl.datum_kalkulacije) = YEAR(v_datum)
      AND po.sifra_proizvoda = c_proizvod;

    IF v_postoji > 0 THEN

        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Odobrenje sa tim brojem je vec upisano za ovog dobavljaca';

    END IF;

    -- 4. UPIS

    SELECT COALESCE(MAX(sifra_kalkulacije), 0) + 1
    INTO v_nova_sifra
    FROM ziralni.kalkulacija_gl;

    -- KUF redni broj; red brojača ostaje zaključan do COMMIT-a.
    CALL erp.kuf_brojac_unos(
        YEAR(CURRENT_DATE()),
        1,
        v_kuf_broj,
        v_kuf_zadnji
    );

    INSERT INTO ziralni.kalkulacija_gl (
        sifra_kalkulacije,
        datum_kalkulacije,
        sifra_dobavljaca,
        broj_racuna,
        ukupno_km,
        ukupno_rab,
        datum_unosa_kalkulacije,
        duzi_se_za_iznos,
        racun_placen,
        vreme,
        vrsta_kalkulacije,
        valuta,
        veza,
        kalkulacija_robe,
        vp_vrednost,
        u_sistemu_pdv,
        sifra_knjizenja,
        sinhronizovano,
        tip_dokumenta_el_kuf,
        broj_kufa_za_vodjenje_evidencije,
        kalkulacija_stornirana
    )
    VALUES (
        v_nova_sifra,
        v_datum,
        v_dobavljac,
        v_broj_racuna,
        -v_iznos,
        0,
        CURDATE(),
        -(v_iznos + v_pdv),
        0,
        NOW(),
        'KO',
        v_valuta,
        '0',
        0,
        0,
        IF(v_pdv > 0, 1, 0),
        0,
        0,
        '06',
        v_kuf_broj,
        0
    );

    INSERT INTO ziralni.kalkulacija_po (
        sifra_kalkulacije,
        sifra_proizvoda,
        kolicina,
        cijena,
        rabat,
        fakturisana_cijena,
        vpc,
        nasa_ulazna_cijena,
        akcijski_rabat,
        stornirano,
        sinhronizovano
    )
    VALUES (
        v_nova_sifra,
        c_proizvod,
        -1,
        v_iznos,
        0,
        v_iznos,
        0,
        v_iznos,
        0,
        1,
        0
    );

    COMMIT;

    DO RELEASE_LOCK('ziralni_kalkulacija_unos');
    SET v_lock = 0;

    SELECT
        1 AS success,
        v_nova_sifra AS sifra_kalkulacije,
        v_kuf_broj AS kuf_broj,
        'Financijsko odobrenje je upisano' AS poruka;

END$$

DELIMITER ;
