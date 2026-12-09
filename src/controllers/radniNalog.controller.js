import * as RadniNalogService from "../services/radniNalog.service.js";

export const getZatvoreniRadniNalozi = async (_req, res) => {
  try {
    const result = await RadniNalogService.getZatvoreniRadniNalozi();
    return res.json(result);
  } catch (error) {
    console.error("getZatvoreniRadniNalozi error:", error);
    return res.status(500).json({
      success: false,
      message: "Greška pri preuzimanju zatvorenih radnih naloga",
    });
  }
};

export const getMagacin1 = async (_req, res) => {
  try {
    return res.json(await RadniNalogService.getMagacin1());
  } catch (error) {
    console.error("getMagacin1 error:", error);
    return res.status(500).json({
      success: false,
      message: "Greška pri preuzimanju magacina 1",
    });
  }
};

export const getMagacin2 = async (_req, res) => {
  try {
    return res.json(await RadniNalogService.getMagacin2());
  } catch (error) {
    console.error("getMagacin2 error:", error);
    return res.status(500).json({
      success: false,
      message: "Greška pri preuzimanju magacina 2",
    });
  }
};

export const getUnosPodaci = async (_req, res) => {
  try {
    return res.json(await RadniNalogService.getUnosPodaci());
  } catch (error) {
    console.error("getUnosPodaci error:", error);
    return res.status(500).json({
      success: false,
      message: "Greška pri preuzimanju sirovina i proizvoda",
    });
  }
};

export const prenosMagacin1Magacin2 = async (req, res) => {
  try {
    const sifra_proizvoda = parseInt(req.body?.sifra_proizvoda);
    const kolicina = Number(req.body?.kolicina);
    const transferna_cijena = Number(req.body?.transferna_cijena);
    const vpc = Number(req.body?.vpc);

    if (
      !Number.isFinite(sifra_proizvoda) ||
      !(kolicina > 0) ||
      !(transferna_cijena > 0) ||
      !(vpc > 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Neispravni podaci za prenos",
      });
    }

    const result = await RadniNalogService.prenosMagacin1Magacin2({
      sifra_proizvoda,
      kolicina,
      transferna_cijena,
      vpc,
    });
    return res.json(result);
  } catch (error) {
    console.error("prenosMagacin1Magacin2 error:", error);
    // Greške iz procedure (SIGNAL SQLSTATE '45000') vraćamo operateru kako jesu.
    if (error?.sqlState === "45000") {
      return res.status(400).json({ success: false, message: error.sqlMessage });
    }
    return res.status(500).json({
      success: false,
      message: "Greška pri prenosu proizvoda",
    });
  }
};

export const unosMagacin1 = async (req, res) => {
  try {
    const stavkeUlaz = Array.isArray(req.body?.stavke) ? req.body.stavke : [];
    const stavke = stavkeUlaz.map((s) => ({
      sifra_proizvoda: parseInt(s?.sifra_proizvoda),
      kolicina: Number(s?.kolicina),
      sirovine: (Array.isArray(s?.sirovine) ? s.sirovine : []).map((x) => ({
        sifra_sirovine: parseInt(x?.sifra_sirovine),
        kolicina: Number(x?.kolicina),
      })),
    }));
    const nalozi_proizvodnje = (
      Array.isArray(req.body?.nalozi_proizvodnje) ? req.body.nalozi_proizvodnje : []
    )
      .map((n) => parseInt(n))
      .filter((n) => Number.isFinite(n) && n > 0);

    const ispravno =
      stavke.length > 0 &&
      stavke.every(
        (s) =>
          Number.isFinite(s.sifra_proizvoda) &&
          s.kolicina > 0 &&
          s.sirovine.length > 0 &&
          s.sirovine.every((x) => Number.isFinite(x.sifra_sirovine) && x.kolicina > 0),
      );
    if (!ispravno) {
      return res.status(400).json({
        success: false,
        message: "Neispravni podaci za unos u magacin 1",
      });
    }

    const result = await RadniNalogService.unosMagacin1({ nalozi_proizvodnje, stavke });
    return res.json(result);
  } catch (error) {
    console.error("unosMagacin1 error:", error);
    if (error?.sqlState === "45000") {
      return res.status(400).json({ success: false, message: error.sqlMessage });
    }
    return res.status(500).json({
      success: false,
      message: "Greška pri unosu u magacin 1",
    });
  }
};

// Period za preglede: ?od=yyyy-MM-dd&do=yyyy-MM-dd
const jeDatum = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export const getPregledRnM1 = async (req, res) => {
  try {
    const { od, do: doDatuma } = req.query;
    if (!jeDatum(od) || !jeDatum(doDatuma)) {
      return res.status(400).json({ success: false, message: "Neispravan period" });
    }
    return res.json(await RadniNalogService.getPregledRnM1(od, doDatuma));
  } catch (error) {
    console.error("getPregledRnM1 error:", error);
    return res.status(500).json({
      success: false,
      message: "Greška pri preuzimanju pregleda RN → M1",
    });
  }
};

export const getPregledM1M2 = async (req, res) => {
  try {
    const { od, do: doDatuma } = req.query;
    if (!jeDatum(od) || !jeDatum(doDatuma)) {
      return res.status(400).json({ success: false, message: "Neispravan period" });
    }
    return res.json(await RadniNalogService.getPregledM1M2(od, doDatuma));
  } catch (error) {
    console.error("getPregledM1M2 error:", error);
    return res.status(500).json({
      success: false,
      message: "Greška pri preuzimanju pregleda M1 → M2",
    });
  }
};

export const getZatvoreniRadniNalogDetalji =async (req, res) => {
  try {
    const sifra = parseInt(req.params.sifra);
    if (!Number.isFinite(sifra)) {
      return res.status(400).json({
        success: false,
        message: "Neispravna šifra radnog naloga",
      });
    }

    const result = await RadniNalogService.getZatvoreniRadniNalogDetalji(sifra);
    return res.json(result);
  } catch (error) {
    console.error("getZatvoreniRadniNalogDetalji error:", error);
    return res.status(500).json({
      success: false,
      message: "Greška pri preuzimanju detalja radnog naloga",
    });
  }
};
