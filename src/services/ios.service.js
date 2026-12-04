import { withConnection } from "./db.service.js";

// Evidencija IOS-a — vidi docs/sql/ios_procedure.sql.

// Greška iz procedure (SIGNAL SQLSTATE '45000') je poruka za operatera.
const greskaProcedure = (error, podrazumijevano) => {
  const e = new Error(error?.sqlMessage || error?.message || podrazumijevano);
  e.korisnicka = error?.sqlState === "45000";
  return e;
};

const prviRed = (rows) =>
  Array.isArray(rows) && Array.isArray(rows[0]) ? (rows[0][0] ?? null) : null;

// Kreiranje novog ili osvježavanje neposlanog IOS-a partnera — vraća token.
export const unos = async (podaci, operater) => {
  return withConnection(async (connection) => {
    try {
      const [rows] = await connection.query("CALL erp.ios_unos(?)", [
        JSON.stringify({ ...podaci, operater: operater ?? null }),
      ]);
      return prviRed(rows);
    } catch (error) {
      throw greskaProcedure(error, "Greška pri upisu IOS-a");
    }
  });
};

export const pregled = async (godina) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query("CALL erp.ios_pregled(?)", [
      godina ?? null,
    ]);
    return Array.isArray(rows?.[0]) ? rows[0] : [];
  });
};

// Promjena statusa po skeniranom barkodu (tokenu).
export const azuriranje = async (podaci, operater) => {
  return withConnection(async (connection) => {
    try {
      const [rows] = await connection.query("CALL erp.ios_azuriranje(?)", [
        JSON.stringify({ ...podaci, operater: operater ?? null }),
      ]);
      return prviRed(rows);
    } catch (error) {
      throw greskaProcedure(error, "Greška pri ažuriranju IOS-a");
    }
  });
};
