// Godine koje se mogu birati na izvještajima. Mora se poklapati sa
// src/config/godine.js (server) — nova godina se dodaje na oba mjesta.
export const ARHIVSKE_GODINE = [2026];
export const TEKUCA_GODINA = Math.max(...ARHIVSKE_GODINE) + 1;
export const GODINE = [TEKUCA_GODINA, ...ARHIVSKE_GODINE];

const iso = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Početni period izvještaja: tekući mjesec do danas, a za arhivsku godinu
// decembar te godine.
export const pocetniPeriod = (godina: number): { od: string; do: string } => {
  if (godina !== TEKUCA_GODINA) {
    return { od: `${godina}-12-01`, do: `${godina}-12-31` };
  }
  const d = new Date();
  return { od: iso(new Date(d.getFullYear(), d.getMonth(), 1)), do: iso(d) };
};
