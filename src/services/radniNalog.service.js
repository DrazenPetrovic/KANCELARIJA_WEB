import { withConnection } from "./db.service.js";

export const getZatvoreniRadniNalozi = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.radni_nalog_zatvoreni_pregled()",
    );

    // Broj unesenih proizvoda po nalogu (isti izvor kao radni_nalog_zatvoreni_detalji_pregled),
    // jednim upitom umjesto poziva procedure za svaki nalog.
    const [brojRows] = await connection.query(
      `SELECT sifra_radnog_naloga, COUNT(*) AS broj
         FROM aplikacija_kese.q_magacin_uneseni_proizvodi
        GROUP BY sifra_radnog_naloga`,
    );
    const brojProizvoda = new Map(
      brojRows.map((r) => [Number(r.sifra_radnog_naloga), Number(r.broj)]),
    );

    const nalozi = (rows?.[0] || []).map((n) => ({
      ...n,
      broj_proizvoda: brojProizvoda.get(Number(n.sifra_naloga)) ?? 0,
    }));

    return {
      success: true,
      data: nalozi,
      count: nalozi.length,
    };
  });
};

// Magacin 1 — magacin proizvodnje (ono što je proizvodnja proizvela).
export const getMagacin1 = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.radni_nalog_magacin_1_pregled()",
    );
    const data = rows?.[0] || [];
    return { success: true, data, count: data.length };
  });
};

// Grupe proizvoda koje idu kroz proizvodnju: 1 Papirne kese, 2 Kartonske kutije, 21 Food-to-go.
const GRUPE_PROIZVODNJE = ["1", "2", "21"];

// Magacin 2 — aktuelni artikli (isti izvor kao kod računa), samo grupe proizvodnje.
// artikli_bez_sirovine_pregled već izbacuje sirovine (sirovina_da = 0).
export const getMagacin2 = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.artikli_bez_sirovine_pregled()",
    );
    const data = (rows?.[0] || []).filter((a) =>
      GRUPE_PROIZVODNJE.includes(String(a.grupa_proizvoda)),
    );
    return { success: true, data, count: data.length };
  });
};

// Unos radnog naloga — sve što ekran treba u jednom pozivu:
//  - sirovine: artikli sa sirovina = 1
//  - proizvodi: grupe proizvodnje (1, 2, 21), bez sirovina; uz svaki stanje_m1 (magacin 1) i ima_normativ
//  - normativi: sve stavke normativa (sastav se na frontu puni po izabranom proizvodu)
export const getUnosPodaci = async () => {
  return withConnection(async (connection) => {
    const [artRows] = await connection.execute("CALL erp.artikli_pregled_sve()");
    const [normRows] = await connection.execute(
      "CALL erp.proizvodi_normativi_za_proizvod_pregled()",
    );
    const [m1Rows] = await connection.execute(
      "CALL erp.radni_nalog_magacin_1_pregled()",
    );

    const svi = artRows?.[0] || [];
    const normativi = normRows?.[0] || [];
    const magacin1 = m1Rows?.[0] || [];

    const stanjeM1 = new Map(
      magacin1.map((m) => [String(m.sifra_proizvoda), Number(m.kolicina_proizvoda) || 0]),
    );
    const saNormativom = new Set(normativi.map((n) => String(n.sifra_proizvoda)));

    const sirovine = svi.filter((a) => Number(a.sirovina) === 1);
    const proizvodi = svi
      .filter(
        (a) =>
          Number(a.sirovina) !== 1 &&
          GRUPE_PROIZVODNJE.includes(String(a.grupa_proizvoda)),
      )
      .map((a) => ({
        ...a,
        stanje_m1: stanjeM1.get(String(a.sifra_proizvoda)) ?? 0,
        ima_normativ: saNormativom.has(String(a.sifra_proizvoda)),
      }));

    return { success: true, sirovine, proizvodi, normativi };
  });
};

// Prenos jednog proizvoda iz magacina 1 u magacin 2.
// payload: { sifra_proizvoda, kolicina, transferna_cijena, vpc }
export const prenosMagacin1Magacin2 = async (payload) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.radni_nalog_magacin_1_magacin_2_prenos(?)",
      [JSON.stringify(payload)],
    );
    return { success: true, data: rows?.[0]?.[0] ?? null };
  });
};

// Unos proizvoda u magacin 1 (više stavki sa sirovinama).
// payload: { nalozi_proizvodnje: number[], stavke: [{ sifra_proizvoda, kolicina, sirovine: [{ sifra_sirovine, kolicina }] }] }
export const unosMagacin1 = async (payload) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.proizvodi_unos_podataka_magacin_1(?)",
      [JSON.stringify(payload)],
    );
    return { success: true, data: rows?.[0]?.[0] ?? null };
  });
};

// Pregled prenosa M1 -> M2 sa finansijama (ziralni.radni_nalog_transfer_magacin_1_2).
export const getPregledM1M2 = async (od, doDatuma) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      `SELECT t.sifra_tabele, t.sifra_proizvoda, t.kolicina_proizvoda, t.proizvodna_cijena,
              t.transferna_cijena, t.datum_prebacivanja, t.VPC AS vpc,
              a.naziv_proizvoda, a.jm
         FROM ziralni.radni_nalog_transfer_magacin_1_2 t
         LEFT JOIN erp.artikli a ON a.sifra_proizvoda = t.sifra_proizvoda
        WHERE t.datum_prebacivanja >= ? AND t.datum_prebacivanja < DATE_ADD(?, INTERVAL 1 DAY)
        ORDER BY t.datum_prebacivanja DESC, t.sifra_tabele DESC`,
      [od, doDatuma],
    );

    // Prenos nema vezu sa RN: uz prenos idu RN tog proizvoda uneseni u M1
    // nakon prethodnog prenosa istog proizvoda, a do ovog prenosa.
    const proizvodi = [...new Set(rows.map((r) => r.sifra_proizvoda))];
    const prethodni = new Map(); // sifra_tabele -> vrijeme prethodnog prenosa istog proizvoda
    const rnPoProizvodu = new Map(); // sifra_proizvoda -> [{ sifra_naloga, vreme }]
    if (proizvodi.length) {
      const [sviPrenosi] = await connection.query(
        `SELECT sifra_tabele, sifra_proizvoda, datum_prebacivanja
           FROM ziralni.radni_nalog_transfer_magacin_1_2
          WHERE sifra_proizvoda IN (?)
          ORDER BY sifra_proizvoda, sifra_tabele`,
        [proizvodi],
      );
      let zadnji = null;
      for (const p of sviPrenosi) {
        if (zadnji?.sifra_proizvoda === p.sifra_proizvoda)
          prethodni.set(p.sifra_tabele, zadnji.datum_prebacivanja);
        zadnji = p;
      }

      const [rnRows] = await connection.query(
        `SELECT rp.sifra_proizvoda, g.sifra_naloga, g.vreme_naloga,
                SUM(rp.kolicina_proizvoda) AS kolicina
           FROM ziralni.radni_nalog_po_proizvod rp
           JOIN ziralni.radni_nalog_gl g ON g.sifra_naloga = rp.sifra_naloga
          WHERE rp.sifra_proizvoda IN (?) AND g.storniran = 0
            AND g.vreme_naloga < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY rp.sifra_proizvoda, g.sifra_naloga, g.vreme_naloga`,
        [proizvodi, doDatuma],
      );
      for (const r of rnRows) {
        const lista = rnPoProizvodu.get(r.sifra_proizvoda) ?? [];
        lista.push({
          sifra_naloga: Number(r.sifra_naloga),
          vreme: r.vreme_naloga,
          kolicina: Number(r.kolicina) || 0,
        });
        rnPoProizvodu.set(r.sifra_proizvoda, lista);
      }
    }

    // datumi su stringovi "yyyy-MM-dd HH:mm:ss" (dateStrings), pa se porede kao tekst
    const rnZaPrenos = (r) => {
      const od = prethodni.get(r.sifra_tabele) ?? "";
      return (rnPoProizvodu.get(r.sifra_proizvoda) ?? [])
        .filter((x) => x.vreme > od && x.vreme <= r.datum_prebacivanja)
        .sort((a, b) => a.sifra_naloga - b.sifra_naloga);
    };

    // Prenos se dijeli po RN: svaki RN dobija svoju količinu (od najstarijeg,
    // najviše do prenesene količine); ostatak bez RN ide u poseban red.
    const zaok = (v) => Math.round(v * 1000) / 1000;
    const data = rows.flatMap((r) => {
      const ukupno = Number(r.kolicina_proizvoda) || 0;
      const proizvodna = Number(r.proizvodna_cijena) || 0;
      const transferna = Number(r.transferna_cijena) || 0;
      const vpc = Number(r.vpc) || 0;
      const red = (kljuc, rn, kol) => ({
        kljuc,
        sifra_tabele: r.sifra_tabele,
        sifra_proizvoda: r.sifra_proizvoda,
        naziv_proizvoda: r.naziv_proizvoda ?? "",
        jm: r.jm ?? "",
        datum_prebacivanja: r.datum_prebacivanja,
        brojevi_rn: rn,
        kolicina: kol,
        proizvodna_cijena: proizvodna,
        transferna_cijena: transferna,
        vpc,
        vrijednost_proizvodna: kol * proizvodna,
        vrijednost_transferna: kol * transferna,
        vrijednost_vpc: kol * vpc,
      });

      const dijelovi = [];
      let ostatak = ukupno;
      for (const x of rnZaPrenos(r)) {
        if (ostatak <= 0) break;
        const kol = zaok(Math.min(x.kolicina, ostatak));
        if (kol <= 0) continue;
        dijelovi.push(red(`${r.sifra_tabele}-${x.sifra_naloga}`, String(x.sifra_naloga), kol));
        ostatak = zaok(ostatak - kol);
      }
      if (ostatak > 0 || dijelovi.length === 0)
        dijelovi.push(red(`${r.sifra_tabele}-bez`, "", dijelovi.length ? ostatak : ukupno));
      return dijelovi;
    });
    return { success: true, data, count: data.length };
  });
};

export const getZatvoreniRadniNalogDetalji =async (sifraRadnogNaloga) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.radni_nalog_zatvoreni_detalji_pregled(?)",
      [parseInt(sifraRadnogNaloga)],
    );

    const detalji = rows?.[0] || [];

    return {
      success: true,
      data: detalji,
      count: detalji.length,
    };
  });
};
