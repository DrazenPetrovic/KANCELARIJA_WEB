import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { pdfIzElementa } from "../utils/pdfIzElementa";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  FileText,
  Loader2,
  MapPin,
  Plus,
  Printer,
  Zap,
  RefreshCcw,
  Search,
  TrendingDown,
  TrendingUp,
  User,
  Users,
  X,
} from "lucide-react";
import { usePrint } from "../context/PrintContext";
import { IosTemplate } from "../print/templates/IosTemplate";
import { getPrintServiceStatus } from "../utils/printService";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";

// Partner za koga se ne vodi kartica (vidi KarticaPartnera.tsx).
const IZOSTAVLJENI_PARTNER_ID = 300;

// Mjesto izdavanja se pamti lokalno — ne mijenja se od IOS-a do IOS-a.
const LS_MJESTO = "ios_mjesto_izdavanja";

interface Partner {
  partner_id: number;
  naziv: string;
  skraceni_naziv: string | null;
  jib: string | null;
  pib: string | null;
  adresa: string | null;
  grad: string | null;
  postanski_broj: string | null;
  drzava: string | null;
}

// Vidi getIosPartnera u kartice.service.js.
interface IosStavka {
  rb: number;
  datum: string;
  valuta: string | null;
  vrsta_prometa: number;
  vrsta_prometa_opis: string;
  opis: string | null;
  duguje: number;
  potrazuje: number;
  saldo: number;
  izvor_id: number | null;
}

interface IosOdgovor {
  na_dan: string;
  ukupno_duguje: number;
  ukupno_potrazuje: number;
  saldo: number;
  stavke: IosStavka[];
}

function formatIznos(v: number | null | undefined) {
  if (v === null || v === undefined) return "–";
  const [cijeliDio, decimalniDio] = Number(v).toFixed(2).split(".");
  const negativan = cijeliDio.startsWith("-");
  const cijeliBezZnaka = negativan ? cijeliDio.slice(1) : cijeliDio;
  const grupisano = cijeliBezZnaka.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${negativan ? "-" : ""}${grupisano}.${decimalniDio} KM`;
}

function formatDatum(v: string | null | undefined) {
  if (!v) return "–";
  const d = new Date(v.replace(" ", "T"));
  if (isNaN(d.getTime())) return v;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}.${mm}.${d.getFullYear()}.`;
}

function danasIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Vrijednost je yyyy-MM-dd, prikaz dd.MM.yyyy; klik bilo gdje otvara kalendar.
function DatumPolje({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const otvoriPicker = () => {
    const input = ref.current;
    if (!input) return;
    if (typeof input.showPicker === "function") input.showPicker();
    else input.focus();
  };
  const [godina, mjesec, dan] = value.split("-");
  return (
    <div className="relative w-36 cursor-pointer" onClick={otvoriPicker}>
      <input
        ref={ref}
        type="date"
        value={value}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
        style={{ color: "transparent" }}
        className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] cursor-pointer"
      />
      <div className="absolute inset-0 flex items-center px-3 text-sm tabular-nums pointer-events-none text-gray-800 dark:text-[#ede9f6]">
        {`${dan}.${mjesec}.${godina}`}
      </div>
    </div>
  );
}

function StatTile({
  icon,
  vrijednost,
  naziv,
  boja,
}: {
  icon: React.ReactNode;
  vrijednost: string;
  naziv: string;
  boja: string;
}) {
  return (
    <div className="flex items-center gap-3 bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm px-4 py-3 flex-1 min-w-[170px]">
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `${boja}1f` }}
      >
        <div style={{ color: boja }}>{icon}</div>
      </div>
      <div className="min-w-0">
        <div className="text-lg font-bold leading-tight text-gray-800 dark:text-[#ede9f6]">
          {vrijednost}
        </div>
        <div className="text-xs text-gray-400 dark:text-[#5f5878] truncate">
          {naziv}
        </div>
      </div>
    </div>
  );
}

const TH = ({ children, right }: { children: React.ReactNode; right?: boolean }) => (
  <th
    className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white ${right ? "text-right" : "text-left"}`}
    style={{ background: PRIMARY }}
  >
    {children}
  </th>
);

const inputKlasa =
  "px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] placeholder:text-gray-400 dark:placeholder:text-[#5f5878]";

const labelKlasa =
  "block text-xs font-semibold text-gray-500 dark:text-[#a99fc2] mb-1";

// Žiralna kartica kupca do datuma stanja (vidi getIosPartnera).
async function ucitajIos(partnerId: number, naDan: string): Promise<IosOdgovor> {
  const res = await fetch(`${API_URL}/api/kartice/ios/${partnerId}?naDan=${naDan}`, {
    credentials: "include",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data) {
    throw new Error(json?.error || json?.message || "Greška pri učitavanju IOS-a");
  }
  return json.data as IosOdgovor;
}

// IOS se prvo upisuje u evidenciju (erp.ios_unos) — dobija se token za
// barkod. Neposlan IOS istog kupca se osvježava i zadržava isti token.
async function upisiIos(
  p: Partner,
  ios: IosOdgovor,
  mjesto: string,
  rokDana: number,
): Promise<string> {
  const res = await fetch(`${API_URL}/api/ios/unos`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      partner_id: p.partner_id,
      na_dan: ios.na_dan,
      mjesto: mjesto.trim() || null,
      rok_dana: rokDana > 0 ? rokDana : 8,
      ukupno_duguje: ios.ukupno_duguje,
      ukupno_potrazuje: ios.ukupno_potrazuje,
      saldo: ios.saldo,
      stavke: ios.stavke,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.data?.token) {
    throw new Error(json?.message || "Greška pri upisu IOS-a");
  }
  return String(json.data.token);
}

function iosZaStampu(
  p: Partner,
  ios: IosOdgovor,
  token: string,
  mjesto: string,
  rokDana: number,
) {
  const saldo = Number(ios.saldo);
  return (
    <IosTemplate
      broj={token}
      naDan={formatDatum(ios.na_dan)}
      datumIzdavanja={formatDatum(danasIso())}
      mjesto={mjesto.trim()}
      rokDana={rokDana > 0 ? rokDana : 8}
      partner={{
        sifra: p.partner_id,
        naziv: p.naziv,
        adresa: p.adresa || "–",
        grad: [p.postanski_broj, p.grad].filter(Boolean).join(" ") || "–",
        jib: p.jib || "–",
        pib: p.pib || "–",
      }}
      stavke={ios.stavke.map((s) => ({
        rb: s.rb,
        datum: formatDatum(s.datum),
        vrsta: s.vrsta_prometa_opis,
        dokument: s.opis ?? "–",
        duguje: s.duguje ? formatIznos(s.duguje) : "",
        potrazuje: s.potrazuje ? formatIznos(s.potrazuje) : "",
        saldo: formatIznos(s.saldo),
      }))}
      ukupnoDuguje={formatIznos(ios.ukupno_duguje)}
      ukupnoPotrazuje={formatIznos(ios.ukupno_potrazuje)}
      saldoIznos={formatIznos(Math.abs(saldo))}
      saldoBroj={formatIznos(saldo).replace(/ KM$/, "")}
      saldoSmjer={
        Math.abs(saldo) < 0.005
          ? "nula"
          : saldo > 0
            ? "kupac-duguje"
            : "mi-dugujemo"
      }
    />
  );
}

// Kad print servis ne radi — IOS se snima kao PDF (folder za preuzimanja
// preglednika, obično Downloads). Isti postupak kao printDirectly, samo
// pdf.save umjesto slanja štampaču.
async function sacuvajPdf(component: React.ReactNode, nazivFajla: string) {
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-10000px";
  container.style.top = "0";
  container.style.width = `${210 * 3.7795}px`;
  container.style.background = "white";
  container.style.pointerEvents = "none";
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    root.render(component);
    await new Promise((resolve) => setTimeout(resolve, 150));
    const pdf = await pdfIzElementa(container, {
      format: "A4",
      orientation: "portrait",
    });
    pdf.save(nazivFajla);
  } finally {
    root.unmount();
    document.body.removeChild(container);
  }
}

const nazivPdfa = (token: string, p: Partner) =>
  `${token} ${p.skraceni_naziv ?? p.naziv}`
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "_") + ".pdf";

// Stanje jednog kupca u brzom IOS-u.
type BrziStatus =
  | { tip: "ceka" }
  | { tip: "radi"; korak: string }
  | { tip: "ok"; token: string; saldo: number; nacin: "stampa" | "pdf" }
  | { tip: "preskocen"; razlog: string }
  | { tip: "greska"; poruka: string };

// Brzi IOS — operater bira više kupaca, a "Zaključi" za svakog redom:
// učita žiralnu karticu → upiše IOS (token) → pošalje na štampač u pozadini.
// Kupci bez ijedne stavke se preskaču. Dok obrada traje modal se ne može
// zatvoriti; greška kod jednog kupca ne prekida ostale.
function BrziIos({
  partneri,
  naDan,
  mjesto,
  rokDana,
  onZatvori,
}: {
  partneri: Partner[];
  naDan: string;
  mjesto: string;
  rokDana: number;
  onZatvori: () => void;
}) {
  const { printDirectly, selectedPrinter } = usePrint();
  const [pretraga, setPretraga] = useState("");
  const [izabrani, setIzabrani] = useState<Partner[]>([]);
  const [statusi, setStatusi] = useState<Record<number, BrziStatus>>({});
  const [radi, setRadi] = useState(false);
  const [zavrseno, setZavrseno] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);
  // Način izrade utvrđen pri pokretanju: štampa (print servis radi) ili PDF.
  const [nacin, setNacin] = useState<"stampa" | "pdf" | null>(null);
  const [trenutni, setTrenutni] = useState<string | null>(null);

  const izabraniIds = useMemo(
    () => new Set(izabrani.map((p) => p.partner_id)),
    [izabrani],
  );

  const ponuda = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    if (!q) return [];
    return partneri
      .filter(
        (p) =>
          !izabraniIds.has(p.partner_id) &&
          (p.naziv?.toLowerCase().includes(q) ||
            p.skraceni_naziv?.toLowerCase().includes(q) ||
            String(p.partner_id).includes(q)),
      )
      .slice(0, 12);
  }, [partneri, pretraga, izabraniIds]);

  const dodaj = (p: Partner) => {
    setIzabrani((prev) => [...prev, p]);
    setPretraga("");
  };

  const ukloni = (id: number) =>
    setIzabrani((prev) => prev.filter((p) => p.partner_id !== id));

  const postavi = (id: number, s: BrziStatus) =>
    setStatusi((prev) => ({ ...prev, [id]: s }));

  const zakljuci = async () => {
    setGreska(null);
    setRadi(true);
    setTrenutni("Provjera print servisa...");

    // Print servis radi → štampa; ne radi (ili nema printera) → PDF.
    let printer = selectedPrinter.trim();
    let nacinRada: "stampa" | "pdf" = "pdf";
    try {
      const st = await getPrintServiceStatus();
      if (st.serviceActive && st.pdfRendererActive) {
        if (!printer) printer = st.defaultPrinter?.trim() || st.printers?.[0] || "";
        if (printer) nacinRada = "stampa";
      }
    } catch {
      nacinRada = "pdf";
    }
    setNacin(nacinRada);

    // printDirectly čeka samo kratko na render — memorandum se učita unaprijed
    // da ne izostane na prvom IOS-u.
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = `${import.meta.env.BASE_URL}foto/MEMORANDUM.jpg`;
    });

    setStatusi(
      Object.fromEntries(izabrani.map((p) => [p.partner_id, { tip: "ceka" }])),
    );

    for (const [i, p] of izabrani.entries()) {
      setTrenutni(`${i + 1} / ${izabrani.length} — ${p.naziv}`);
      try {
        postavi(p.partner_id, { tip: "radi", korak: "Učitavanje kartice..." });
        const ios = await ucitajIos(p.partner_id, naDan);
        if (ios.stavke.length === 0) {
          postavi(p.partner_id, {
            tip: "preskocen",
            razlog: "Nema žiralnih računa ni uplata",
          });
          continue;
        }
        postavi(p.partner_id, { tip: "radi", korak: "Upis u evidenciju..." });
        const token = await upisiIos(p, ios, mjesto, rokDana);
        const dokument = iosZaStampu(p, ios, token, mjesto, rokDana);
        let uradjeno: "stampa" | "pdf" = "pdf";
        if (nacinRada === "stampa") {
          postavi(p.partner_id, { tip: "radi", korak: `${token} — štampa...` });
          try {
            await printDirectly(dokument, {
              printerName: printer,
              format: "A4",
              orientation: "portrait",
              documentType: "ios",
            });
            uradjeno = "stampa";
          } catch {
            // Štampa pala usred obrade — ovaj IOS ide u PDF.
            uradjeno = "pdf";
          }
        }
        if (uradjeno === "pdf") {
          postavi(p.partner_id, { tip: "radi", korak: `${token} — PDF...` });
          await sacuvajPdf(dokument, nazivPdfa(token, p));
        }
        postavi(p.partner_id, {
          tip: "ok",
          token,
          saldo: Number(ios.saldo),
          nacin: uradjeno,
        });
      } catch (err) {
        postavi(p.partner_id, {
          tip: "greska",
          poruka: err instanceof Error ? err.message : "Greška",
        });
      }
    }

    setTrenutni(null);
    setRadi(false);
    setZavrseno(true);
  };

  const brojOk = Object.values(statusi).filter((s) => s.tip === "ok").length;
  const brojObradjenih = Object.values(statusi).filter(
    (s) => s.tip === "ok" || s.tip === "greska" || s.tip === "preskocen",
  ).length;

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !radi) onZatvori();
      }}
    >
      <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[640px] max-w-[94vw] max-h-[88vh] overflow-hidden flex flex-col">
        <div
          className="px-6 py-4 flex items-center justify-between text-white flex-shrink-0"
          style={{ background: PRIMARY }}
        >
          <div className="flex items-center gap-2">
            <Zap size={18} />
            <span className="font-bold">Brzi IOS</span>
            <span className="text-xs text-white/80">
              stanje na dan {formatDatum(naDan)}
            </span>
          </div>
          <button
            type="button"
            onClick={onZatvori}
            disabled={radi}
            title={radi ? "Sačekajte da se obrada završi" : "Zatvori"}
            className="text-white/80 hover:text-white disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-4 space-y-3 overflow-y-auto flex-1 min-h-0">
          {(radi || zavrseno) && (
            <div
              className="rounded-xl border-2 p-4 flex items-center gap-4"
              style={{
                borderColor: zavrseno ? "#1baf7a" : PRIMARY,
                background: zavrseno ? "#1baf7a14" : `${PRIMARY}0f`,
              }}
            >
              {zavrseno ? (
                <CheckCircle2 size={36} className="flex-shrink-0 text-green-600" />
              ) : (
                <Loader2
                  size={36}
                  className="flex-shrink-0 animate-spin"
                  style={{ color: PRIMARY }}
                />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-gray-800 dark:text-[#ede9f6]">
                    {zavrseno ? "Završeno" : "Obrada u toku..."}
                  </span>
                  {nacin && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                      style={
                        nacin === "stampa"
                          ? { background: "#1baf7a26", color: "#1baf7a" }
                          : { background: "#eda10026", color: "#b37a00" }
                      }
                    >
                      {nacin === "stampa"
                        ? "ŠTAMPA"
                        : "PRINT SERVIS NE RADI — PDF U DOWNLOADS"}
                    </span>
                  )}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#a99fc2] truncate mt-0.5">
                  {zavrseno
                    ? `Uspješno ${brojOk} od ${izabrani.length}`
                    : (trenutni ?? "")}
                </div>
                <div className="mt-2 h-2 rounded-full bg-gray-200 dark:bg-[#2d2648] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${izabrani.length ? Math.round((brojObradjenih / izabrani.length) * 100) : 0}%`,
                      background: zavrseno ? "#1baf7a" : PRIMARY,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {!radi && !zavrseno && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                autoFocus
                value={pretraga}
                onChange={(e) => setPretraga(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && ponuda.length > 0) {
                    e.preventDefault();
                    dodaj(ponuda[0]);
                  }
                }}
                placeholder="Pretraži kupca i dodaj (Enter dodaje prvog)..."
                className={`pl-9 w-full ${inputKlasa}`}
              />
              {ponuda.length > 0 && (
                <div className="absolute z-10 top-full left-0 right-0 mt-1 bg-white dark:bg-[#261f38] border border-gray-200 dark:border-[#3a3158] rounded-xl shadow-xl overflow-hidden max-h-64 overflow-y-auto">
                  {ponuda.map((p) => (
                    <button
                      key={p.partner_id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        dodaj(p);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648] border-b border-gray-100 dark:border-[#2d2648] last:border-b-0"
                    >
                      <span className="text-sm font-semibold text-gray-800 dark:text-[#ede9f6] truncate">
                        {p.naziv}
                      </span>
                      <span className="flex items-center gap-1 text-xs font-semibold flex-shrink-0" style={{ color: PRIMARY }}>
                        <Plus size={12} /> Dodaj
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {izabrani.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-gray-300 dark:text-[#3a3158]">
              <Users size={28} />
              <p className="text-sm text-gray-400 dark:text-[#5f5878]">
                Dodajte kupce za koje se pravi IOS.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-gray-100 dark:border-[#2d2648] overflow-hidden">
              {izabrani.map((p, i) => {
                const s = statusi[p.partner_id];
                return (
                  <div
                    key={p.partner_id}
                    className={`flex items-center gap-3 px-3 py-2 text-sm border-b border-gray-100 dark:border-[#2d2648] last:border-b-0 ${
                      s?.tip === "ok"
                        ? "bg-green-50 dark:bg-green-500/10"
                        : s?.tip === "greska"
                          ? "bg-red-50 dark:bg-red-500/10"
                          : s?.tip === "radi"
                            ? "bg-purple-50 dark:bg-[#2d2648]"
                            : ""
                    }`}
                  >
                    <span className="w-6 text-right text-xs text-gray-400 dark:text-[#5f5878]">
                      {i + 1}.
                    </span>
                    <span className="flex-1 min-w-0 truncate font-semibold text-gray-800 dark:text-[#ede9f6]">
                      {p.naziv}
                      <span className="ml-2 text-[10px] font-normal text-gray-400 dark:text-[#5f5878]">
                        {p.partner_id}
                      </span>
                    </span>
                    <span className="flex-shrink-0 text-xs">
                      {!s && !radi && (
                        <button
                          type="button"
                          onClick={() => ukloni(p.partner_id)}
                          className="text-gray-400 hover:text-red-500"
                          title="Ukloni"
                        >
                          <X size={14} />
                        </button>
                      )}
                      {s?.tip === "ceka" && (
                        <span className="text-gray-400 dark:text-[#5f5878]">čeka</span>
                      )}
                      {s?.tip === "radi" && (
                        <span className="flex items-center gap-1.5" style={{ color: PRIMARY }}>
                          <Loader2 size={13} className="animate-spin" />
                          {s.korak}
                        </span>
                      )}
                      {s?.tip === "ok" && (
                        <span className="flex items-center gap-1.5 font-semibold text-green-600 dark:text-green-400">
                          <CheckCircle2 size={14} />
                          OK · {s.token} · {formatIznos(s.saldo)}
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold"
                            style={
                              s.nacin === "stampa"
                                ? { background: "#1baf7a26", color: "#1baf7a" }
                                : { background: "#eda10026", color: "#b37a00" }
                            }
                          >
                            {s.nacin === "stampa" ? "ŠTAMPAN" : "PDF"}
                          </span>
                        </span>
                      )}
                      {s?.tip === "preskocen" && (
                        <span className="text-amber-600 dark:text-amber-400">
                          Preskočen — {s.razlog}
                        </span>
                      )}
                      {s?.tip === "greska" && (
                        <span className="flex items-center gap-1.5 text-red-500 dark:text-red-400">
                          <AlertCircle size={14} />
                          {s.poruka}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {greska && (
            <p className="text-sm text-red-500 dark:text-red-400">{greska}</p>
          )}
        </div>

        <div className="px-6 py-3 border-t border-gray-100 dark:border-[#2d2648] flex items-center justify-between gap-3 flex-shrink-0">
          <span className="text-xs text-gray-500 dark:text-[#a99fc2]">
            {radi || zavrseno
              ? `Obrađeno ${brojObradjenih} / ${izabrani.length} · uspješno ${brojOk}`
              : `Izabrano kupaca: ${izabrani.length}`}
          </span>
          {zavrseno ? (
            <button
              type="button"
              onClick={onZatvori}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-white"
              style={{ background: PRIMARY }}
            >
              Zatvori
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void zakljuci()}
              disabled={radi || izabrani.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: PRIMARY }}
            >
              {radi ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
              {radi ? "Obrada..." : `Zaključi i štampaj (${izabrani.length})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function IosPartnera() {
  const [partneri, setPartneri] = useState<Partner[]>([]);
  const [partneriLoading, setPartneriLoading] = useState(true);
  const [pretraga, setPretraga] = useState("");
  const [pokaziDropdown, setPokaziDropdown] = useState(false);
  const [odabraniPartner, setOdabraniPartner] = useState<Partner | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const [naDan, setNaDan] = useState(danasIso());
  const [stampaUToku, setStampaUToku] = useState(false);
  const [greskaStampe, setGreskaStampe] = useState<string | null>(null);
  const [mjesto, setMjesto] = useState(
    () => localStorage.getItem(LS_MJESTO) ?? "",
  );
  const [rokDana, setRokDana] = useState(8);
  const [brziOtvoren, setBrziOtvoren] = useState(false);

  const [ios, setIos] = useState<IosOdgovor | null>(null);
  const [loading, setLoading] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  const { openPrint } = usePrint();

  useEffect(() => {
    localStorage.setItem(LS_MJESTO, mjesto);
  }, [mjesto]);

  useEffect(() => {
    setPartneriLoading(true);
    fetch(`${API_URL}/api/partneri/lista-sve`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Greška pri učitavanju partnera");
        return res.json();
      })
      .then((json) =>
        setPartneri(
          (json.data ?? json ?? []).filter(
            (p: Partner) => p.partner_id !== IZOSTAVLJENI_PARTNER_ID,
          ),
        ),
      )
      .catch(() => setPartneri([]))
      .finally(() => setPartneriLoading(false));
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setPokaziDropdown(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtrirani = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    const spisak = !q
      ? partneri
      : partneri.filter(
          (p) =>
            p.naziv?.toLowerCase().includes(q) ||
            p.skraceni_naziv?.toLowerCase().includes(q) ||
            String(p.partner_id).includes(q),
        );
    return spisak.slice(0, 30);
  }, [partneri, pretraga]);

  const odaberiPartnera = (p: Partner) => {
    setOdabraniPartner(p);
    setPretraga("");
    setPokaziDropdown(false);
  };

  const ocistiPartnera = () => {
    setOdabraniPartner(null);
    setIos(null);
    setGreska(null);
  };

  const ucitaj = () => {
    if (!odabraniPartner) return;
    setLoading(true);
    setGreska(null);
    fetch(
      `${API_URL}/api/kartice/ios/${odabraniPartner.partner_id}?naDan=${naDan}`,
      { credentials: "include" },
    )
      .then((res) => {
        if (!res.ok) throw new Error("Greška pri učitavanju IOS-a");
        return res.json();
      })
      .then((json) => setIos(json.data ?? null))
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (odabraniPartner) ucitaj();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [odabraniPartner, naDan]);

  const stampaj = async () => {
    if (!odabraniPartner || !ios) return;
    const p = odabraniPartner;
    setGreskaStampe(null);
    setStampaUToku(true);
    let token: string;
    try {
      token = await upisiIos(p, ios, mjesto, rokDana);
    } catch (err) {
      setGreskaStampe(err instanceof Error ? err.message : "Greška pri upisu IOS-a");
      setStampaUToku(false);
      return;
    }
    setStampaUToku(false);
    openPrint({
      title: `${token} ${p.skraceni_naziv ?? p.naziv}`,
      orientation: "portrait",
      format: "A4",
      component: iosZaStampu(p, ios, token, mjesto, rokDana),
    });
  };

  return (
    <div className="space-y-4 w-[90%] mx-auto">
      {/* Parametri */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-80">
          <label className={labelKlasa}>Kupac</label>
          <div ref={searchRef} className="relative">
            {partneriLoading ? (
              <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 animate-spin" />
            ) : (
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            )}
            <input
              value={
                odabraniPartner
                  ? (odabraniPartner.skraceni_naziv ?? odabraniPartner.naziv)
                  : pretraga
              }
              onChange={(e) => {
                setOdabraniPartner(null);
                setIos(null);
                setPretraga(e.target.value);
                setPokaziDropdown(true);
              }}
              onFocus={() => {
                if (!odabraniPartner) setPokaziDropdown(true);
              }}
              placeholder={partneriLoading ? "Učitavanje..." : "Pretraži kupca..."}
              disabled={partneriLoading}
              className={`pl-9 pr-8 w-full ${inputKlasa}`}
            />
            {odabraniPartner && (
              <button
                type="button"
                onClick={ocistiPartnera}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-[#c5bfd8]"
              >
                <X size={14} />
              </button>
            )}

            {pokaziDropdown && filtrirani.length > 0 && (
              <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-[#261f38] border border-gray-200 dark:border-[#3a3158] rounded-xl shadow-xl overflow-hidden max-h-72 overflow-y-auto">
                {filtrirani.map((p) => (
                  <button
                    key={p.partner_id}
                    type="button"
                    onMouseDown={() => odaberiPartnera(p)}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648] transition-all border-b border-gray-100 dark:border-[#2d2648] last:border-b-0"
                  >
                    <div className="w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center bg-[#ede8f5] dark:bg-[#312a50]">
                      <User size={13} style={{ color: PRIMARY }} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-gray-800 dark:text-[#ede9f6] truncate">
                        {p.naziv}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-[#7d7498] flex items-center gap-1">
                        <MapPin size={10} /> ID: {p.partner_id}
                        {p.skraceni_naziv ? ` · ${p.skraceni_naziv}` : ""}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
            {pokaziDropdown && filtrirani.length === 0 && !partneriLoading && (
              <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-[#261f38] border border-gray-200 dark:border-[#3a3158] rounded-xl shadow-xl px-4 py-3 text-sm text-gray-500 dark:text-[#7d7498]">
                {pretraga.trim()
                  ? `Nema rezultata za „${pretraga}"`
                  : "Nema dostupnih partnera."}
              </div>
            )}
          </div>
        </div>

        <div>
          <label className={labelKlasa}>Stanje na dan</label>
          <DatumPolje value={naDan} onChange={setNaDan} />
        </div>

        <div>
          <label className={labelKlasa}>Mjesto izdavanja</label>
          <input
            value={mjesto}
            onChange={(e) => setMjesto(e.target.value)}
            placeholder="npr. Banja Luka"
            className={`w-40 ${inputKlasa}`}
          />
        </div>

        <div>
          <label className={labelKlasa}>Rok za odgovor (dana)</label>
          <input
            type="number"
            min={1}
            value={rokDana}
            onChange={(e) => setRokDana(Number(e.target.value))}
            className={`w-24 text-right ${inputKlasa}`}
          />
        </div>

        <div className="flex gap-2 ml-auto">
          <button
            type="button"
            onClick={() => setBrziOtvoren(true)}
            disabled={partneriLoading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
            style={{ background: ACCENT }}
            title="IOS za više kupaca odjednom — upis i štampa u pozadini"
          >
            <Zap size={14} />
            Brzi IOS
          </button>
          <button
            type="button"
            onClick={ucitaj}
            disabled={!odabraniPartner || loading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
            style={{ background: PRIMARY }}
          >
            <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
            Prikaži
          </button>
          <button
            type="button"
            onClick={() => void stampaj()}
            disabled={!ios || loading || stampaUToku}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold border-2 transition-all disabled:opacity-50"
            style={{ borderColor: PRIMARY, color: PRIMARY }}
          >
            {stampaUToku ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Printer size={14} />
            )}
            Štampaj IOS
          </button>
        </div>
        {greskaStampe && (
          <p className="w-full text-right text-xs text-red-500 dark:text-red-400">
            {greskaStampe}
          </p>
        )}
      </div>

      {odabraniPartner && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm px-4 py-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-xs">
          <span className="text-base font-bold" style={{ color: PRIMARY }}>
            {odabraniPartner.naziv}
          </span>
          <span className="text-gray-500 dark:text-[#a99fc2]">
            <span className="text-gray-400 dark:text-[#5f5878]">Adresa: </span>
            {odabraniPartner.adresa || "–"},{" "}
            {[odabraniPartner.postanski_broj, odabraniPartner.grad]
              .filter(Boolean)
              .join(" ") || "–"}
          </span>
          <span className="text-gray-500 dark:text-[#a99fc2]">
            <span className="text-gray-400 dark:text-[#5f5878]">JIB: </span>
            {odabraniPartner.jib || "–"}
          </span>
          <span className="text-gray-500 dark:text-[#a99fc2]">
            <span className="text-gray-400 dark:text-[#5f5878]">PIB: </span>
            {odabraniPartner.pib || "–"}
          </span>
        </div>
      )}

      {!odabraniPartner && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20 text-gray-300 dark:text-[#3a3158]">
          <Users size={28} />
          <p className="text-sm text-gray-400 dark:text-[#5f5878]">
            Odaberite kupca za izvod otvorenih stavki (samo žiralni računi i
            uplate sa izvoda).
          </p>
        </div>
      )}

      {odabraniPartner && loading && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex items-center justify-center py-20 gap-3">
          <Loader2 size={22} className="animate-spin" style={{ color: PRIMARY }} />
          <span className="text-sm text-gray-500 dark:text-[#7d7498]">
            Učitavanje...
          </span>
        </div>
      )}

      {odabraniPartner && !loading && greska && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20">
          <p className="text-sm text-red-500 dark:text-red-400">{greska}</p>
          <button
            type="button"
            onClick={ucitaj}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: `${PRIMARY}1f`, color: PRIMARY }}
          >
            Pokušaj ponovo
          </button>
        </div>
      )}

      {odabraniPartner && !loading && !greska && ios && (
        <>
          <div className="flex flex-wrap gap-3">
            <StatTile
              icon={<TrendingUp size={16} />}
              vrijednost={formatIznos(ios.ukupno_duguje)}
              naziv="Duguje (računi + početno stanje)"
              boja="#ef4444"
            />
            <StatTile
              icon={<TrendingDown size={16} />}
              vrijednost={formatIznos(ios.ukupno_potrazuje)}
              naziv="Potražuje (uplate sa izvoda)"
              boja={ACCENT}
            />
            <StatTile
              icon={<CreditCard size={16} />}
              vrijednost={formatIznos(ios.saldo)}
              naziv={`Saldo na dan ${formatDatum(ios.na_dan)}`}
              boja={PRIMARY}
            />
          </div>

          <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden w-fit max-w-full mx-auto">
            {ios.stavke.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-16 px-20 text-gray-300 dark:text-[#3a3158]">
                <FileText size={28} />
                <p className="text-sm text-gray-400 dark:text-[#5f5878]">
                  Nema žiralnih računa ni uplata do izabranog datuma.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-auto text-sm">
                  <thead>
                    <tr>
                      <TH right>Rb</TH>
                      <TH>Datum</TH>
                      <TH>Vrsta</TH>
                      <TH>Dokument / opis</TH>
                      <TH right>Duguje</TH>
                      <TH right>Potražuje</TH>
                      <TH right>Saldo</TH>
                    </tr>
                  </thead>
                  <tbody>
                    {ios.stavke.map((s) => (
                      <tr
                        key={s.rb}
                        className="border-b border-gray-200 dark:border-[#3a3158] hover:bg-purple-50/60 dark:hover:bg-[#271f40]/50 [&>td]:px-3 [&>td]:py-1"
                      >
                        <td className="text-right text-gray-400 dark:text-[#5f5878]">
                          {s.rb}
                        </td>
                        <td className="whitespace-nowrap text-gray-600 dark:text-[#c5bfd8]">
                          {formatDatum(s.datum)}
                        </td>
                        <td className="whitespace-nowrap text-gray-700 dark:text-[#c5bfd8]">
                          {s.vrsta_prometa_opis}
                        </td>
                        <td className="text-gray-500 dark:text-[#a99fc2]">
                          {s.opis ?? "–"}
                        </td>
                        <td className="whitespace-nowrap text-right font-semibold text-red-500 dark:text-red-400">
                          {s.duguje ? formatIznos(s.duguje) : "–"}
                        </td>
                        <td
                          className="whitespace-nowrap text-right font-semibold"
                          style={{ color: ACCENT }}
                        >
                          {s.potrazuje ? formatIznos(s.potrazuje) : "–"}
                        </td>
                        <td
                          className="whitespace-nowrap text-right font-bold"
                          style={{ color: PRIMARY }}
                        >
                          {formatIznos(s.saldo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d] font-bold [&>td]:px-3 [&>td]:py-2">
                      <td colSpan={4} className="text-gray-800 dark:text-[#ede9f6]">
                        Ukupno
                      </td>
                      <td className="text-right whitespace-nowrap text-red-500 dark:text-red-400">
                        {formatIznos(ios.ukupno_duguje)}
                      </td>
                      <td
                        className="text-right whitespace-nowrap"
                        style={{ color: ACCENT }}
                      >
                        {formatIznos(ios.ukupno_potrazuje)}
                      </td>
                      <td
                        className="text-right whitespace-nowrap"
                        style={{ color: PRIMARY }}
                      >
                        {formatIznos(ios.saldo)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {brziOtvoren && (
        <BrziIos
          partneri={partneri}
          naDan={naDan}
          mjesto={mjesto}
          rokDana={rokDana}
          onZatvori={() => setBrziOtvoren(false)}
        />
      )}
    </div>
  );
}
