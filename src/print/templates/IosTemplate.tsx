import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

// Štampa Izvoda otvorenih stavki (IOS) na A4 sa memorandumom — dokument koji
// se dostavlja kupcu na ovjeru radi usaglašavanja potraživanja i obaveza
// (Zakon o računovodstvu i reviziji Republike Srpske). Štampač je monochrome,
// pa je sve crno. Vrijednosti stižu već formatirane iz IosPartnera.tsx.

export interface IosPrintStavka {
  rb: number;
  datum: string;
  vrsta: string;
  dokument: string;
  duguje: string;
  potrazuje: string;
  saldo: string;
}

export interface IosPrintPartner {
  sifra: number;
  naziv: string;
  adresa: string;
  grad: string;
  jib: string;
  pib: string;
}

interface Props {
  broj: string;
  // Datum stanja i datum izdavanja, već formatirani (dd.MM.yyyy.).
  naDan: string;
  datumIzdavanja: string;
  mjesto: string;
  rokDana: number;
  partner: IosPrintPartner;
  stavke: IosPrintStavka[];
  ukupnoDuguje: string;
  ukupnoPotrazuje: string;
  saldoIznos: string;
  // Saldo sa predznakom (duguje − uplaćeno), bez oznake valute — za tekst u dnu.
  saldoBroj: string;
  // Saldo > 0 → kupac nama duguje; < 0 → mi dugujemo kupcu (pretplata).
  saldoSmjer: "kupac-duguje" | "mi-dugujemo" | "nula";
}

export function IosTemplate({
  broj,
  naDan,
  datumIzdavanja,
  mjesto,
  rokDana,
  partner,
  stavke,
  ukupnoDuguje,
  ukupnoPotrazuje,
  saldoIznos,
  saldoBroj,
  saldoSmjer,
}: Props) {
  // "04.12.2026." → "04.12.2026" da ne bude ".." ispred ".god."
  const naDanBezTacke = naDan.replace(/\.$/, "");
  const saldoTekst =
    saldoSmjer === "kupac-duguje"
      ? "Saldo u našu korist (Vaš dug prema nama)"
      : saldoSmjer === "mi-dugujemo"
        ? "Saldo u Vašu korist (naš dug prema Vama)"
        : "Saldo";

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

      <div style={{ padding: "5mm 12mm", boxSizing: "border-box" }}>
        {/* Podaci o dokumentu (lijevo) i kupac (desno — vidi se kroz prozor
            koverte) */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 16,
            marginBottom: 10,
          }}
        >
          <div style={{ fontSize: 10, lineHeight: 1.6 }}>
            {broj && <IosBarkod vrijednost={broj} />}
            {broj && (
              <div>
                Broj: <b>{broj}</b>
              </div>
            )}
            <div>
              Mjesto i datum: <b>{mjesto ? `${mjesto}, ` : ""}{datumIzdavanja}</b>
            </div>
            <div>
              Stanje na dan: <b>{naDan}</b>
            </div>
          </div>
          <div
            style={{
              border: "1px solid #000",
              padding: "6px 10px 8px",
              width: "85mm",
              boxSizing: "border-box",
              fontSize: 10,
              lineHeight: 1.45,
            }}
          >
            <div style={{ fontSize: 8, textTransform: "uppercase", color: "#444" }}>
              Kupac (dužnik)
            </div>
            <div style={{ fontSize: 12, fontWeight: 700 }}>{partner.naziv}</div>
            <div>{partner.adresa}</div>
            <div>{partner.grad}</div>
            <div>
              JIB: {partner.jib} &nbsp;·&nbsp; PIB: {partner.pib}
            </div>
            <div style={{ fontSize: 8, color: "#444" }}>Šifra: {partner.sifra}</div>
          </div>
        </div>

        <div style={{ textAlign: "center", margin: "6px 0 8px" }}>
          <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: "0.04em" }}>
            IZVOD OTVORENIH STAVKI (IOS)
          </div>
          <div style={{ fontSize: 10, marginTop: 2 }}>na dan {naDan}</div>
        </div>

        <p style={{ fontSize: 9.5, lineHeight: 1.5, margin: "0 0 8px", textAlign: "justify" }}>
          U skladu sa Zakonom o računovodstvu i reviziji Republike Srpske, a radi
          usaglašavanja međusobnih potraživanja i obaveza, dostavljamo Vam izvod
          otvorenih stavki iz naših poslovnih knjiga — spisak izdatih faktura
          (bezgotovinski promet) i uplata evidentiranih po izvodima banke, sa
          stanjem na dan {naDan}. Molimo Vas da stanje uporedite sa Vašom
          evidencijom te da nam u roku od {rokDana} dana od prijema vratite jedan
          ovjeren i potpisan primjerak.
        </p>

        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "#000" }}>
              <th style={{ ...thStyle, textAlign: "right", width: 24 }}>Rb</th>
              <th style={thStyle}>Datum</th>
              <th style={thStyle}>Vrsta</th>
              <th style={thStyle}>Dokument / opis</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Duguje</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Potražuje</th>
              <th style={{ ...thStyle, textAlign: "right" }}>Saldo</th>
            </tr>
          </thead>
          <tbody>
            {stavke.map((s) => (
              <tr key={s.rb} data-pdf-red="" style={{ pageBreakInside: "avoid" }}>
                <td style={{ ...cellStyle, textAlign: "right", color: "#555" }}>{s.rb}</td>
                <td style={{ ...cellStyle, whiteSpace: "nowrap" }}>{s.datum}</td>
                <td style={{ ...cellStyle, whiteSpace: "nowrap" }}>{s.vrsta}</td>
                <td style={cellStyle}>{s.dokument}</td>
                <td style={{ ...cellStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                  {s.duguje}
                </td>
                <td style={{ ...cellStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                  {s.potrazuje}
                </td>
                <td
                  style={{
                    ...cellStyle,
                    textAlign: "right",
                    whiteSpace: "nowrap",
                    fontWeight: 700,
                  }}
                >
                  {s.saldo}
                </td>
              </tr>
            ))}
            {stavke.length === 0 && (
              <tr>
                <td colSpan={7} style={{ ...cellStyle, textAlign: "center", color: "#888", padding: 16 }}>
                  Nema stavki do datuma stanja.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr data-pdf-red="">
              <td colSpan={4} style={footStyle}>
                Ukupno
              </td>
              <td style={{ ...footStyle, textAlign: "right" }}>{ukupnoDuguje}</td>
              <td style={{ ...footStyle, textAlign: "right" }}>{ukupnoPotrazuje}</td>
              <td style={{ ...footStyle, textAlign: "right" }}>{saldoIznos}</td>
            </tr>
          </tfoot>
        </table>

        <div
          data-pdf-red=""
          style={{
            marginTop: 10,
            border: "2px solid #000",
            padding: "6px 10px 8px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            pageBreakInside: "avoid",
          }}
        >
          <span style={{ fontSize: 10.5, fontWeight: 700 }}>
            {saldoTekst} na dan {naDan}:
          </span>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{saldoIznos}</span>
        </div>

        {/* Odgovor kupca */}
        <div data-pdf-red="" style={{ marginTop: 14, fontSize: 9.5, lineHeight: 1.6, pageBreakInside: "avoid" }}>
          <div style={{ fontWeight: 700, textTransform: "uppercase", fontSize: 9, marginBottom: 4 }}>
            Odgovor kupca (popunjava kupac)
          </div>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
            <span style={kvadrat} />
            <span>
              Potvrđujemo da je iskazano stanje u skladu sa našom evidencijom i
              <b> saglasni smo</b> sa saldom od {saldoIznos}.
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginTop: 4 }}>
            <span style={kvadrat} />
            <span>
              <b>Osporavamo</b> iskazano stanje. Prema našoj evidenciji saldo
              iznosi ______________________ KM, iz sljedećih razloga:
            </span>
          </div>
          <div style={linija} />
          <div style={linija} />
          <div style={linija} />
        </div>


        {/* Potpisi */}
        <div
          data-pdf-red=""
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: 26,
            fontSize: 9.5,
            pageBreakInside: "avoid",
          }}
        >
          <Potpis naslov="Za povjerioca (izdavalac IOS-a)" />
          <div style={{ alignSelf: "flex-end", fontSize: 9, color: "#444" }}>M.P.</div>
          <Potpis naslov="Za dužnika (kupac)" />
          <div style={{ alignSelf: "flex-end", fontSize: 9, color: "#444" }}>M.P.</div>
        </div>

        {/* Tekst u dnu */}
        <div data-pdf-red="" style={{ marginTop: 18, fontSize: 10, lineHeight: 1.6, pageBreakInside: "avoid" }}>
          <p style={{ margin: 0 }}>
            Vaš račun prema našim poslovnim knjigama na dan{" "}
            <u>{naDanBezTacke}</u>.god. pokazuje SALDO od <u>{saldoBroj}</u> KM,
            i prema našoj knjigovodstvenoj evidenciji sastoji se od gore
            navedenih stavki.
          </p>
          <p style={{ margin: "4px 0 0" }}>
            Ukoliko u roku od {rokDana} dana ne vratite IOS obrazac, smatraćemo
            da nam je stanje usaglašeno.
          </p>
          <p style={{ margin: "10px 0 0" }}>
            <b>NAPOMENA:</b> Osporavam iskazano stanje u cjelini - djelimično za
            iznos ______________________ KM
          </p>
        </div>
      </div>
    </div>
  );
}

// Barkod (Code128) sa tokenom IOS-a — skenira se pri slanju i pri povratu.
// Canvas (kao u RacunA4) jer ga html2canvas pouzdano prenosi u PDF.
function IosBarkod({ vrijednost }: { vrijednost: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    JsBarcode(ref.current, vrijednost, {
      format: "CODE128",
      width: 1.6,
      height: 40,
      displayValue: true,
      fontSize: 11,
      margin: 0,
    });
  }, [vrijednost]);
  return (
    <canvas
      ref={ref}
      style={{ display: "block", marginBottom: 4 }}
    />
  );
}

function Potpis({ naslov }: { naslov: string }) {
  return (
    <div style={{ width: "62mm", textAlign: "center" }}>
      <div style={{ fontWeight: 700, marginBottom: 26 }}>{naslov}</div>
      <div style={{ borderTop: "1px solid #000", paddingTop: 2, fontSize: 8, color: "#444" }}>
        (potpis odgovornog lica)
      </div>
      <div style={{ marginTop: 14, borderTop: "1px solid #000", paddingTop: 2, fontSize: 8, color: "#444" }}>
        (mjesto i datum)
      </div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  color: "white",
  fontWeight: 600,
  fontSize: 8,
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
  fontSize: 8.5,
  borderBottom: "1px solid #dddddd",
  verticalAlign: "middle",
};

const footStyle: React.CSSProperties = {
  padding: "4px 4px 6px",
  fontSize: 9,
  fontWeight: 700,
  borderTop: "2px solid #000",
  whiteSpace: "nowrap",
};

const kvadrat: React.CSSProperties = {
  display: "inline-block",
  width: 10,
  height: 10,
  border: "1px solid #000",
  marginTop: 3,
  flexShrink: 0,
};

const linija: React.CSSProperties = {
  borderBottom: "1px solid #000",
  height: 16,
};
