// Izbor godine za izvještaje.
//
// Tekuća godina je u bazi `ziralni`. Ranije godine su u `ziralni_<godina>`, a
// izvještaji za njih su kopije procedura sa nastavkom _<godina> (npr.
// erp.kuf_pregled_2026) — vidi MYSQL_BAZE/arhivske_procedure_2026.sql.
//
// Pri prelazu u novu godinu: napraviti kopije procedura za godinu koja se
// zatvara, pa je dodati ovdje i u src/utils/godina.ts.
export const ARHIVSKE_GODINE = [2026];
export const TEKUCA_GODINA = Math.max(...ARHIVSKE_GODINE) + 1;

// Middleware: ?godina=2026 -> req.arhivskaGodina = 2026; bez parametra ili za
// tekuću godinu -> null. Propušta samo godine sa spiska, jer se godina ugrađuje
// u naziv procedure i baze.
export const citajGodinu = (req, res, next) => {
  const { godina } = req.query;
  if (godina === undefined || godina === String(TEKUCA_GODINA)) {
    req.arhivskaGodina = null;
    return next();
  }
  const arhivska = ARHIVSKE_GODINE.find((g) => String(g) === godina);
  if (!arhivska) {
    return res.status(400).json({
      success: false,
      message: "Nema podataka za izabranu godinu",
      error: "Nema podataka za izabranu godinu",
    });
  }
  req.arhivskaGodina = arhivska;
  return next();
};

export const procedura = (naziv, arhivskaGodina) =>
  arhivskaGodina ? `${naziv}_${arhivskaGodina}` : naziv;

export const bazaZiralni = (arhivskaGodina) =>
  arhivskaGodina ? `ziralni_${arhivskaGodina}` : "ziralni";
