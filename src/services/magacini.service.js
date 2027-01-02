import { withConnection } from "./db.service.js";

// Magacini: 1 = proizvodnja, 2 = veleprodaja, 3 = maloprodaja.

// Trenutno stanje magacina. Vidi erp.magacin_lager_pregled.
export const getLager = async (magacin) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.magacin_lager_pregled(?)",
      [magacin],
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};

// Automatski prenosi M2 → M3 (MP računi) i povrati (storno) u periodu.
// Vidi erp.magacin_prenosi_2_3_pregled.
export const getPrenosi23 = async (datumOd, datumDo) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      "CALL erp.magacin_prenosi_2_3_pregled(?, ?)",
      [datumOd, datumDo],
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};
