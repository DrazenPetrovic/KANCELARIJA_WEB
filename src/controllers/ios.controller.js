import * as IosService from "../services/ios.service.js";

const operaterIz = (req) => req.user?.username ?? null;

const posaljiGresku = (res, error, log) => {
  console.error(log, error);
  return res.status(error.korisnicka ? 400 : 500).json({
    success: false,
    message: error.message || "Greška",
  });
};

export const unos = async (req, res) => {
  const b = req.body ?? {};
  const partnerId = Number(b.partner_id);
  if (!Number.isInteger(partnerId) || partnerId <= 0) {
    return res.status(400).json({ success: false, message: "Neispravna šifra partnera" });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.na_dan ?? ""))) {
    return res.status(400).json({ success: false, message: "Neispravan datum stanja" });
  }
  try {
    const data = await IosService.unos(
      {
        partner_id: partnerId,
        na_dan: b.na_dan,
        mjesto: b.mjesto ?? null,
        rok_dana: Number(b.rok_dana) || 8,
        ukupno_duguje: Number(b.ukupno_duguje) || 0,
        ukupno_potrazuje: Number(b.ukupno_potrazuje) || 0,
        saldo: Number(b.saldo) || 0,
        stavke: Array.isArray(b.stavke) ? b.stavke : [],
      },
      operaterIz(req),
    );
    return res.json({ success: true, data });
  } catch (error) {
    return posaljiGresku(res, error, "IOS unos error:");
  }
};

export const pregled = async (req, res) => {
  const godina = req.query.godina ? Number(req.query.godina) : null;
  if (godina !== null && !Number.isInteger(godina)) {
    return res.status(400).json({ success: false, message: "Neispravna godina" });
  }
  try {
    const data = await IosService.pregled(godina);
    return res.json({ success: true, data });
  } catch (error) {
    return posaljiGresku(res, error, "IOS pregled error:");
  }
};

export const azuriranje = async (req, res) => {
  const b = req.body ?? {};
  const token = String(b.token ?? "").trim();
  const status = Number(b.status);
  if (!token) {
    return res.status(400).json({ success: false, message: "Nije unesen barkod IOS-a" });
  }
  if (![2, 3, 4, 5].includes(status)) {
    return res.status(400).json({ success: false, message: "Neispravan status" });
  }
  const osporeni =
    b.osporeni_iznos === null || b.osporeni_iznos === undefined || b.osporeni_iznos === ""
      ? null
      : Number(b.osporeni_iznos);
  try {
    const data = await IosService.azuriranje(
      {
        token,
        status,
        osporeni_iznos: Number.isFinite(osporeni) ? osporeni : null,
        napomena: b.napomena ?? null,
      },
      operaterIz(req),
    );
    return res.json({ success: true, data });
  } catch (error) {
    return posaljiGresku(res, error, "IOS ažuriranje error:");
  }
};
