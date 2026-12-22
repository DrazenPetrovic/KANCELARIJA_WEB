import { withConnection } from "./db.service.js";

// erp.ruc_po_racunima_pregled(p_od, p_do, p_po_vrsti) vraća dva result seta:
//   [0] redovi RUC-a po računima
//   [1] jedan red sa brojem računa po vrstama
export const getRucPoRacunima = async (datumOd, datumDo, poVrsti) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.ruc_po_racunima_pregled(?, ?, ?)",
      [datumOd, datumDo, poVrsti ? 1 : 0],
    );
    const redovi = Array.isArray(rows?.[0]) ? rows[0] : [];
    const brojevi =
      Array.isArray(rows?.[1]) && rows[1].length > 0 ? rows[1][0] : null;
    return { redovi, brojevi };
  });
};

// erp.ruc_po_proizvodima_pregled(p_od, p_do) — redovi po magacinu (1/2),
// periodu (0 = izabrani, 1 = godinu ranije, 2 = dvije ranije) i proizvodu.
export const getRucPoProizvodima = async (datumOd, datumDo) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.ruc_po_proizvodima_pregled(?, ?)",
      [datumOd, datumDo],
    );
    return Array.isArray(rows?.[0]) ? rows[0] : [];
  });
};

// erp.ruc_kretanje_proizvoda(p_sifra_proizvoda, p_od, p_do) — količina jednog
// proizvoda po kupcu, za izabrani period i isti period 1 i 2 godine ranije.
// Očekivane kolone: magacin, period, sifra_partnera, naziv_partnera, jm,
// kolicina, nabavna_vrednost, prodajna_vrednost, ruc.
export const getKretanjeProizvoda = async (sifraProizvoda, datumOd, datumDo) => {
  return withConnection(async (connection) => {
    const [rows] = await connection.query(
      "CALL erp.ruc_kretanje_proizvoda(?, ?, ?)",
      [sifraProizvoda, datumOd, datumDo],
    );
    return Array.isArray(rows?.[0]) ? rows[0] : [];
  });
};
