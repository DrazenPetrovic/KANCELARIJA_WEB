import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";

// Pregledi proizvodnje sa finansijama:
//  - PregledRnM1: prenos iz radnog naloga u magacin 1 (sirovine -> proizvod, cijena koštanja)
//  - PregledM1M2: prenos iz magacina 1 u magacin 2 (proizvodna / transferna / VPC)

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";

// ── Tipovi ─────────────────────────────────────────────────────────────
interface SirovinaRn {
  sifra_sirovine: number;
  naziv_sirovine: string;
  jm: string;
  kolicina: number;
  cijena: number;
  iznos: number;
}

interface StavkaRn {
  sifra_tabele: number;
  sifra_proizvoda: number;
  naziv_proizvoda: string;
  jm: string;
  kolicina: number;
  transferna_cijena: number;
  vrijednost: number;
  kostanje: number;
  vrijednost_transferna: number;
  sirovine: SirovinaRn[];
}

interface NalogRn {
  sifra_naloga: number;
  datum_naloga: string;
  vreme_naloga: string;
  storniran: boolean;
  stavke: StavkaRn[];
  vrijednost: number;
  vrijednost_transferna: number;
}

interface PrenosM1M2 {
  sifra_tabele: number;
  sifra_proizvoda: number;
  naziv_proizvoda: string;
  jm: string;
  datum_prebacivanja: string;
  brojevi_rn: string;
  kolicina: number;
  proizvodna_cijena: number;
  transferna_cijena: number;
  vpc: number;
  vrijednost_proizvodna: number;
  vrijednost_transferna: number;
  vrijednost_vpc: number;
}

// ── Pomoćne ────────────────────────────────────────────────────────────
const fmt = (v: number, dec = 2) =>
  (Number(v) || 0).toLocaleString("de-DE", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const pocetakMjeseca = () => {
  const d = new Date();
  return iso(new Date(d.getFullYear(), d.getMonth(), 1));
};

function formatDatum(v: string | null | undefined) {
  if (!v) return "–";
  const [datum] = v.split(" ");
  const [g, m, d] = datum.split("-");
  return d && m && g ? `${d}.${m}.${g}.` : v;
}

function formatVrijeme(v: string | null | undefined) {
  if (!v) return "";
  const t = v.split(" ")[1];
  return t ? t.slice(0, 5) : "";
}

const razlikaKlasa = (v: number) =>
  v < 0 ? "text-red-500" : "text-[#5f8f2a] dark:text-[#8FC74A]";

// ── Zajedničke komponente (STIL_PREGLEDA.md) ───────────────────────────
const TH = ({
  children,
  right,
}: {
  children?: React.ReactNode;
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
  className = "",
  colSpan,
}: {
  children?: React.ReactNode;
  right?: boolean;
  bold?: boolean;
  className?: string;
  colSpan?: number;
}) => (
  <td
    colSpan={colSpan}
    className={`px-3 py-2.5 whitespace-nowrap ${right ? "text-right" : "text-left"} ${bold ? "font-bold text-gray-800 dark:text-[#ede9f6]" : "text-gray-600 dark:text-[#c5bfd8]"} ${className}`}
  >
    {children}
  </td>
);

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

function Kartica({
  naziv,
  vrijednost,
  boja,
}: {
  naziv: string;
  vrijednost: string;
  boja?: string;
}) {
  return (
    <div className="flex-1 min-w-[160px] rounded-2xl border border-gray-100 dark:border-[#2d2648] bg-white dark:bg-[#261f38] shadow-sm px-4 py-3">
      <div className="text-[10px] font-bold uppercase tracking-wide text-gray-400 dark:text-[#5f5878]">
        {naziv}
      </div>
      <div
        className="mt-1 text-lg font-bold tabular-nums text-gray-800 dark:text-[#ede9f6]"
        style={boja ? { color: boja } : {}}
      >
        {vrijednost}
      </div>
    </div>
  );
}

// Filter (period + pretraga) i učitavanje — isto za oba pregleda
function usePeriodPodaci<T>(putanja: string) {
  const [od, setOd] = useState(pocetakMjeseca);
  const [doDatuma, setDoDatuma] = useState(() => iso(new Date()));
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const ucitaj = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `${API_URL}/api/radni-nalog/pregled/${putanja}?od=${od}&do=${doDatuma}`,
        { credentials: "include" },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success)
        throw new Error(json?.message || "Greška pri učitavanju");
      setData(json.data || []);
    } catch (err) {
      setData([]);
      setError(err instanceof Error ? err.message : "Nepoznata greška");
    } finally {
      setLoading(false);
    }
  };

  // Učitava se samo pri otvaranju; promjena datuma ne učitava ništa dok se ne
  // klikne dugme "Prikaži".
  useEffect(() => {
    void ucitaj();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { od, setOd, doDatuma, setDoDatuma, data, loading, error, ucitaj };
}

function Filter({
  od,
  setOd,
  doDatuma,
  setDoDatuma,
  pretraga,
  setPretraga,
  loading,
  ucitaj,
  placeholder,
}: {
  od: string;
  setOd: (v: string) => void;
  doDatuma: string;
  setDoDatuma: (v: string) => void;
  pretraga: string;
  setPretraga: (v: string) => void;
  loading: boolean;
  ucitaj: () => void;
  placeholder: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-100 dark:border-[#2d2648] bg-white dark:bg-[#261f38] shadow-sm p-3">
      <span className="text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-[#9a92b4]">
        Period
      </span>
      <DatumPolje value={od} onChange={setOd} />
      <span className="text-gray-400">–</span>
      <DatumPolje value={doDatuma} onChange={setDoDatuma} />
      <button
        type="button"
        onClick={ucitaj}
        disabled={loading}
        className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
        style={{ background: PRIMARY }}
      >
        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
        Prikaži
      </button>
      <div className="relative flex-1 min-w-[200px]">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878]"
        />
        <input
          type="text"
          value={pretraga}
          onChange={(e) => setPretraga(e.target.value)}
          placeholder={placeholder}
          className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] placeholder:text-gray-400 dark:placeholder:text-[#5f5878]"
        />
      </div>
    </div>
  );
}

const Stanje = ({
  loading,
  error,
}: {
  loading: boolean;
  error: string | null;
}) =>
  loading ? (
    <div className="flex items-center justify-center py-16 gap-3">
      <Loader2 size={20} className="animate-spin" style={{ color: PRIMARY }} />
      <span className="text-sm text-gray-500 dark:text-[#7d7498]">
        Učitavanje...
      </span>
    </div>
  ) : error ? (
    <p className="py-16 text-center text-sm text-red-500">{error}</p>
  ) : null;

// ── RN -> M1 ───────────────────────────────────────────────────────────
export function PregledRnM1() {
  const p = usePeriodPodaci<NalogRn>("rn-m1");
  const [pretraga, setPretraga] = useState("");
  const [otvoren, setOtvoren] = useState<number | null>(null);
  const [otvorenaStavka, setOtvorenaStavka] = useState<string | null>(null);

  const filtrirani = useMemo(() => {
    const t = pretraga.trim().toLowerCase();
    if (!t) return p.data;
    return p.data.filter(
      (n) =>
        String(n.sifra_naloga).includes(t) ||
        n.stavke.some(
          (s) =>
            String(s.sifra_proizvoda).includes(t) ||
            s.naziv_proizvoda.toLowerCase().includes(t),
        ),
    );
  }, [p.data, pretraga]);

  // Stornirani nalozi se ne računaju u zbir
  const zbir = useMemo(() => {
    const aktivni = filtrirani.filter((n) => !n.storniran);
    const vrijednost = aktivni.reduce((s, n) => s + n.vrijednost, 0);
    const transferna = aktivni.reduce((s, n) => s + n.vrijednost_transferna, 0);
    return {
      vrijednost,
      transferna,
      razlika: transferna - vrijednost,
      broj: aktivni.length,
    };
  }, [filtrirani]);

  return (
    <div className="space-y-4">
      <Filter
        {...p}
        pretraga={pretraga}
        setPretraga={setPretraga}
        placeholder="Broj naloga, šifra ili naziv proizvoda..."
      />

      <div className="flex flex-wrap gap-3">
        <Kartica naziv="Broj naloga" vrijednost={String(zbir.broj)} />
        <Kartica
          naziv="Nabavna vrijednost (sirovine)"
          vrijednost={fmt(zbir.vrijednost)}
        />
        <Kartica
          naziv="Transferna vrijednost"
          vrijednost={fmt(zbir.transferna)}
        />
        <Kartica
          naziv="Razlika transferna − nabavna"
          vrijednost={fmt(zbir.razlika)}
          boja={zbir.razlika < 0 ? "#ef4444" : "#5f8f2a"}
        />
      </div>

      <div className="rounded-2xl border border-gray-100 dark:border-[#2d2648] bg-white dark:bg-[#261f38] shadow-sm overflow-hidden">
        {p.loading || p.error ? (
          <Stanje loading={p.loading} error={p.error} />
        ) : (
          <div className="overflow-auto max-h-[70vh]">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <TH />
                  <TH>Nalog</TH>
                  <TH>Datum</TH>
                  <TH right>Nabavna vrijednost</TH>
                  <TH right>Transferna vrijednost</TH>
                  <TH right>Razlika</TH>
                </tr>
              </thead>
              <tbody>
                {filtrirani.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-8 text-center text-sm text-gray-400 dark:text-[#5f5878]"
                    >
                      Nema naloga u periodu.
                    </td>
                  </tr>
                )}
                {filtrirani.map((n) => {
                  const jeOtvoren = otvoren === n.sifra_naloga;
                  const razlika = n.vrijednost_transferna - n.vrijednost;
                  return (
                    <Fragment key={n.sifra_naloga}>
                      <tr
                        onClick={() =>
                          setOtvoren(jeOtvoren ? null : n.sifra_naloga)
                        }
                        className={`cursor-pointer border-b border-gray-200 dark:border-[#3a3158] transition-colors ${
                          jeOtvoren
                            ? "bg-purple-50 dark:bg-[#2d2648]"
                            : "hover:bg-purple-50/60 dark:hover:bg-[#2d2648]"
                        } ${n.storniran ? "opacity-50" : ""}`}
                      >
                        <TD className="w-6 !px-2">
                          {jeOtvoren ? (
                            <ChevronDown size={14} />
                          ) : (
                            <ChevronRight size={14} />
                          )}
                        </TD>
                        <TD bold>
                          {n.sifra_naloga}
                          {n.storniran && (
                            <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400">
                              STORNIRAN
                            </span>
                          )}
                        </TD>
                        <TD>
                          {formatDatum(n.datum_naloga)}
                          <span className="ml-2 text-[10px] text-gray-400 dark:text-[#5f5878]">
                            {formatVrijeme(n.vreme_naloga)}
                          </span>
                        </TD>
                        <TD right>{fmt(n.vrijednost)}</TD>
                        <TD right>{fmt(n.vrijednost_transferna)}</TD>
                        <TD right bold className={razlikaKlasa(razlika)}>
                          {fmt(razlika)}
                        </TD>
                      </tr>
                      {jeOtvoren && (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-3 bg-[#faf9fc] dark:bg-[#1e1a2d]"
                          >
                            <div className="rounded-xl border-2 border-red-500 overflow-hidden">
                              <div className="rounded-xl border border-gray-100 dark:border-[#2d2648] overflow-x-auto">
                                <table className="w-full text-sm">
                                  <thead>
                                    <tr>
                                      <TH />
                                      <TH>Proizvod</TH>
                                      <TH>JM</TH>
                                      <TH right>Količina</TH>
                                      <TH right>Nabavna cijena</TH>
                                      <TH right>Nabavna vrijednost</TH>
                                      <TH right>Transf. cijena</TH>
                                      <TH right>Transf. vrijednost</TH>
                                    </tr>
                                  </thead>
                                  <tbody className="bg-white dark:bg-[#261f38]">
                                    {n.stavke.map((s) => {
                                      const kljuc = `${n.sifra_naloga}-${s.sifra_tabele}`;
                                      const sOtvorena =
                                        otvorenaStavka === kljuc;
                                      return (
                                        <Fragment key={kljuc}>
                                          <tr
                                            onClick={() =>
                                              setOtvorenaStavka(
                                                sOtvorena ? null : kljuc,
                                              )
                                            }
                                            className="cursor-pointer border-b border-gray-200 dark:border-[#3a3158] [&>td]:py-1 hover:bg-purple-50/60 dark:hover:bg-[#2d2648]"
                                          >
                                            <TD className="w-6 !px-2">
                                              {sOtvorena ? (
                                                <ChevronDown size={12} />
                                              ) : (
                                                <ChevronRight size={12} />
                                              )}
                                            </TD>
                                            <TD bold>
                                              {s.naziv_proizvoda}
                                              <span className="ml-2 text-[10px] font-normal text-gray-400 dark:text-[#5f5878]">
                                                {s.sifra_proizvoda}
                                              </span>
                                            </TD>
                                            <TD>{s.jm}</TD>
                                            <TD right>{fmt(s.kolicina, 3)}</TD>
                                            <TD right bold>
                                              {fmt(s.kostanje, 5)}
                                            </TD>
                                            <TD right>{fmt(s.vrijednost)}</TD>
                                            <TD right>
                                              {s.transferna_cijena > 0
                                                ? fmt(s.transferna_cijena, 5)
                                                : "–"}
                                            </TD>
                                            <TD right>
                                              {fmt(s.vrijednost_transferna)}
                                            </TD>
                                          </tr>
                                          {sOtvorena &&
                                            s.sirovine.map((x, i) => (
                                              <tr
                                                key={`${kljuc}-${x.sifra_sirovine}-${i}`}
                                                className="border-b border-gray-100 dark:border-[#2d2648] [&>td]:py-0.5 text-xs bg-[#fcfbfe] dark:bg-[#2a2240]"
                                              >
                                                <TD />
                                                <TD className="!pl-8">
                                                  {x.naziv_sirovine}
                                                  <span className="ml-2 text-[10px] text-gray-400 dark:text-[#5f5878]">
                                                    {x.sifra_sirovine}
                                                  </span>
                                                </TD>
                                                <TD>{x.jm}</TD>
                                                <TD right>
                                                  {fmt(x.kolicina, 3)}
                                                </TD>
                                                <TD right>
                                                  {fmt(x.cijena, 5)}
                                                </TD>
                                                <TD right>{fmt(x.iznos)}</TD>
                                                <TD />
                                                <TD />
                                              </tr>
                                            ))}
                                        </Fragment>
                                      );
                                    })}
                                  </tbody>
                                  <tfoot>
                                    <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d] [&>td]:py-1">
                                      <TD />
                                      <TD bold>Ukupno</TD>
                                      <TD />
                                      <TD />
                                      <TD />
                                      <TD right bold>
                                        {fmt(n.vrijednost)}
                                      </TD>
                                      <TD />
                                      <TD right bold>
                                        {fmt(n.vrijednost_transferna)}
                                      </TD>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
              {filtrirani.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d]">
                    <TD />
                    <TD bold>Ukupno</TD>
                    <TD />
                    <TD right bold>
                      {fmt(zbir.vrijednost)}
                    </TD>
                    <TD right bold>
                      {fmt(zbir.transferna)}
                    </TD>
                    <TD right bold className={razlikaKlasa(zbir.razlika)}>
                      {fmt(zbir.razlika)}
                    </TD>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ── M1 -> M2 ───────────────────────────────────────────────────────────
export function PregledM1M2() {
  const p = usePeriodPodaci<PrenosM1M2>("m1-m2");
  const [pretraga, setPretraga] = useState("");

  const filtrirani = useMemo(() => {
    const t = pretraga.trim().toLowerCase();
    if (!t) return p.data;
    return p.data.filter(
      (r) =>
        String(r.sifra_proizvoda).includes(t) ||
        r.naziv_proizvoda.toLowerCase().includes(t) ||
        r.brojevi_rn.includes(t),
    );
  }, [p.data, pretraga]);

  const zbir = useMemo(() => {
    const proizvodna = filtrirani.reduce(
      (s, r) => s + r.vrijednost_proizvodna,
      0,
    );
    const transferna = filtrirani.reduce(
      (s, r) => s + r.vrijednost_transferna,
      0,
    );
    const vpc = filtrirani.reduce((s, r) => s + r.vrijednost_vpc, 0);
    return { proizvodna, transferna, vpc, razlika: transferna - proizvodna };
  }, [filtrirani]);

  return (
    <div className="space-y-4">
      <Filter
        {...p}
        pretraga={pretraga}
        setPretraga={setPretraga}
        placeholder="Broj RN, šifra ili naziv proizvoda..."
      />

      <div className="flex items-start gap-4">
        {/* Rekapitulacija — lijevo od tabele */}
        <div className="w-60 shrink-0 flex flex-col gap-3">
          <Kartica
            naziv="Broj prenosa"
            vrijednost={String(filtrirani.length)}
          />
          <Kartica
            naziv="Vrijednost po proizvodnoj"
            vrijednost={fmt(zbir.proizvodna)}
          />
          <Kartica
            naziv="Vrijednost po transfernoj"
            vrijednost={fmt(zbir.transferna)}
          />
          <Kartica naziv="Vrijednost po VPC" vrijednost={fmt(zbir.vpc)} />
          <Kartica
            naziv="Razlika transferna − proizvodna"
            vrijednost={fmt(zbir.razlika)}
            boja={zbir.razlika < 0 ? "#ef4444" : "#5f8f2a"}
          />
        </div>

        <div className="flex-1 min-w-0">
          <div
            className={`rounded-2xl border border-gray-100 dark:border-[#2d2648] bg-white dark:bg-[#261f38] shadow-sm overflow-hidden`}
          >
            {p.loading || p.error ? (
              <Stanje loading={p.loading} error={p.error} />
            ) : (
              <div className="overflow-auto max-h-[70vh]">
                {/* table-auto na punoj širini prostora desno od rekapitulacije; uži razmak (px-1.5) */}
                <table className="w-full table-auto text-sm [&_th]:px-1.5 [&_td]:px-1.5">
                  <thead>
                    <tr>
                      <TH>Datum</TH>
                      <TH>RN</TH>
                      <TH>Proizvod</TH>
                      <TH>JM</TH>
                      <TH right>Količina</TH>
                      <TH right>Proizv. cijena</TH>
                      <TH right>Vrij. proizv.</TH>
                      <TH right>Transf. cijena</TH>
                      <TH right>Vrij. transf.</TH>
                      <TH right>VPC</TH>
                      <TH right>Vrij. VPC</TH>
                      <TH right>Razlika</TH>
                    </tr>
                  </thead>
                  <tbody>
                    {filtrirani.length === 0 && (
                      <tr>
                        <td
                          colSpan={12}
                          className="px-3 py-8 text-center text-sm text-gray-400 dark:text-[#5f5878]"
                        >
                          Nema prenosa u periodu.
                        </td>
                      </tr>
                    )}
                    {filtrirani.map((r) => {
                      const razlika =
                        r.vrijednost_transferna - r.vrijednost_proizvodna;
                      return (
                        <tr
                          key={r.sifra_tabele}
                          className="border-b border-gray-200 dark:border-[#3a3158] [&>td]:py-1 hover:bg-purple-50/60 dark:hover:bg-[#2d2648]"
                        >
                          <TD>{formatDatum(r.datum_prebacivanja)}</TD>
                          {/* RN se lomi u više redova kad ima više naloga; Proizvod uzima višak širine */}
                          <TD bold className="!whitespace-normal min-w-[90px]">
                            {r.brojevi_rn || "–"}
                          </TD>
                          <TD bold className="!whitespace-normal w-full">
                            {r.naziv_proizvoda}
                            <span className="ml-2 text-[10px] font-normal text-gray-400 dark:text-[#5f5878]">
                              {r.sifra_proizvoda}
                            </span>
                          </TD>
                          <TD>{r.jm}</TD>
                          <TD right>{fmt(r.kolicina, 3)}</TD>
                          <TD right>{fmt(r.proizvodna_cijena, 5)}</TD>
                          <TD right>{fmt(r.vrijednost_proizvodna)}</TD>
                          <TD right>{fmt(r.transferna_cijena, 5)}</TD>
                          <TD right>{fmt(r.vrijednost_transferna)}</TD>
                          <TD right>{fmt(r.vpc)}</TD>
                          <TD right>{fmt(r.vrijednost_vpc)}</TD>
                          <TD right bold className={razlikaKlasa(razlika)}>
                            {fmt(razlika)}
                          </TD>
                        </tr>
                      );
                    })}
                  </tbody>
                  {filtrirani.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d]">
                        <TD bold>Ukupno</TD>
                        <TD />
                        <TD />
                        <TD />
                        <TD />
                        <TD />
                        <TD right bold>
                          {fmt(zbir.proizvodna)}
                        </TD>
                        <TD />
                        <TD right bold>
                          {fmt(zbir.transferna)}
                        </TD>
                        <TD />
                        <TD right bold>
                          {fmt(zbir.vpc)}
                        </TD>
                        <TD right bold className={razlikaKlasa(zbir.razlika)}>
                          {fmt(zbir.razlika)}
                        </TD>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
