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

// Magacin 2 — aktuelni artikli (isti izvor kao kod računa), samo grupe 1 i 2.
// artikli_bez_sirovine_pregled već izbacuje sirovine (sirovina_da = 0).
export const getMagacin2 = async () => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.artikli_bez_sirovine_pregled()",
    );
    const data = (rows?.[0] || []).filter((a) =>
      ["1", "2"].includes(String(a.grupa_proizvoda)),
    );
    return { success: true, data, count: data.length };
  });
};

// Unos radnog naloga — sve što ekran treba u jednom pozivu:
//  - sirovine: artikli sa sirovina = 1
//  - proizvodi: grupe 1 i 2, bez sirovina; uz svaki stanje_m1 (magacin 1) i ima_normativ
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
          Number(a.sirovina) !== 1 && ["1", "2"].includes(String(a.grupa_proizvoda)),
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

// Pregled prenosa RN -> M1 sa finansijama (ziralni.radni_nalog_gl + radni_nalog_po_proizvod).
// Jedna stavka = (sifra_naloga, sifra_tabele); red sa sifra_proizvoda > 0 nosi proizvod,
// a sve sirovine stavke (i ta prva) nose kolicina_sirovine × cijena_sirovine.
export const getPregledRnM1 = async (od, doDatuma) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      `SELECT g.sifra_naloga, g.datum_naloga, g.vreme_naloga, g.storniran,
              p.sifra_tabele, p.sifra_proizvoda, p.kolicina_proizvoda,
              p.sifra_sirovine, p.kolicina_sirovine, p.cijena_sirovine,
              ap.naziv_proizvoda, ap.jm,
              asr.naziv_proizvoda AS naziv_sirovine, asr.jm AS jm_sirovine,
              m1.transferna_cijena
         FROM ziralni.radni_nalog_gl g
         JOIN ziralni.radni_nalog_po_proizvod p ON p.sifra_naloga = g.sifra_naloga
         LEFT JOIN erp.artikli ap  ON ap.sifra_proizvoda  = p.sifra_proizvoda
         LEFT JOIN erp.artikli asr ON asr.sifra_proizvoda = p.sifra_sirovine
         -- transferna cijena se ne čuva uz RN — uzima se trenutna iz magacina 1
         LEFT JOIN (SELECT sifra_proizvoda, MAX(transferna_cijena) AS transferna_cijena
                      FROM ziralni.radni_nalog_prenos
                     GROUP BY sifra_proizvoda) m1 ON m1.sifra_proizvoda = p.sifra_proizvoda
        WHERE g.datum_naloga >= ? AND g.datum_naloga < DATE_ADD(?, INTERVAL 1 DAY)
        ORDER BY g.sifra_naloga DESC, p.sifra_tabele`,
      [od, doDatuma],
    );

    const nalozi = new Map();
    for (const r of rows) {
      let n = nalozi.get(r.sifra_naloga);
      if (!n) {
        n = {
          sifra_naloga: r.sifra_naloga,
          datum_naloga: r.datum_naloga,
          vreme_naloga: r.vreme_naloga,
          storniran: Number(r.storniran) === 1,
          stavke: new Map(),
        };
        nalozi.set(r.sifra_naloga, n);
      }
      let s = n.stavke.get(r.sifra_tabele);
      if (!s) {
        s = {
          sifra_tabele: r.sifra_tabele,
          sifra_proizvoda: 0,
          naziv_proizvoda: "",
          jm: "",
          kolicina: 0,
          transferna_cijena: 0,
          sirovine: [],
        };
        n.stavke.set(r.sifra_tabele, s);
      }
      if (Number(r.sifra_proizvoda) > 0 && !s.sifra_proizvoda) {
        s.sifra_proizvoda = Number(r.sifra_proizvoda);
        s.naziv_proizvoda = r.naziv_proizvoda ?? "";
        s.jm = r.jm ?? "";
        s.kolicina = Number(r.kolicina_proizvoda) || 0;
        s.transferna_cijena = Number(r.transferna_cijena) || 0;
      }
      if (Number(r.sifra_sirovine) > 0) {
        const kol = Number(r.kolicina_sirovine) || 0;
        const cijena = Number(r.cijena_sirovine) || 0;
        s.sirovine.push({
          sifra_sirovine: Number(r.sifra_sirovine),
          naziv_sirovine: r.naziv_sirovine ?? "",
          jm: r.jm_sirovine ?? "",
          kolicina: kol,
          cijena,
          iznos: kol * cijena,
        });
      }
    }

    const data = Array.from(nalozi.values()).map((n) => {
      const stavke = Array.from(n.stavke.values()).map((s) => {
        const vrijednost = s.sirovine.reduce((sum, x) => sum + x.iznos, 0);
        return {
          ...s,
          vrijednost,
          kostanje: s.kolicina > 0 ? vrijednost / s.kolicina : 0,
          vrijednost_transferna: s.kolicina * s.transferna_cijena,
        };
      });
      return {
        ...n,
        stavke,
        vrijednost: stavke.reduce((sum, s) => sum + s.vrijednost, 0),
        vrijednost_transferna: stavke.reduce((sum, s) => sum + s.vrijednost_transferna, 0),
      };
    });

    return { success: true, data, count: data.length };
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
        `SELECT DISTINCT rp.sifra_proizvoda, g.sifra_naloga, g.vreme_naloga
           FROM ziralni.radni_nalog_po_proizvod rp
           JOIN ziralni.radni_nalog_gl g ON g.sifra_naloga = rp.sifra_naloga
          WHERE rp.sifra_proizvoda IN (?) AND g.storniran = 0
            AND g.vreme_naloga < DATE_ADD(?, INTERVAL 1 DAY)`,
        [proizvodi, doDatuma],
      );
      for (const r of rnRows) {
        const lista = rnPoProizvodu.get(r.sifra_proizvoda) ?? [];
        lista.push({ sifra_naloga: Number(r.sifra_naloga), vreme: r.vreme_naloga });
        rnPoProizvodu.set(r.sifra_proizvoda, lista);
      }
    }

    // datumi su stringovi "yyyy-MM-dd HH:mm:ss" (dateStrings), pa se porede kao tekst
    const brojeviRn = (r) => {
      const od = prethodni.get(r.sifra_tabele) ?? "";
      return (rnPoProizvodu.get(r.sifra_proizvoda) ?? [])
        .filter((x) => x.vreme > od && x.vreme <= r.datum_prebacivanja)
        .map((x) => x.sifra_naloga)
        .sort((a, b) => a - b)
        .join(", ");
    };

    const data = rows.map((r) => {
      const kol = Number(r.kolicina_proizvoda) || 0;
      const proizvodna = Number(r.proizvodna_cijena) || 0;
      const transferna = Number(r.transferna_cijena) || 0;
      const vpc = Number(r.vpc) || 0;
      return {
        sifra_tabele: r.sifra_tabele,
        sifra_proizvoda: r.sifra_proizvoda,
        naziv_proizvoda: r.naziv_proizvoda ?? "",
        jm: r.jm ?? "",
        datum_prebacivanja: r.datum_prebacivanja,
        brojevi_rn: brojeviRn(r),
        kolicina: kol,
        proizvodna_cijena: proizvodna,
        transferna_cijena: transferna,
        vpc,
        vrijednost_proizvodna: kol * proizvodna,
        vrijednost_transferna: kol * transferna,
        vrijednost_vpc: kol * vpc,
      };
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
