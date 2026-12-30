import { withConnection } from "./db.service.js";

// Detalji jedne kalkulacije (za pregled u modalu — npr. klik na stavku
// "KALKULACIJA" u kartici partnera-dobavljača). Vidi
// erp.kalkulacija_pojedinacna_pregled (p_sifra_kalkulacije).
export const getKalkulacijaPojedinacna = async (sifraKalkulacije) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.kalkulacija_pojedinacna_pregled(?)",
      [sifraKalkulacije],
    );
    const rezultatSet = Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
    return rezultatSet[0] ?? null;
  });
};

// Zaglavlja svih kalkulacija sa podacima dobavljača, za ekran "Pregled
// kalkulacija" u meniju Pregledi. Vidi erp.kalkulacija_gl_pregled.
export const getKalkulacijeGlavni = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.kalkulacija_gl_pregled()",
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};

// Zavisni troškovi (ZT) — sifra_kalkulacije je KALK na koji se trošak
// odnosi, a sifra_zavisnog_troska je šifra samog ZT dokumenta (red u
// kalkulacija_gl_pregled). Vidi erp.kalkulacija_zavisni_trosak_pregled.
export const getKalkulacijeZavisniTroskovi = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.kalkulacija_zavisni_trosak_pregled()",
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};

// Šifarnik vrsta zavisnog troška (prevoz, carinjenje, veterinarski pregled,
// takse...) za izbor pri unosu kalkulacije. Vraća sifra i
// naziv_zavisnog_troska. Vidi erp.kalkulacija_zavisan_trosak_vrste.
export const getZavisanTrosakVrste = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.kalkulacija_zavisan_trosak_vrste()",
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};

// Zadnja cijena po kojoj je proizvod ušao kroz kalkulaciju (ili početno
// stanje) — za polje "Zadnje fakturisano" pri unosu kalkulacije. Vraća
// { fakturisana_cijena, nasa_ulazna_cijena } ili null ako proizvod nikad nije
// kalkulisan. Vidi erp.kalkulacija_zadnja_cijena_proizvoda (p_sifra_artikla).
export const getZadnjaCijenaProizvoda = async (sifraProizvoda) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.kalkulacija_zadnja_cijena_proizvoda(?)",
      [sifraProizvoda],
    );
    const rezultatSet = Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
    return rezultatSet[0] ?? null;
  });
};

// Upis (zaključenje) kalkulacije — zaglavlje, stavke i vezani troškovi idu
// kao jedan JSON parametar. jsonTekst se prosljeđuje tačno kako ga je
// frontend složio (cijene sa decimalama, npr. 52.00 — vidi uJsonSaDecimalama
// u KalkulacijaUnos.tsx), bez ponovnog JSON.stringify. Procedura upisuje
// ziralni.kalkulacija_gl / kalkulacija_po / zavisan_trosak, ažurira stanje i
// cijenu u erp.artikli i ziralni.proizvodi i vraća red sa sifra_kalkulacije.
const PROCEDURA_UNOS_KALKULACIJE = "erp.kalkulacija_unos_podataka";

export const unosKalkulacije = async (jsonTekst) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      `CALL ${PROCEDURA_UNOS_KALKULACIJE}(?)`,
      [jsonTekst],
    );
    const rezultat =
      Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0] : [];
    return rezultat[0] ?? null;
  });
};

// Storno cijele KALK kalkulacije (sa pripadajućim ZT-ovima). Procedura sama
// čita original iz baze, upisuje storno sa okrenutim predznacima (veza =
// šifra originala), skida robu sa lagera, vraća cijena_bez i postavlja
// kalkulacija_stornirana = 1 na originalu i njegovim ZT-ovima. Vraća red sa
// originalna_kalkulacija, storno_kalkulacija, broj_storniranih_stavki,
// broj_storniranih_zt, poruka.
const PROCEDURA_STORNO_KALKULACIJE = "erp.kalkulacija_unos_storno";

export const stornoKalkulacije = async (sifraKalkulacije) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      `CALL ${PROCEDURA_STORNO_KALKULACIJE}(?)`,
      [sifraKalkulacije],
    );
    const rezultat =
      Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0] : [];
    return rezultat[0] ?? null;
  });
};

// Storno pojedinačnih stavki — operater unosi dokument dobavljača i
// stornirane proizvode (ista forma kao unos, bez ZT). JSON je isti kao za
// unos; procedura upisuje KO (tip 06) sa okrenutim predznacima, skida robu sa
// lagera i vraća cijena_bez, kao erp.kalkulacija_unos_storno. Vraća red sa
// storno_kalkulacija, broj_storniranih_stavki, poruka.
// Vidi docs/kalkulacija_unos_storno_stavke.sql.
const PROCEDURA_STORNO_STAVKI = "erp.kalkulacija_unos_storno_stavke";

export const stornoStavkiKalkulacije = async (jsonTekst) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      `CALL ${PROCEDURA_STORNO_STAVKI}(?)`,
      [jsonTekst],
    );
    const rezultat =
      Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0] : [];
    return rezultat[0] ?? null;
  });
};

// Financijsko odobrenje dobavljača — KO bez uticaja na stanje: jedna stavka,
// proizvod 2000, količina -1. Vraća red sa sifra_kalkulacije, poruka.
// Vidi docs/kalkulacija_financijsko_odobrenje.sql.
const PROCEDURA_FINANCIJSKO_ODOBRENJE =
  "erp.kalkulacija_financijsko_odobrenje_unos";

export const unosFinancijskogOdobrenja = async (podaci) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      `CALL ${PROCEDURA_FINANCIJSKO_ODOBRENJE}(?)`,
      [JSON.stringify(podaci)],
    );
    const rezultat =
      Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0] : [];
    return rezultat[0] ?? null;
  });
};

// Redni broj u KUF-u koji operater upisuje na fakturu dobavljača. Procedura
// broji q_kalkulacija_gl + q_kuf, pa se poziva tek nakon uspješnog upisa
// kalkulacije (nova kalkulacija je tada već uračunata). Vraća broj ili null.
// Vidi erp.kalkulacija_kuf_broj_odredjivanje.
export const getKufRedniBroj = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.kalkulacija_kuf_broj_odredjivanje()",
    );
    const rezultat =
      Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0] : [];
    const broj = Number(rezultat[0]?.redni_broj);
    return Number.isFinite(broj) ? broj : null;
  });
};

// Stavke (proizvodi) svih kalkulacija — frontend ih grupiše po
// sifra_kalkulacije. Vidi erp.kalkulacija_po_pregled.
export const getKalkulacijeStavke = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.kalkulacija_po_pregled()",
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};
