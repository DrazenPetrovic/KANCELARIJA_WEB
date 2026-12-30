import * as KalkulacijeService from "../services/kalkulacije.service.js";

export const getKalkulacijaPojedinacna = async (req, res) => {
  try {
    const sifraKalkulacije =
      req.query.sifraKalkulacije || req.params.sifraKalkulacije;
    if (!sifraKalkulacije) {
      return res
        .status(400)
        .json({ success: false, error: "Sifra kalkulacije je obavezna" });
    }
    const data = await KalkulacijeService.getKalkulacijaPojedinacna(
      sifraKalkulacije,
    );
    if (!data) {
      return res
        .status(404)
        .json({ success: false, error: "Kalkulacija nije pronađena" });
    }
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Pregled pojedinačne kalkulacije error:", error);
    return res
      .status(500)
      .json({ success: false, error: "Greška pri učitavanju kalkulacije" });
  }
};

export const getKalkulacijeGlavni = async (req, res) => {
  try {
    const data = await KalkulacijeService.getKalkulacijeGlavni();
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Pregled kalkulacija (glavni) error:", error);
    return res
      .status(500)
      .json({ success: false, error: "Greška pri učitavanju kalkulacija" });
  }
};

export const getKalkulacijeZavisniTroskovi = async (req, res) => {
  try {
    const data = await KalkulacijeService.getKalkulacijeZavisniTroskovi();
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Pregled zavisnih troškova error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju zavisnih troškova",
    });
  }
};

export const getZavisanTrosakVrste = async (req, res) => {
  try {
    const data = await KalkulacijeService.getZavisanTrosakVrste();
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Vrste zavisnog troška error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju vrsta zavisnog troška",
    });
  }
};

export const getZadnjaCijenaProizvoda = async (req, res) => {
  try {
    const sifra = Number(req.params.sifraProizvoda);
    if (!Number.isInteger(sifra) || sifra <= 0) {
      return res
        .status(400)
        .json({ success: false, error: "Neispravna šifra proizvoda" });
    }
    const data = await KalkulacijeService.getZadnjaCijenaProizvoda(sifra);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Zadnja cijena proizvoda error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju zadnje cijene proizvoda",
    });
  }
};

// Body: { podaci_json: "<JSON tekst>" } — tekst se šalje proceduri
// nepromijenjen da bi decimale (52.00) ostale kako ih je frontend zapisao.
export const unosKalkulacije = async (req, res) => {
  try {
    const jsonTekst = req.body?.podaci_json;
    if (typeof jsonTekst !== "string" || !jsonTekst.trim()) {
      return res
        .status(400)
        .json({ success: false, error: "Nedostaju podaci kalkulacije" });
    }
    let podaci;
    try {
      podaci = JSON.parse(jsonTekst);
    } catch {
      return res
        .status(400)
        .json({ success: false, error: "Neispravan JSON kalkulacije" });
    }
    if (
      !podaci?.sifra_dobavljaca ||
      !podaci.broj_racuna ||
      !podaci.datum_kalkulacije ||
      !Array.isArray(podaci.stavke) ||
      podaci.stavke.length === 0
    ) {
      return res.status(400).json({
        success: false,
        error:
          "Nedostaju obavezni podaci (dobavljač, broj fakture, datum, stavke)",
      });
    }
    const data = await KalkulacijeService.unosKalkulacije(jsonTekst);

    // KUF broj dodjeljuje procedura iz erp.kuf_brojac (kuf_prvi = KALK,
    // kuf_zadnji = zadnji ZT) i upisuje ga u kalkulacija_gl. Ako ga ne vrati
    // (stara verzija procedure), računa se brojanjem kao ranije. Kalkulacija
    // je tada već snimljena, pa greška ne smije oboriti odgovor.
    let kufBroj = Number(data?.kuf_zadnji ?? data?.kuf_broj) || null;
    let kufGreska = null;
    if (kufBroj === null) {
      try {
        kufBroj = await KalkulacijeService.getKufRedniBroj();
      } catch (error) {
        console.error("Određivanje KUF broja error:", error);
        kufGreska = error?.sqlMessage || "Greška pri određivanju KUF broja";
      }
    }

    return res.json({
      success: true,
      data: { ...(data ?? {}), kuf_broj: kufBroj, kuf_greska: kufGreska },
    });
  } catch (error) {
    console.error("Unos kalkulacije error:", error);
    return res.status(500).json({
      success: false,
      error: error?.sqlMessage || "Greška pri unosu kalkulacije",
    });
  }
};

// Body: { sifra_kalkulacije } — storno cijele KALK kalkulacije.
export const stornoKalkulacije = async (req, res) => {
  try {
    const sifra = Number(req.body?.sifra_kalkulacije);
    if (!Number.isInteger(sifra) || sifra <= 0) {
      return res
        .status(400)
        .json({ success: false, error: "Neispravna šifra kalkulacije" });
    }
    const data = await KalkulacijeService.stornoKalkulacije(sifra);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Storno kalkulacije error:", error);
    return res.status(500).json({
      success: false,
      error: error?.sqlMessage || "Greška pri storniranju kalkulacije",
    });
  }
};

// Body: { podaci_json: "<JSON tekst>" } — storno pojedinačnih stavki; JSON
// isti kao za unos kalkulacije (bez zavisnih troškova).
export const stornoStavkiKalkulacije = async (req, res) => {
  try {
    const jsonTekst = req.body?.podaci_json;
    if (typeof jsonTekst !== "string" || !jsonTekst.trim()) {
      return res
        .status(400)
        .json({ success: false, error: "Nedostaju podaci storna" });
    }
    let podaci;
    try {
      podaci = JSON.parse(jsonTekst);
    } catch {
      return res
        .status(400)
        .json({ success: false, error: "Neispravan JSON storna" });
    }
    if (
      !podaci?.sifra_dobavljaca ||
      !podaci.broj_racuna ||
      !podaci.datum_kalkulacije ||
      !Array.isArray(podaci.stavke) ||
      podaci.stavke.length === 0
    ) {
      return res.status(400).json({
        success: false,
        error:
          "Nedostaju obavezni podaci (dobavljač, broj dokumenta, datum, stavke)",
      });
    }
    const data = await KalkulacijeService.stornoStavkiKalkulacije(jsonTekst);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Storno stavki kalkulacije error:", error);
    return res.status(500).json({
      success: false,
      error: error?.sqlMessage || "Greška pri storniranju stavki",
    });
  }
};

// Body: { sifra_dobavljaca, broj_racuna, datum_kalkulacije, valuta,
// ukupno_km, ukupno_pdv } — iznosi pozitivni, procedura okreće predznak.
export const unosFinancijskogOdobrenja = async (req, res) => {
  try {
    const b = req.body ?? {};
    const jeDatum = (v) =>
      typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
    const podaci = {
      sifra_dobavljaca: Number(b.sifra_dobavljaca),
      broj_racuna: String(b.broj_racuna ?? "").trim(),
      datum_kalkulacije: b.datum_kalkulacije,
      valuta: b.valuta,
      ukupno_km: Number(b.ukupno_km),
      ukupno_pdv: Number(b.ukupno_pdv ?? 0),
    };
    if (
      !Number.isInteger(podaci.sifra_dobavljaca) ||
      podaci.sifra_dobavljaca <= 0 ||
      !podaci.broj_racuna ||
      !jeDatum(podaci.datum_kalkulacije) ||
      !jeDatum(podaci.valuta)
    ) {
      return res.status(400).json({
        success: false,
        error: "Nedostaju obavezni podaci (dobavljač, broj dokumenta, datumi)",
      });
    }
    if (
      !Number.isFinite(podaci.ukupno_km) ||
      podaci.ukupno_km <= 0 ||
      !Number.isFinite(podaci.ukupno_pdv) ||
      podaci.ukupno_pdv < 0
    ) {
      return res
        .status(400)
        .json({ success: false, error: "Neispravan iznos odobrenja" });
    }
    const data = await KalkulacijeService.unosFinancijskogOdobrenja(podaci);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Unos financijskog odobrenja error:", error);
    return res.status(500).json({
      success: false,
      error: error?.sqlMessage || "Greška pri unosu financijskog odobrenja",
    });
  }
};

export const getKalkulacijeStavke = async (req, res) => {
  try {
    const data = await KalkulacijeService.getKalkulacijeStavke();
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Pregled kalkulacija (stavke) error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju stavki kalkulacija",
    });
  }
};
