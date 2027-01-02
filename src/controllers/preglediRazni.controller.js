import * as PreglediRazniService from "../services/preglediRazni.service.js";

export const getKif = async (req, res) => {
  try {
    const data = await PreglediRazniService.getKif(req.arhivskaGodina);
    return res.json({ success: true, data, count: data.length });
  } catch (error) {
    console.error("Pregled KIF error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju KIF-a",
    });
  }
};

export const getKuf = async (req, res) => {
  try {
    const data = await PreglediRazniService.getKuf(req.arhivskaGodina);
    return res.json({ success: true, data, count: data.length });
  } catch (error) {
    console.error("Pregled KUF error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju KUF-a",
    });
  }
};
