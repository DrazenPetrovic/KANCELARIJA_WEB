import * as RucService from "../services/ruc.service.js";

export const getRucPoRacunima = async (req, res) => {
  try {
    const { datumOd, datumDo, poVrsti } = req.query;
    if (!datumOd || !datumDo) {
      return res.status(400).json({
        success: false,
        error: "Parametri 'datumOd' i 'datumDo' su obavezni",
      });
    }
    const data = await RucService.getRucPoRacunima(
      datumOd,
      datumDo,
      poVrsti === "1" || poVrsti === "true",
    );
    return res.json({ success: true, data });
  } catch (error) {
    console.error("RUC po računima error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju RUC-a po računima",
    });
  }
};

export const getRucPoProizvodima = async (req, res) => {
  try {
    const { datumOd, datumDo } = req.query;
    if (!datumOd || !datumDo) {
      return res.status(400).json({
        success: false,
        error: "Parametri 'datumOd' i 'datumDo' su obavezni",
      });
    }
    const data = await RucService.getRucPoProizvodima(datumOd, datumDo);
    return res.json({ success: true, data });
  } catch (error) {
    console.error("RUC po proizvodima error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju RUC-a po proizvodima",
    });
  }
};

export const getKretanjeProizvoda = async (req, res) => {
  try {
    const { sifra, datumOd, datumDo } = req.query;
    const sifraBroj = Number(sifra);
    if (!sifra || !Number.isInteger(sifraBroj) || !datumOd || !datumDo) {
      return res.status(400).json({
        success: false,
        error: "Parametri 'sifra', 'datumOd' i 'datumDo' su obavezni",
      });
    }
    const data = await RucService.getKretanjeProizvoda(
      sifraBroj,
      datumOd,
      datumDo,
    );
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Kretanje proizvoda error:", error);
    return res.status(500).json({
      success: false,
      error: "Greška pri učitavanju kretanja proizvoda",
    });
  }
};
