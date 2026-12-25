import { withConnection } from "./db.service.js";

// Kombinovana kartica partnera — jedan partner može biti evidentiran i kao
// kupac i kao dobavljač, pa erp.kartica_partnera_pregled vraća oba pregleda
// odjednom u JSON obliku { "kartice": [ { vrsta_kartice: 1 (KUPAC), ... },
// { vrsta_kartice: 2 (DOBAVLJAČ), ... } ] }. Ovdje se dijele na dva zasebna
// polja da frontend može nezavisno prikazati karticu kupca i karticu dobavljača.
export const getKarticaPartnera = async (partnerId) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.kartica_partnera_pregled(?)",
      [partnerId],
    );

    const red =
      Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0][0] : null;
    if (!red) return { kupac: null, dobavljac: null, banka: null };

    // Procedura vraća jedan red sa jednom JSON kolonom — vrijednost stiže već
    // parsirana (JSON kolona) ili kao string, zavisno od tipa kolone, pa se
    // provjerava oba slučaja.
    const sirovaVrijednost = Object.values(red)[0];
    const parsirano =
      typeof sirovaVrijednost === "string"
        ? JSON.parse(sirovaVrijednost)
        : sirovaVrijednost;

    const kartice = Array.isArray(parsirano?.kartice) ? parsirano.kartice : [];

    return {
      kupac: kartice.find((k) => Number(k.vrsta_kartice) === 1) ?? null,
      dobavljac: kartice.find((k) => Number(k.vrsta_kartice) === 2) ?? null,
      // Bankovni transferi (vrste uplate 13 i 14) — prelaz sa banke na banku.
      banka: kartice.find((k) => Number(k.vrsta_kartice) === 3) ?? null,
    };
  });
};

// Izmjena vrste uplate iz kartice partnera (izvor_id stavke = sifra_uplate).
// Dozvoljeno i kad je izvod/blagajna zatvorena — vrsta utiče samo na
// pozicioniranje u kartici i opis. sifra_veze se namjerno ne dira.
export const promjenaVrsteUplate = async ({ sifraUplate, vrstaUplate }) => {
  const uplata = Number(sifraUplate);
  const vrsta = Number(vrstaUplate);
  if (!Number.isInteger(uplata) || uplata <= 0) {
    throw new Error("Neispravna šifra uplate");
  }
  if (!Number.isInteger(vrsta) || vrsta < 0 || vrsta > 14) {
    throw new Error("Neispravna vrsta uplate");
  }
  return withConnection(async (connection) => {
    const [res] = await connection.execute(
      "UPDATE ziralni.uplate SET vrsta_uplate = ? WHERE sifra_uplate = ?",
      [vrsta, uplata],
    );
    if (!res.affectedRows) throw new Error(`Uplata ${uplata} ne postoji`);
    return { sifra_uplate: uplata, vrsta_uplate: vrsta };
  });
};

// Izvod otvorenih stavki (IOS) — kartica kupca svedena samo na žiralni promet:
//  - početno stanje (prenos iz prethodne godine),
//  - žiralni računi i knjižna odobrenja (vrsta_racuna_novi 2 = VP, 4 = KO VP),
//  - uplate sa izvoda (gotovinska_uplata = 0), iste vrste uplate kao u kartici
//    kupca (vidi erp.kartica_partnera_pregled).
// Stornirani računi ostaju (kao u kartici) — račun i njegovo knjižno
// odobrenje se međusobno poništavaju, pa saldo odgovara knjigama.
// naDan (yyyy-MM-dd) — uzimaju se samo stavke do tog dana uključno.
export const getIosPartnera = async (partnerId, naDan) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      `SELECT * FROM (
         SELECT p.datum AS datum, NULL AS valuta, 4 AS vrsta_prometa,
                'POČETNO STANJE' AS vrsta_prometa_opis,
                'Početno stanje (prenos)' AS opis,
                CAST(COALESCE(p.duguje, 0) AS DECIMAL(15,2)) AS duguje,
                CAST(0 AS DECIMAL(15,2)) AS potrazuje,
                NULL AS izvor_id
           FROM ziralni.q_pocetno_stanje_partnera p
          WHERE p.sifra_partnera = ?
            AND COALESCE(p.duguje, 0) <> 0

         UNION ALL

         SELECT r.vreme, r.valuta, 1,
                IF(r.ukupno < 0, 'KNJIŽNO ODOBRENJE', 'RAČUN'),
                CONCAT(
                  CASE r.vrsta_racuna_novi WHEN 2 THEN 'VP' WHEN 4 THEN 'KO VP' END,
                  '-', r.vrsta_racuna_pod, '-', r.broj_racuna,
                  '/', DATE_FORMAT(r.datum_racuna, '%y')
                ),
                CAST(COALESCE(r.ukupno, 0) AS DECIMAL(15,2)),
                CAST(0 AS DECIMAL(15,2)),
                r.sifra_tabele
           FROM ziralni.q_racun_gl r
          WHERE r.sifra_partnera = ?
            AND r.vrsta_racuna_novi IN (2, 4)

         UNION ALL

         SELECT u.vreme_uplate, NULL, 5,
                CASE u.vrsta_uplate
                  WHEN 10 THEN 'PRIJEM PRETPLATE'
                  WHEN 12 THEN 'POVRAT PRETPLATE'
                  ELSE 'UPLATA'
                END,
                CONCAT_WS(' - ',
                  NULLIF(u.opis, ''),
                  COALESCE(NULLIF(u.napomena, ''),
                           CONCAT('Izvod: ', bk.\`Naziv banke\`, ' - ', iz.sifra_izvoda))
                ),
                CAST(IF(u.vrsta_uplate = 10, COALESCE(u.uplaceno, 0), 0) AS DECIMAL(15,2)),
                CAST(CASE
                       WHEN u.vrsta_uplate IN (0, 1) THEN COALESCE(u.uplaceno, 0)
                       WHEN u.vrsta_uplate = 12 THEN -COALESCE(u.uplaceno, 0)
                       ELSE 0
                     END AS DECIMAL(15,2)),
                u.sifra_uplate
           FROM ziralni.q_uplate u
           LEFT JOIN ziralni.izvodi iz ON iz.redni_broj = u.sifra_blagajne
           LEFT JOIN ziralni.banka bk ON bk.sifra_banke = iz.sifra_banke
          WHERE u.sifra_partnera = ?
            AND COALESCE(u.gotovinska_uplata, 0) = 0
            AND u.vrsta_uplate IN (0, 1, 10, 12)
       ) s
       WHERE DATE(s.datum) <= ?
       ORDER BY s.datum, s.vrsta_prometa = 4 DESC, s.vrsta_prometa, COALESCE(s.izvor_id, 0)`,
      [partnerId, partnerId, partnerId, naDan],
    );

    let saldo = 0;
    let ukupnoDuguje = 0;
    let ukupnoPotrazuje = 0;
    const stavke = rows.map((r, i) => {
      const duguje = Number(r.duguje) || 0;
      const potrazuje = Number(r.potrazuje) || 0;
      saldo += duguje - potrazuje;
      ukupnoDuguje += duguje;
      ukupnoPotrazuje += potrazuje;
      return {
        rb: i + 1,
        datum: r.datum,
        valuta: r.valuta,
        vrsta_prometa: Number(r.vrsta_prometa),
        vrsta_prometa_opis: r.vrsta_prometa_opis,
        opis: r.opis,
        duguje,
        potrazuje,
        saldo: Math.round(saldo * 100) / 100,
        izvor_id: r.izvor_id == null ? null : Number(r.izvor_id),
      };
    });

    const zaokruzi = (v) => Math.round(v * 100) / 100;
    return {
      na_dan: naDan,
      ukupno_duguje: zaokruzi(ukupnoDuguje),
      ukupno_potrazuje: zaokruzi(ukupnoPotrazuje),
      saldo: zaokruzi(ukupnoDuguje - ukupnoPotrazuje),
      stavke,
    };
  });
};
