import * as MagaciniService from "../services/magacini.service.js";

export const getLager = async (req, res) => {
  try {
    const magacin = Number(req.params.magacin);
    if (![1, 2, 3].includes(magacin)) {
      return res
        .status(400)
        .json({ success: false, error: "Magacin mora biti 1, 2 ili 3" });
    }
    const data = await MagaciniService.getLager(magacin);
    return res.json({ success: true, data, count: data.length });
  } catch (error) {
    console.error("Lager magacina error:", error);
    return res
      .status(500)
      .json({ success: false, error: "Greška pri učitavanju lagera magacina" });
  }
};

export const getPrenosi23 = async (req, res) => {
  try {
    const { datumOd, datumDo } = req.query;
    if (!datumOd || !datumDo) {
      return res.status(400).json({
        success: false,
        error: "Parametri 'datumOd' i 'datumDo' su obavezni",
      });
    }
    const data = await MagaciniService.getPrenosi23(datumOd, datumDo);
    return res.json({ success: true, data, count: data.length });
  } catch (error) {
    console.error("Prenosi M2-M3 error:", error);
    return res
      .status(500)
      .json({ success: false, error: "Greška pri učitavanju prenosa" });
  }
};
