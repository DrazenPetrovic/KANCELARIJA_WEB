import * as TroskoviService from "../services/troskovi.service.js";

const greska500 = (res, error, poruka) =>
  res.status(500).json({
    success: false,
    error: error?.sqlMessage || error?.message || poruka,
  });

export const getPregledTroskova = async (_req, res) => {
  try {
    const data = await TroskoviService.getPregledTroskova();
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Pregled troškova error:", error);
    return greska500(res, error, "Greška pri učitavanju troškova");
  }
};

export const getOpisiTroska = async (_req, res) => {
  try {
    const data = await TroskoviService.getOpisiTroska();
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Opisi troška error:", error);
    return greska500(res, error, "Greška pri učitavanju opisa troška");
  }
};

export const getKontniPlan = async (_req, res) => {
  try {
    const data = await TroskoviService.getKontniPlan();
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Kontni plan error:", error);
    return greska500(res, error, "Greška pri učitavanju kontnog plana");
  }
};

// Body: { opis_troska, koto_knjizenja }
export const unosOpisaTroska = async (req, res) => {
  try {
    const opis = String(req.body?.opis_troska ?? "").trim();
    const konto = String(req.body?.koto_knjizenja ?? "").trim();
    if (!opis) {
      return res
        .status(400)
        .json({ success: false, error: "Unesite opis troška" });
    }
    if (!/^\d{4,}$/.test(konto)) {
      return res.status(400).json({
        success: false,
        error: "Izaberite konto sa najmanje 4 cifre iz kontnog plana",
      });
    }
    if (opis.length > 100 || konto.length > 20) {
      return res.status(400).json({
        success: false,
        error: "Opis može imati najviše 100, a konto 20 znakova",
      });
    }
    const data = await TroskoviService.unosOpisaTroska({
      opis_troska: opis,
      koto_knjizenja: konto,
    });
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Unos opisa troška error:", error);
    return greska500(res, error, "Greška pri unosu opisa troška");
  }
};

// Body: { podaci_json: "<JSON tekst>" } — vidi pripremiPodatke u
// TroskoviUnos.tsx i erp.kalkulacija_troskovi_unos.
export const unosTroska = async (req, res) => {
  try {
    const jsonTekst = req.body?.podaci_json;
    if (typeof jsonTekst !== "string" || !jsonTekst.trim()) {
      return res
        .status(400)
        .json({ success: false, error: "Nedostaju podaci troška" });
    }
    let p;
    try {
      p = JSON.parse(jsonTekst);
    } catch {
      return res
        .status(400)
        .json({ success: false, error: "Neispravan JSON troška" });
    }
    if (
      !p?.sifra_dobavljaca ||
      !String(p.broj_racuna ?? "").trim() ||
      !p.datum_racuna ||
      !p.sifra_opisa ||
      !(Number(p.ukupno) > 0)
    ) {
      return res.status(400).json({
        success: false,
        error:
          "Nedostaju obavezni podaci (dobavljač, broj računa, datum, opis, iznos)",
      });
    }
    const data = await TroskoviService.unosTroska(jsonTekst);
    return res.json({ success: true, data: data ?? {} });
  } catch (error) {
    console.error("Unos troška error:", error);
    return greska500(res, error, "Greška pri unosu troška");
  }
};
