import * as KarticeService from "../services/kartice.service.js";
import * as ArtikliService from "../services/artikli.service.js";

export const getKarticaPartnera = async (req, res) => {
  try {
    const data = await KarticeService.getKarticaPartnera(req.params.id);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Pregled kartice partnera error:", error);
    return res.status(500).json({ success: false, error: "Greška pri učitavanju kartice partnera" });
  }
};

export const promjenaVrsteUplate = async (req, res) => {
  const { sifraUplate, vrstaUplate } = req.body ?? {};
  if (sifraUplate == null || vrstaUplate == null) {
    return res.status(400).json({ success: false, error: "Uplata i vrsta uplate su obavezni" });
  }
  try {
    const data = await KarticeService.promjenaVrsteUplate({ sifraUplate, vrstaUplate });
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Promjena vrste uplate error:", error);
    return res.status(500).json({ success: false, error: error.message || "Greška pri promjeni vrste uplate" });
  }
};

export const getIosPartnera = async (req, res) => {
  try {
    const partnerId = Number(req.params.id);
    if (!Number.isInteger(partnerId) || partnerId <= 0) {
      return res.status(400).json({ success: false, error: "Neispravna šifra partnera" });
    }
    const naDan = String(req.query.naDan ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(naDan)) {
      return res.status(400).json({ success: false, error: "Neispravan datum stanja" });
    }
    const data = await KarticeService.getIosPartnera(partnerId, naDan);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("IOS partnera error:", error);
    return res.status(500).json({ success: false, error: "Greška pri učitavanju IOS-a" });
  }
};

export const getKarticaProizvoda =async (req, res) => {
  try {
    const data = await ArtikliService.getKarticaProizvoda(req.params.id);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Pregled kartice proizvoda error:", error);
    return res.status(500).json({ success: false, error: "Greška pri učitavanju kartice proizvoda" });
  }
};
