import { withConnection } from "./db.service.js";
import { procedura } from "../config/godine.js";

export const getTrgovackaKnjigaVeleprodaja = async (
  pocetniDatum,
  krajnjiDatum,
  godina,
) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.execute(
      `CALL ${procedura("erp.trgovacka_knjiga_veleprodaja", godina)}(?, ?)`,
      [pocetniDatum, krajnjiDatum],
    );
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
  });
};
