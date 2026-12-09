// Štampa pregleda prenosa M1 -> M2 (A4 landscape, memorandum), grupisano po RN.
// Štampač je monochrome, pa je sve crno (vidi LagerListaTemplate).
// Brojevi stižu već formatirani iz ProizvodnjaPregledi.tsx.
const PRIMARY = "#000000";

export interface PrenosM1M2PrintStavka {
  naziv: string;
  sifra: string;
  jm: string;
  kolicina: string;
  proizvodnaCijena: string;
  vrijednostProizvodna: string;
  transfernaCijena: string;
  vrijednostTransferna: string;
  vpc: string;
  vrijednostVpc: string;
  razlika: string;
  razlikaVpc: string;
}

export interface PrenosM1M2PrintGrupa {
  datum: string;
  rn: string;
  brojProizvoda: number;
  vrijednostProizvodna: string;
  vrijednostTransferna: string;
  vrijednostVpc: string;
  razlika: string;
  razlikaVpc: string;
  stavke: PrenosM1M2PrintStavka[];
}

interface Props {
  // Period, već formatiran (dd.MM.yyyy.)
  od: string;
  do: string;
  // Opis pretrage — prazno ako je nema.
  filter?: string;
  grupe: PrenosM1M2PrintGrupa[];
  brojPrenosa: number;
  ukupno: {
    proizvodna: string;
    transferna: string;
    vpc: string;
    razlika: string;
    razlikaVpc: string;
  };
}

const KOLONE: { naslov: string; right?: boolean }[] = [
  { naslov: "Datum" },
  { naslov: "RN" },
  { naslov: "Proizvod" },
  { naslov: "JM" },
  { naslov: "Količina", right: true },
  { naslov: "Proizv. cijena", right: true },
  { naslov: "Vrij. proizv.", right: true },
  { naslov: "Transf. cijena", right: true },
  { naslov: "Vrij. transf.", right: true },
  { naslov: "VPC", right: true },
  { naslov: "Vrij. VPC", right: true },
  { naslov: "Razl. T − P", right: true },
  { naslov: "Razl. VPC − T", right: true },
];

export function PrenosM1M2Template({
  od,
  do: doDatuma,
  filter,
  grupe,
  brojPrenosa,
  ukupno,
}: Props) {
  return (
    <div
      style={{
        width: "297mm",
        minHeight: "210mm",
        boxSizing: "border-box",
        fontFamily: "Arial, sans-serif",
        color: "#1a1a1a",
        background: "white",
      }}
    >
      {/* Memorandum (zaglavlje firme) */}
      <img
        src={`${import.meta.env.BASE_URL}foto/MEMORANDUM.jpg`}
        alt="Memorandum"
        style={{
          display: "block",
          width: "calc(100% - 18px)",
          marginTop: "10px",
          marginLeft: "9px",
          marginRight: "9px",
        }}
      />

      <div style={{ padding: "6mm 10mm", boxSizing: "border-box" }}>
        {/* Naslov + period */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            borderBottom: `2px solid ${PRIMARY}`,
            paddingBottom: 6,
            marginBottom: 8,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 15,
                fontWeight: 700,
                textTransform: "uppercase",
              }}
            >
              Prenos M1 → M2
            </div>
            {filter && (
              <div style={{ fontSize: 9, color: "#444", marginTop: 2 }}>
                {filter}
              </div>
            )}
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 11, fontWeight: 700 }}>
              Period: {od} – {doDatuma}
            </div>
            <div style={{ fontSize: 8, color: "#666", marginTop: 2 }}>
              Broj RN grupa: {grupe.length} · Broj prenosa: {brojPrenosa}
            </div>
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: PRIMARY }}>
              {KOLONE.map((k) => (
                <th
                  key={k.naslov}
                  style={{ ...thStyle, textAlign: k.right ? "right" : "left" }}
                >
                  {k.naslov}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grupe.map((g, gi) => (
              <GrupaRedovi key={gi} g={g} />
            ))}
          </tbody>
          {grupe.length > 0 && (
            <tfoot>
              <tr>
                <td style={footStyle}>Ukupno</td>
                <td style={footStyle} />
                <td style={footStyle} />
                <td style={footStyle} />
                <td style={footStyle} />
                <td style={footStyle} />
                <td style={{ ...footStyle, textAlign: "right" }}>
                  {ukupno.proizvodna}
                </td>
                <td style={footStyle} />
                <td style={{ ...footStyle, textAlign: "right" }}>
                  {ukupno.transferna}
                </td>
                <td style={footStyle} />
                <td style={{ ...footStyle, textAlign: "right" }}>
                  {ukupno.vpc}
                </td>
                <td style={{ ...footStyle, textAlign: "right" }}>
                  {ukupno.razlika}
                </td>
                <td style={{ ...footStyle, textAlign: "right" }}>
                  {ukupno.razlikaVpc}
                </td>
              </tr>
            </tfoot>
          )}
        </table>

        {grupe.length === 0 && (
          <div
            style={{
              textAlign: "center",
              color: "#888",
              padding: 30,
              fontSize: 11,
            }}
          >
            Nema prenosa u periodu.
          </div>
        )}
      </div>
    </div>
  );
}

function GrupaRedovi({ g }: { g: PrenosM1M2PrintGrupa }) {
  const desno: React.CSSProperties = { textAlign: "right" };
  return (
    <>
      {/* Red grupe (RN) — sivo, podebljano, linija iznad */}
      <tr>
        <td style={grupaStyle}>{g.datum}</td>
        <td style={{ ...grupaStyle, whiteSpace: "normal" }}>{g.rn}</td>
        <td style={{ ...grupaStyle, fontWeight: 400 }}>
          {g.brojProizvoda} {g.brojProizvoda === 1 ? "proizvod" : "proizvoda"}
        </td>
        <td style={grupaStyle} />
        <td style={grupaStyle} />
        <td style={grupaStyle} />
        <td style={{ ...grupaStyle, ...desno }}>{g.vrijednostProizvodna}</td>
        <td style={grupaStyle} />
        <td style={{ ...grupaStyle, ...desno }}>{g.vrijednostTransferna}</td>
        <td style={grupaStyle} />
        <td style={{ ...grupaStyle, ...desno }}>{g.vrijednostVpc}</td>
        <td style={{ ...grupaStyle, ...desno }}>{g.razlika}</td>
        <td style={{ ...grupaStyle, ...desno }}>{g.razlikaVpc}</td>
      </tr>
      {g.stavke.map((s, i) => (
        <tr key={i}>
          <td style={cellStyle} />
          <td style={cellStyle} />
          <td style={{ ...cellStyle, whiteSpace: "normal", fontWeight: 700 }}>
            {s.naziv}
            <span style={{ fontWeight: 400, color: "#666", marginLeft: 4 }}>
              {s.sifra}
            </span>
          </td>
          <td style={cellStyle}>{s.jm}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.kolicina}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.proizvodnaCijena}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.vrijednostProizvodna}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.transfernaCijena}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.vrijednostTransferna}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.vpc}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.vrijednostVpc}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.razlika}</td>
          <td style={{ ...cellStyle, ...desno }}>{s.razlikaVpc}</td>
        </tr>
      ))}
    </>
  );
}

const thStyle: React.CSSProperties = {
  color: "white",
  fontWeight: 600,
  fontSize: 8,
  padding: "4px 4px",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
  whiteSpace: "nowrap",
};

const cellStyle: React.CSSProperties = {
  padding: "2px 4px",
  fontSize: 8.5,
  borderBottom: "1px solid #dddddd",
  verticalAlign: "middle",
  whiteSpace: "nowrap",
};

const grupaStyle: React.CSSProperties = {
  ...cellStyle,
  padding: "3px 4px",
  fontSize: 9,
  fontWeight: 700,
  background: "#e5e5e5",
  borderTop: `1.5px solid ${PRIMARY}`,
  borderBottom: "1px solid #999999",
};

const footStyle: React.CSSProperties = {
  padding: "4px 4px",
  fontSize: 9,
  fontWeight: 700,
  borderTop: `2px solid ${PRIMARY}`,
  whiteSpace: "nowrap",
};
