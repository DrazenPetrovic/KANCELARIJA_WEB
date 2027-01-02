import { withConnection } from "./db.service.js";
import { procedura } from "../config/godine.js";

export const getKif = async (godina) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(`CALL ${procedura("erp.kif", godina)}()`);
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};

export const getKuf = async (godina) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(`CALL ${procedura("erp.kuf_pregled", godina)}()`);
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};
