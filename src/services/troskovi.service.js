import { withConnection } from "./db.service.js";

// Unos troškova (Ulazi -> Unos troškova). Jedan račun = jedan red u
// ziralni.kuf; opis se bira iz ziralni.kuf_troskovi. Procedure su u
// docs/kalkulacija_troskovi.sql.

const prviRed = (rows) =>
  Array.isArray(rows) && Array.isArray(rows[0]) ? (rows[0][0] ?? null) : null;

// Svi računi troškova (ziralni.kuf) sa dobavljačem — Pregledi -> Pregled
// troškova. Vidi erp.kalkulacija_troskovi_pregled.
export const getPregledTroskova = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.kalkulacija_troskovi_pregled()",
    );
    return Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0] : [];
  });
};

// Šifarnik opisa troška: sif_tabele, opis_troska, koto_knjizenja.
export const getOpisiTroska = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.kalkulacija_troskovi_opis_troska_pregled()",
    );
    return Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0] : [];
  });
};

// Kontni plan (erp.kontni_plan_pregled): sifra_tabele, konto, naziv,
// trazi_partnera, bilans, prenos, nivo, za_izbor (1 = konto sa 4+ cifre).
export const getKontniPlan = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query("CALL erp.kontni_plan_pregled()");
    return Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0] : [];
  });
};

// Novi opis troška. JSON: { opis_troska, koto_knjizenja }.
// Vraća: uspjesno, poruka, sif_tabele, opis_troska, koto_knjizenja.
export const unosOpisaTroska = async (podaci) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.kalkulacija_troskovi_opis_unos(?)",
      [JSON.stringify(podaci)],
    );
    return prviRed(rows);
  });
};

// Upis računa troška. jsonTekst ide nepromijenjen do procedure.
// Vraća: uspjesno, poruka, sifra_kuf, kuf_broj.
export const unosTroska = async (jsonTekst) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.kalkulacija_troskovi_unos(?)",
      [jsonTekst],
    );
    return prviRed(rows);
  });
};
