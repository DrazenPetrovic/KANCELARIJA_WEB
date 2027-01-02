import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, RefreshCcw, Search } from "lucide-react";
import { pocetniPeriod, TEKUCA_GODINA } from "../utils/godina";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const VISINA_REDA = 34;
const OVERSCAN = 15;
const BROJ_KOLONA = 11;

// Red sa erp.magacin_prenosi_2_3_pregled. Povrat (storno MP računa) ima
// negativnu količinu i vrijednosti.
interface Prenos {
  promet_id: number;
  datum: string;
  povrat: number;
  broj_dokumenta: string | null;
  sifra_proizvoda: number;
  naziv_proizvoda: string | null;
  jm: string | null;
  kolicina: number | string;
  nabavna_cijena: number | string;
  vpc: number | string;
  nabavna_vrijednost: number | string;
  vp_vrijednost: number | string;
}

type Smjer = "sve" | "prenos" | "povrat";

const formatBroj = (v: number | string, decimale = 2) =>
  (Number(v) || 0).toLocaleString("bs-BA", {
    minimumFractionDigits: decimale,
    maximumFractionDigits: decimale,
  });

// "yyyy-MM-dd[ HH:mm:ss]" → "dd.MM.yyyy", bez konverzije zone.
const formatDatumDMY = (v: string) => {
  const [g, m, d] = v.slice(0, 10).split("-");
  return g && m && d ? `${d}.${m}.${g}` : "";
};

const TH = ({
  children,
  right,
}: {
  children: React.ReactNode;
  right?: boolean;
}) => (
  <th
    className={`sticky top-0 z-10 px-3 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white ${right ? "text-right" : "text-left"}`}
    style={{ background: PRIMARY }}
  >
    {children}
  </th>
);

const TD = ({
  children,
  right,
  bold,
  title,
}: {
  children: React.ReactNode;
  right?: boolean;
  bold?: boolean;
  title?: string;
}) => (
  <td
    title={title}
    className={`px-3 truncate ${right ? "text-right" : "text-left"} ${bold ? "font-bold text-gray-800 dark:text-[#ede9f6]" : "text-gray-600 dark:text-[#c5bfd8]"}`}
  >
    {children}
  </td>
);

function DatumPolje({
  naziv,
  vrijednost,
  onChange,
}: {
  naziv: string;
  vrijednost: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const otvori = () => {
    const input = ref.current;
    if (!input) return;
    if (typeof input.showPicker === "function") input.showPicker();
    else input.focus();
  };
  return (
    <div>
      <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
        {naziv}
      </span>
      <div className="relative cursor-pointer" onClick={otvori}>
        <input
          ref={ref}
          type="date"
          value={vrijednost}
          onChange={(e) => onChange(e.target.value)}
          style={{ color: "transparent" }}
          className="px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] cursor-pointer"
        />
        <div className="absolute inset-0 flex items-center px-3 text-sm text-gray-800 dark:text-[#ede9f6] pointer-events-none">
          {formatDatumDMY(vrijednost) || "Izaberite datum"}
        </div>
      </div>
    </div>
  );
}

export function PrenosiMagacin23() {
  const [datumOd, setDatumOd] = useState(() => pocetniPeriod(TEKUCA_GODINA).od);
  const [datumDo, setDatumDo] = useState(() => pocetniPeriod(TEKUCA_GODINA).do);
  const [redovi, setRedovi] = useState<Prenos[]>([]);
  const [loading, setLoading] = useState(true);
  const [greska, setGreska] = useState<string | null>(null);
  const [pretraga, setPretraga] = useState("");
  const [smjer, setSmjer] = useState<Smjer>("sve");

  const ucitaj = async () => {
    if (!datumOd || !datumDo) return;
    setLoading(true);
    setGreska(null);
    try {
      const res = await fetch(
        `${API_URL}/api/magacini/prenosi-2-3?datumOd=${datumOd}&datumDo=${datumDo}`,
        { credentials: "include" },
      );
      if (!res.ok) throw new Error("Greška pri učitavanju prenosa");
      const json = await res.json();
      setRedovi(json.data ?? []);
    } catch (e) {
      setGreska(e instanceof Error ? e.message : "Greška pri učitavanju");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void ucitaj();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtrirani = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    return redovi.filter(
      (r) =>
        (smjer === "sve" || (Number(r.povrat) === 1) === (smjer === "povrat")) &&
        (!q ||
          (r.broj_dokumenta ?? "").toLowerCase().includes(q) ||
          (r.naziv_proizvoda ?? "").toLowerCase().includes(q) ||
          String(r.sifra_proizvoda).includes(q)),
    );
  }, [redovi, pretraga, smjer]);

  const ukupno = useMemo(
    () =>
      filtrirani.reduce(
        (s, r) => ({
          nabavna: s.nabavna + (Number(r.nabavna_vrijednost) || 0),
          vp: s.vp + (Number(r.vp_vrijednost) || 0),
        }),
        { nabavna: 0, vp: 0 },
      ),
    [filtrirani],
  );

  // Virtualizacija (docs/STIL_PREGLEDA.md): crtaju se samo vidljivi redovi.
  const skrolRef = useRef<HTMLDivElement>(null);
  const [skrolTop, setSkrolTop] = useState(0);
  const [visinaOkvira, setVisinaOkvira] = useState(800);

  useEffect(() => {
    const el = skrolRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setVisinaOkvira(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (skrolRef.current) skrolRef.current.scrollTop = 0;
    setSkrolTop(0);
  }, [filtrirani]);

  const od = Math.max(0, Math.floor(skrolTop / VISINA_REDA) - OVERSCAN);
  const doIdx = Math.min(
    filtrirani.length,
    Math.ceil((skrolTop + visinaOkvira) / VISINA_REDA) + OVERSCAN,
  );

  return (
    <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4 space-y-3">
      {/* Filteri */}
      <div className="flex flex-wrap items-end gap-3">
        <DatumPolje naziv="Datum od" vrijednost={datumOd} onChange={setDatumOd} />
        <DatumPolje naziv="Datum do" vrijednost={datumDo} onChange={setDatumDo} />
        <button
          type="button"
          onClick={() => void ucitaj()}
          disabled={loading || !datumOd || !datumDo}
          className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
          style={{ background: PRIMARY }}
        >
          <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
          Prikaži
        </button>
        <select
          value={smjer}
          onChange={(e) => setSmjer(e.target.value as Smjer)}
          className="rounded-xl border border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#1e1a2d] px-3 py-2 text-sm text-gray-700 dark:text-[#ede9f6] outline-none focus:border-[#785E9E]"
        >
          <option value="sve">Svi smjerovi</option>
          <option value="prenos">M2 → M3 (prenos)</option>
          <option value="povrat">M3 → M2 (povrat)</option>
        </select>
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            value={pretraga}
            onChange={(e) => setPretraga(e.target.value)}
            placeholder="Račun, šifra ili naziv..."
            className="w-64 rounded-xl border border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#1e1a2d] pl-9 pr-3 py-2 text-sm text-gray-700 dark:text-[#ede9f6] outline-none focus:border-[#785E9E]"
          />
        </div>
        <span className="ml-auto text-sm text-gray-500 dark:text-[#9e96b8]">
          Stavki: <b>{filtrirani.length}</b> · Nabavna vrijednost:{" "}
          <b className="text-gray-800 dark:text-[#ede9f6]">
            {formatBroj(ukupno.nabavna)}
          </b>{" "}
          · VP vrijednost:{" "}
          <b className="text-gray-800 dark:text-[#ede9f6]">
            {formatBroj(ukupno.vp)}
          </b>
        </span>
      </div>

      {/* Tabela */}
      <div
        ref={skrolRef}
        onScroll={(e) => setSkrolTop(e.currentTarget.scrollTop)}
        className="rounded-xl border border-gray-100 dark:border-[#2d2648] overflow-auto max-h-[calc(100vh-240px)]"
      >
        <table className="w-full min-w-[1180px] table-fixed text-sm">
          <colgroup>
            <col style={{ width: 100 }} />
            <col style={{ width: 95 }} />
            <col style={{ width: 150 }} />
            <col style={{ width: 75 }} />
            <col />
            <col style={{ width: 60 }} />
            <col style={{ width: 100 }} />
            <col style={{ width: 110 }} />
            <col style={{ width: 90 }} />
            <col style={{ width: 125 }} />
            <col style={{ width: 115 }} />
          </colgroup>
          <thead>
            <tr>
              <TH>Datum</TH>
              <TH>Smjer</TH>
              <TH>Račun</TH>
              <TH>Šifra</TH>
              <TH>Naziv</TH>
              <TH>JM</TH>
              <TH right>Količina</TH>
              <TH right>Nab. cijena</TH>
              <TH right>VPC</TH>
              <TH right>Nab. vrijednost</TH>
              <TH right>VP vrijednost</TH>
            </tr>
          </thead>
          <tbody>
            {loading || greska || filtrirani.length === 0 ? (
              <tr>
                <td
                  colSpan={BROJ_KOLONA}
                  className={`px-3 py-8 text-center text-sm ${!loading && greska ? "text-red-500" : "text-gray-400 dark:text-[#5f5878]"}`}
                >
                  {loading ? (
                    <Loader2 size={18} className="inline animate-spin" />
                  ) : (
                    (greska ?? "Nema prenosa za izabrani period")
                  )}
                </td>
              </tr>
            ) : (
              <>
                {od > 0 && (
                  <tr style={{ height: od * VISINA_REDA }}>
                    <td colSpan={BROJ_KOLONA} />
                  </tr>
                )}
                {filtrirani.slice(od, doIdx).map((r) => {
                  const povrat = Number(r.povrat) === 1;
                  return (
                    <tr
                      key={r.promet_id}
                      style={{ height: VISINA_REDA }}
                      className={`border-b border-gray-200 dark:border-[#3a3158] hover:bg-purple-50/50 dark:hover:bg-[#2d2648]/50 ${povrat ? "[&>td]:!text-red-600 dark:[&>td]:!text-red-400" : ""}`}
                    >
                      <TD>{formatDatumDMY(r.datum)}</TD>
                      <TD>{povrat ? "M3 → M2" : "M2 → M3"}</TD>
                      <TD title={r.broj_dokumenta ?? undefined}>
                        {r.broj_dokumenta || "–"}
                      </TD>
                      <TD>{r.sifra_proizvoda}</TD>
                      <TD bold title={r.naziv_proizvoda ?? undefined}>
                        {r.naziv_proizvoda || "–"}
                      </TD>
                      <TD>{r.jm || "–"}</TD>
                      <TD right>{formatBroj(r.kolicina, 3)}</TD>
                      <TD right>{formatBroj(r.nabavna_cijena, 5)}</TD>
                      <TD right>{formatBroj(r.vpc)}</TD>
                      <TD right bold>
                        {formatBroj(r.nabavna_vrijednost)}
                      </TD>
                      <TD right bold>
                        {formatBroj(r.vp_vrijednost)}
                      </TD>
                    </tr>
                  );
                })}
                {doIdx < filtrirani.length && (
                  <tr
                    style={{ height: (filtrirani.length - doIdx) * VISINA_REDA }}
                  >
                    <td colSpan={BROJ_KOLONA} />
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
