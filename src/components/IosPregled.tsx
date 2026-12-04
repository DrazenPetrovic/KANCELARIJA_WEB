import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  FileText,
  Hourglass,
  Loader2,
  Mail,
  MailCheck,
  MailWarning,
  MailX,
  Printer,
  RefreshCcw,
  Replace,
  ScanBarcode,
  Search,
  X,
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";

// Vidi erp.ios_pregled (docs/sql/ios_procedure.sql).
interface IosRed {
  ios_id: number;
  token: string;
  godina: number;
  redni_broj: number;
  partner_id: number;
  naziv: string | null;
  skraceni_naziv: string | null;
  grad: string | null;
  na_dan: string;
  rok_dana: number;
  saldo: number | string;
  status: number;
  status_opis: string;
  datum_kreiranja: string | null;
  datum_zadnje_stampe: string | null;
  operater_stampe: string | null;
  broj_stampanja: number;
  datum_slanja: string | null;
  operater_slanja: string | null;
  datum_povrata: string | null;
  operater_povrata: string | null;
  osporeni_iznos: number | string | null;
  napomena_povrata: string | null;
  zamijenjen_sa_token: string | null;
  rok_istekao: number;
}

// Filter statusa — "rok" je poslan IOS kojem je istekao rok za odgovor.
type FilterStatusa = "svi" | "1" | "2" | "rok" | "3" | "4" | "5" | "6";

const FILTERI: {
  kljuc: FilterStatusa;
  naziv: string;
  boja: string;
  ikona: typeof Printer;
}[] = [
  { kljuc: "svi", naziv: "Svi", boja: PRIMARY, ikona: FileText },
  { kljuc: "1", naziv: "Odštampani", boja: "#6b7280", ikona: Printer },
  { kljuc: "2", naziv: "Poslani", boja: "#2a78d6", ikona: Mail },
  { kljuc: "rok", naziv: "Rok istekao", boja: "#eb6834", ikona: MailWarning },
  { kljuc: "3", naziv: "Vraćeni – saglasni", boja: "#1baf7a", ikona: MailCheck },
  { kljuc: "4", naziv: "Vraćeni – osporeni", boja: "#e34948", ikona: MailX },
  { kljuc: "5", naziv: "Prećutno usaglašeni", boja: "#008300", ikona: Hourglass },
  { kljuc: "6", naziv: "Zamijenjeni", boja: "#9ca3af", ikona: Replace },
];

const BOJA_STATUSA: Record<number, string> = {
  1: "#6b7280",
  2: "#2a78d6",
  3: "#1baf7a",
  4: "#e34948",
  5: "#008300",
  6: "#9ca3af",
};

// Ikonica statusa u prvoj koloni — poslan IOS kojem je istekao rok ima svoju.
const IKONA_STATUSA: Record<number, typeof Printer> = {
  1: Printer, // odštampan
  2: Mail, // poslan (u koverti)
  3: MailCheck, // vraćen — saglasan
  4: MailX, // vraćen — osporen
  5: Hourglass, // prećutno usaglašen
  6: Replace, // zamijenjen
};

function StatusIkona({ r }: { r: IosRed }) {
  const status = Number(r.status);
  const rok = status === 2 && Number(r.rok_istekao) === 1;
  const Ikona = rok ? MailWarning : (IKONA_STATUSA[status] ?? FileText);
  const boja = rok ? "#eb6834" : (BOJA_STATUSA[status] ?? "#9ca3af");
  return (
    <span
      className="w-8 h-8 rounded-lg flex items-center justify-center"
      style={{ background: `${boja}1f` }}
      title={rok ? `${r.status_opis} — rok istekao` : r.status_opis}
    >
      <Ikona size={17} style={{ color: boja }} />
    </span>
  );
}

function formatIznos(v: number | string | null | undefined) {
  if (v === null || v === undefined || v === "") return "–";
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

const odgovaraFilteru = (r: IosRed, f: FilterStatusa) => {
  if (f === "svi") return true;
  if (f === "rok") return Number(r.status) === 2 && Number(r.rok_istekao) === 1;
  return Number(r.status) === Number(f);
};

async function posaljiAzuriranje(podaci: {
  token: string;
  status: number;
  osporeni_iznos?: number | null;
  napomena?: string | null;
}) {
  const res = await fetch(`${API_URL}/api/ios/azuriranje`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(podaci),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || "Greška pri ažuriranju IOS-a");
  return json.data as IosRed;
}

export function IosPregled() {
  const tekucaGodina = new Date().getFullYear();
  const [godina, setGodina] = useState<string>(String(tekucaGodina));
  const [redovi, setRedovi] = useState<IosRed[]>([]);
  const [loading, setLoading] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterStatusa>("svi");
  const [pretraga, setPretraga] = useState("");

  // Skeniranje
  const [rezim, setRezim] = useState<"slanje" | "povrat">("slanje");
  const [skenirano, setSkenirano] = useState("");
  const [skenUToku, setSkenUToku] = useState(false);
  const [poruka, setPoruka] = useState<{ ok: boolean; tekst: string } | null>(null);
  const skenRef = useRef<HTMLInputElement>(null);

  // Povrat — modal za izbor saglasan / osporen
  const [povrat, setPovrat] = useState<{
    token: string;
    red: IosRed | null;
    osporen: boolean;
    iznos: string;
    napomena: string;
  } | null>(null);

  const ucitaj = () => {
    setLoading(true);
    setGreska(null);
    const q = godina === "sve" ? "" : `?godina=${godina}`;
    fetch(`${API_URL}/api/ios/pregled${q}`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Greška pri učitavanju IOS-a");
        return res.json();
      })
      .then((json) => setRedovi(json.data ?? []))
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    ucitaj();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [godina]);

  useEffect(() => {
    skenRef.current?.focus();
  }, [rezim]);

  const brojPoFilteru = useMemo(() => {
    const m: Record<string, number> = {};
    for (const f of FILTERI) {
      m[f.kljuc] = redovi.filter((r) => odgovaraFilteru(r, f.kljuc)).length;
    }
    return m;
  }, [redovi]);

  const prikazani = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    return redovi.filter(
      (r) =>
        odgovaraFilteru(r, filter) &&
        (!q ||
          r.token.toLowerCase().includes(q) ||
          (r.naziv ?? "").toLowerCase().includes(q) ||
          (r.skraceni_naziv ?? "").toLowerCase().includes(q) ||
          String(r.partner_id).includes(q)),
    );
  }, [redovi, filter, pretraga]);

  const naSkeniranje = async () => {
    const token = skenirano.trim().toUpperCase();
    setSkenirano("");
    if (!token) return;
    setPoruka(null);

    if (rezim === "povrat") {
      const red = redovi.find((r) => r.token === token) ?? null;
      setPovrat({ token, red, osporen: false, iznos: "", napomena: "" });
      return;
    }

    setSkenUToku(true);
    try {
      const r = await posaljiAzuriranje({ token, status: 2 });
      setPoruka({ ok: true, tekst: `${r.token} – ${r.naziv ?? ""}: POSLAN` });
      ucitaj();
    } catch (err) {
      setPoruka({
        ok: false,
        tekst: err instanceof Error ? err.message : "Greška",
      });
    } finally {
      setSkenUToku(false);
      skenRef.current?.focus();
    }
  };

  const potvrdiPovrat = async () => {
    if (!povrat) return;
    const iznos = povrat.iznos.trim().replace(",", ".");
    if (povrat.osporen && iznos && !Number.isFinite(Number(iznos))) {
      setPoruka({ ok: false, tekst: "Neispravan osporeni iznos" });
      return;
    }
    setSkenUToku(true);
    try {
      const r = await posaljiAzuriranje({
        token: povrat.token,
        status: povrat.osporen ? 4 : 3,
        osporeni_iznos: povrat.osporen && iznos ? Number(iznos) : null,
        napomena: povrat.napomena.trim() || null,
      });
      setPoruka({ ok: true, tekst: `${r.token} – ${r.naziv ?? ""}: ${r.status_opis}` });
      setPovrat(null);
      ucitaj();
    } catch (err) {
      setPoruka({
        ok: false,
        tekst: err instanceof Error ? err.message : "Greška",
      });
      setPovrat(null);
    } finally {
      setSkenUToku(false);
      setTimeout(() => skenRef.current?.focus(), 0);
    }
  };

  const precutnoUsaglasen = async (r: IosRed) => {
    setPoruka(null);
    try {
      await posaljiAzuriranje({ token: r.token, status: 5 });
      setPoruka({ ok: true, tekst: `${r.token} – ${r.naziv ?? ""}: PREĆUTNO USAGLAŠEN` });
      ucitaj();
    } catch (err) {
      setPoruka({ ok: false, tekst: err instanceof Error ? err.message : "Greška" });
    }
  };

  return (
    <div className="space-y-4 w-[90%] mx-auto">
      {/* Skeniranje + filteri */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-500 dark:text-[#a99fc2] mb-1">
            Skeniranje
          </label>
          <div className="flex rounded-xl overflow-hidden border-2" style={{ borderColor: PRIMARY }}>
            {(["slanje", "povrat"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setRezim(m)}
                className="px-4 py-1.5 text-sm font-bold uppercase tracking-wide transition-all"
                style={
                  rezim === m
                    ? { background: PRIMARY, color: "white" }
                    : { background: `${PRIMARY}14`, color: PRIMARY }
                }
              >
                {m === "slanje" ? "Slanje" : "Povrat"}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-72">
          {skenUToku ? (
            <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 animate-spin" />
          ) : (
            <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          )}
          <input
            ref={skenRef}
            value={skenirano}
            onChange={(e) => setSkenirano(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void naSkeniranje();
              }
            }}
            disabled={skenUToku}
            placeholder={
              rezim === "slanje"
                ? "Skeniraj IOS koji ide u kovertu..."
                : "Skeniraj vraćeni IOS..."
            }
            className={`pl-9 w-full ${inputKlasa}`}
          />
        </div>

        <div className="ml-auto flex items-end gap-2">
          <select
            value={godina}
            onChange={(e) => setGodina(e.target.value)}
            className={inputKlasa}
          >
            {[0, 1, 2].map((i) => (
              <option key={i} value={String(tekucaGodina - i)}>
                {tekucaGodina - i}
              </option>
            ))}
            <option value="sve">Sve godine</option>
          </select>
          <div className="relative w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              value={pretraga}
              onChange={(e) => setPretraga(e.target.value)}
              placeholder="Kupac ili broj IOS-a..."
              className={`pl-9 w-full ${inputKlasa}`}
            />
          </div>
          <button
            type="button"
            onClick={ucitaj}
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
            style={{ background: PRIMARY }}
          >
            <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
            Osvježi
          </button>
        </div>

        {poruka && (
          <div
            className={`w-full flex items-center gap-2 text-sm font-semibold px-3 py-2 rounded-xl ${
              poruka.ok
                ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400"
                : "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400"
            }`}
          >
            {poruka.ok ? <CheckCircle2 size={16} /> : <X size={16} />}
            {poruka.tekst}
          </div>
        )}
      </div>

      {/* Filter po statusu */}
      <div className="flex flex-wrap gap-2 justify-center">
        {FILTERI.map((f) => {
          const aktivan = filter === f.kljuc;
          return (
            <button
              key={f.kljuc}
              type="button"
              onClick={() => setFilter(f.kljuc)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all"
              style={
                aktivan
                  ? { background: f.boja, borderColor: f.boja, color: "white" }
                  : { background: `${f.boja}14`, borderColor: `${f.boja}80`, color: f.boja }
              }
            >
              <f.ikona size={14} />
              {f.naziv}
              <span
                className="px-1.5 rounded-md text-[10px]"
                style={{ background: aktivan ? "rgba(255,255,255,0.25)" : `${f.boja}26` }}
              >
                {brojPoFilteru[f.kljuc] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tabela */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden w-fit max-w-full mx-auto">
        {loading && (
          <div className="flex items-center justify-center py-16 px-24 gap-3">
            <Loader2 size={22} className="animate-spin" style={{ color: PRIMARY }} />
            <span className="text-sm text-gray-500 dark:text-[#7d7498]">Učitavanje...</span>
          </div>
        )}
        {!loading && greska && (
          <p className="py-16 px-24 text-sm text-red-500 dark:text-red-400">{greska}</p>
        )}
        {!loading && !greska && prikazani.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-16 px-24 text-gray-300 dark:text-[#3a3158]">
            <FileText size={28} />
            <p className="text-sm text-gray-400 dark:text-[#5f5878]">Nema IOS-a za prikaz.</p>
          </div>
        )}
        {!loading && !greska && prikazani.length > 0 && (
          <div className="overflow-x-auto">
            <table className="table-auto text-sm">
              <thead>
                <tr>
                  <TH>{""}</TH>
                  <TH>Broj IOS-a</TH>
                  <TH>Kupac</TH>
                  <TH>Stanje na dan</TH>
                  <TH right>Saldo</TH>
                  <TH>Status</TH>
                  <TH>Štampan</TH>
                  <TH>Poslan</TH>
                  <TH>Vraćen</TH>
                  <TH>Napomena</TH>
                  <TH>{""}</TH>
                </tr>
              </thead>
              <tbody>
                {prikazani.map((r) => {
                  const boja = BOJA_STATUSA[Number(r.status)] ?? "#9ca3af";
                  const rok = Number(r.status) === 2 && Number(r.rok_istekao) === 1;
                  return (
                    <tr
                      key={r.ios_id}
                      className="border-b border-gray-200 dark:border-[#3a3158] hover:bg-purple-50/60 dark:hover:bg-[#271f40]/50 [&>td]:px-3 [&>td]:py-1.5"
                    >
                      <td className="!pr-0">
                        <StatusIkona r={r} />
                      </td>
                      <td className="whitespace-nowrap font-mono font-semibold text-gray-800 dark:text-[#ede9f6]">
                        {r.token}
                      </td>
                      <td className="text-gray-700 dark:text-[#c5bfd8]">
                        {r.naziv ?? "–"}
                        <span className="ml-2 text-[10px] text-gray-400 dark:text-[#5f5878]">
                          {r.partner_id}
                          {r.grad ? ` · ${r.grad}` : ""}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-gray-600 dark:text-[#c5bfd8]">
                        {formatDatum(r.na_dan)}
                      </td>
                      <td
                        className="whitespace-nowrap text-right font-bold"
                        style={{ color: PRIMARY }}
                      >
                        {formatIznos(r.saldo)}
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className="px-2 py-0.5 rounded-full text-[9px] font-bold"
                          style={{ background: `${boja}1f`, color: boja }}
                        >
                          {r.status_opis}
                        </span>
                        {rok && (
                          <span
                            className="ml-1 px-2 py-0.5 rounded-full text-[9px] font-bold"
                            style={{ background: "#eb68341f", color: "#eb6834" }}
                          >
                            ROK ISTEKAO
                          </span>
                        )}
                        {Number(r.status) === 6 && r.zamijenjen_sa_token && (
                          <span className="ml-1 text-[10px] text-gray-400 dark:text-[#5f5878]">
                            → {r.zamijenjen_sa_token}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-gray-600 dark:text-[#c5bfd8]">
                        {formatDatum(r.datum_zadnje_stampe ?? r.datum_kreiranja)}
                        {Number(r.broj_stampanja) > 1 && (
                          <span className="ml-1 text-[10px] text-gray-400 dark:text-[#5f5878]">
                            ×{r.broj_stampanja}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-gray-600 dark:text-[#c5bfd8]">
                        {formatDatum(r.datum_slanja)}
                      </td>
                      <td className="whitespace-nowrap text-gray-600 dark:text-[#c5bfd8]">
                        {formatDatum(r.datum_povrata)}
                      </td>
                      <td className="text-gray-500 dark:text-[#a99fc2] max-w-[260px]">
                        {Number(r.status) === 4 && r.osporeni_iznos != null && (
                          <span className="font-semibold text-red-500 dark:text-red-400">
                            Osporeno: {formatIznos(r.osporeni_iznos)}
                            {r.napomena_povrata ? " · " : ""}
                          </span>
                        )}
                        {r.napomena_povrata ?? ""}
                      </td>
                      <td className="whitespace-nowrap">
                        {rok && (
                          <button
                            type="button"
                            onClick={() => void precutnoUsaglasen(r)}
                            className="text-[11px] font-semibold px-2 py-1 rounded-lg"
                            style={{ background: "#0083001f", color: "#008300" }}
                            title="Rok je istekao bez odgovora kupca"
                          >
                            Prećutno usaglašen
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Povrat — saglasan / osporen */}
      {povrat && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPovrat(null);
          }}
        >
          <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[460px] max-w-[92vw] overflow-hidden">
            <div
              className="px-6 py-4 flex items-center justify-between text-white"
              style={{ background: PRIMARY }}
            >
              <span className="font-bold">Povrat IOS-a {povrat.token}</span>
              <button type="button" onClick={() => setPovrat(null)} className="text-white/80 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {povrat.red ? (
                <div className="rounded-xl border border-gray-100 dark:border-[#2d2648] p-3 text-sm space-y-0.5">
                  <div className="font-semibold text-gray-800 dark:text-[#ede9f6]">
                    {povrat.red.naziv}
                  </div>
                  <div className="text-xs text-gray-500 dark:text-[#a99fc2]">
                    Stanje na dan {formatDatum(povrat.red.na_dan)} · saldo{" "}
                    <b style={{ color: PRIMARY }}>{formatIznos(povrat.red.saldo)}</b>
                  </div>
                  <div className="text-xs text-gray-400 dark:text-[#5f5878]">
                    Status: {povrat.red.status_opis} · poslan {formatDatum(povrat.red.datum_slanja)}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-gray-500 dark:text-[#a99fc2]">
                  IOS nije u trenutnoj listi (druga godina?) — status se svejedno
                  ažurira po broju.
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                {[false, true].map((osp) => (
                  <button
                    key={String(osp)}
                    type="button"
                    onClick={() => setPovrat({ ...povrat, osporen: osp })}
                    className="px-3 py-2.5 rounded-xl text-sm font-bold border-2 transition-all"
                    style={
                      povrat.osporen === osp
                        ? {
                            background: osp ? "#e34948" : "#1baf7a",
                            borderColor: osp ? "#e34948" : "#1baf7a",
                            color: "white",
                          }
                        : {
                            borderColor: osp ? "#e3494880" : "#1baf7a80",
                            color: osp ? "#e34948" : "#1baf7a",
                          }
                    }
                  >
                    {osp ? "Osporen" : "Saglasan"}
                  </button>
                ))}
              </div>

              {povrat.osporen && (
                <div>
                  <label className="block text-xs font-semibold text-gray-500 dark:text-[#a99fc2] mb-1">
                    Osporeni iznos (KM)
                  </label>
                  <input
                    value={povrat.iznos}
                    onChange={(e) => setPovrat({ ...povrat, iznos: e.target.value })}
                    placeholder="prazno = osporeno u cjelini"
                    className={`w-full text-right ${inputKlasa}`}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-500 dark:text-[#a99fc2] mb-1">
                  Napomena
                </label>
                <textarea
                  value={povrat.napomena}
                  onChange={(e) => setPovrat({ ...povrat, napomena: e.target.value })}
                  rows={2}
                  maxLength={500}
                  className={`w-full ${inputKlasa}`}
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPovrat(null)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-gray-500 dark:text-[#7d7498] border border-gray-200 dark:border-[#3a3158]"
                >
                  Odustani
                </button>
                <button
                  type="button"
                  onClick={() => void potvrdiPovrat()}
                  disabled={skenUToku}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
                  style={{ background: PRIMARY }}
                >
                  {skenUToku && <Loader2 size={14} className="animate-spin" />}
                  Potvrdi povrat
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
