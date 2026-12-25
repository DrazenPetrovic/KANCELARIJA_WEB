// Štampa kartice partnera na A4 sa memorandumom. Štampač je monochrome, pa je
// sve crno (vidi SintetikaPartneraTemplate). Vrijednosti stižu već formatirane
// iz KarticaPartnera.tsx. Partner koji je i kupac i dobavljač dobija dvije
// sekcije — prvo kartica kupca, pa kartica dobavljača.
const PRIMARY = "#000000";

export interface KarticaPrintStavka {
  rb: number;
  datum: string;
  vrsta: string;
  // Vrsta uplate (npr. "Uplate kupaca") — ispod vrste prometa, ako postoji.
  podvrsta?: string;
  opis: string;
  // Samo kod dobavljača (kalkulacija / KUF).
  datumFakture?: string;
  referenca: string;
  duguje: string;
  potrazuje: string;
  saldo: string;
}

export interface KarticaPrintSekcija {
  naslov: string;
  jeDobavljac: boolean;
  pocetnoStanje: string;
  zaduzenje: string;
  razduzenje: string;
  saldo: string;
  stavke: KarticaPrintStavka[];
}

export interface KarticaPrintPartner {
  sifra: number;
  naziv: string;
  adresa: string;
  grad: string;
  jib: string;
  pib: string;
}

interface Props {
  partner: KarticaPrintPartner;
  // Datum štampe, već formatiran (dd.MM.yyyy.).
  datum: string;
  sekcije: KarticaPrintSekcija[];
}

export function KarticaPartneraTemplate({ partner, datum, sekcije }: Props) {
  return (
    <div
      style={{
        width: "210mm",
        minHeight: "297mm",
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
        {/* Naslov + datum */}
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
          <div style={{ fontSize: 15, fontWeight: 700, textTransform: "uppercase" }}>
            Kartica partnera
          </div>
          <div style={{ fontSize: 11, fontWeight: 700 }}>Datum: {datum}</div>
        </div>

        {/* Generalije partnera */}
        <div
          style={{
            border: "1px solid #999",
            padding: "5px 8px 7px",
            marginBottom: 10,
            fontSize: 9,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 3 }}>
            {partner.naziv}
            <span style={{ fontSize: 9, fontWeight: 400, marginLeft: 8 }}>
              Šifra: {partner.sifra}
            </span>
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <span>Adresa: {partner.adresa}</span>
            <span>Grad: {partner.grad}</span>
            <span>JIB: {partner.jib}</span>
            <span>PIB: {partner.pib}</span>
          </div>
        </div>

        {sekcije.length === 0 && (
          <div style={{ textAlign: "center", color: "#888", padding: 30, fontSize: 11 }}>
            Partner nema karticu.
          </div>
        )}

        {sekcije.map((s, i) => (
          <Sekcija key={s.naslov} s={s} prva={i === 0} />
        ))}
      </div>
    </div>
  );
}

function Sekcija({ s, prva }: { s: KarticaPrintSekcija; prva: boolean }) {
  const kolone = s.jeDobavljac ? 9 : 8;
  return (
    <div style={{ marginTop: prva ? 0 : 16 }}>
      {/* Naslov sekcije + rekapitulacija */}
      <div
        data-pdf-red
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          borderBottom: `1px solid ${PRIMARY}`,
          paddingBottom: 4,
          marginBottom: 4,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>
          {s.naslov}
        </div>
        <div style={{ display: "flex", gap: 14, fontSize: 8.5 }}>
          <Rekap naziv="Početno stanje" vrijednost={s.pocetnoStanje} />
          <Rekap naziv="Zaduženje" vrijednost={s.zaduzenje} />
          <Rekap naziv="Razduženje" vrijednost={s.razduzenje} />
          <Rekap naziv="Saldo" vrijednost={s.saldo} jako />
        </div>
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr data-pdf-red style={{ background: PRIMARY }}>
            <th style={{ ...thStyle, textAlign: "right", width: 22 }}>Rb</th>
            <th style={thStyle}>{s.jeDobavljac ? "Datum unosa" : "Datum"}</th>
            <th style={thStyle}>{s.jeDobavljac ? "Vrsta" : "Vrsta prometa"}</th>
            <th style={thStyle}>Opis</th>
            {s.jeDobavljac && <th style={thStyle}>Datum fakture</th>}
            <th style={{ ...thStyle, textAlign: "right" }}>Ref.</th>
            <th style={{ ...thStyle, textAlign: "right" }}>Duguje</th>
            <th style={{ ...thStyle, textAlign: "right" }}>Potražuje</th>
            <th style={{ ...thStyle, textAlign: "right" }}>Saldo</th>
          </tr>
        </thead>
        <tbody>
          {s.stavke.length === 0 && (
            <tr>
              <td colSpan={kolone} style={{ ...cellStyle, color: "#888" }}>
                Nema stavki.
              </td>
            </tr>
          )}
          {s.stavke.map((st) => (
            <tr key={st.rb} data-pdf-red>
              <td style={{ ...cellStyle, textAlign: "right", color: "#555" }}>{st.rb}</td>
              <td style={{ ...cellStyle, whiteSpace: "nowrap" }}>{st.datum}</td>
              <td style={cellStyle}>
                {st.vrsta}
                {st.podvrsta && (
                  <div style={{ fontSize: 7, color: "#444" }}>{st.podvrsta}</div>
                )}
              </td>
              <td style={cellStyle}>{st.opis}</td>
              {s.jeDobavljac && (
                <td style={{ ...cellStyle, whiteSpace: "nowrap" }}>{st.datumFakture}</td>
              )}
              <td style={{ ...cellStyle, textAlign: "right", color: "#555" }}>
                {st.referenca}
              </td>
              <td style={{ ...cellStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                {st.duguje}
              </td>
              <td style={{ ...cellStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                {st.potrazuje}
              </td>
              <td
                style={{
                  ...cellStyle,
                  textAlign: "right",
                  whiteSpace: "nowrap",
                  fontWeight: 700,
                }}
              >
                {st.saldo}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Rekap({
  naziv,
  vrijednost,
  jako,
}: {
  naziv: string;
  vrijednost: string;
  jako?: boolean;
}) {
  return (
    <div style={{ textAlign: "right" }}>
      <div style={{ fontSize: 7, color: "#555", textTransform: "uppercase" }}>{naziv}</div>
      <div style={{ fontWeight: jako ? 700 : 600, whiteSpace: "nowrap" }}>{vrijednost}</div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  color: "white",
  fontWeight: 600,
  fontSize: 7.5,
  padding: "4px 4px",
  textAlign: "left",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
  whiteSpace: "nowrap",
};

// Donji padding je veći jer html2canvas iscrtava tekst niže nego browser, pa
// bi linija ispod reda inače dodirivala tekst.
const cellStyle: React.CSSProperties = {
  padding: "2px 4px 5px",
  fontSize: 8,
  borderBottom: "1px solid #dddddd",
  verticalAlign: "top",
};
