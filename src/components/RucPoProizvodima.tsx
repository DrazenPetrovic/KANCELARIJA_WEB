import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart2,
  Loader2,
  Percent,
  RefreshCcw,
  Search,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";
// Boja hedera kad je uključen neki filter (magacin/grupa).
const FILTER_BOJA = "#D9822B";

// Red sa erp.ruc_po_proizvodima_pregled.
interface RucProizvodRed {
  magacin: number; // 1 ili 2
  period: number; // 0 = izabrani, 1 = godinu ranije, 2 = dvije ranije
  sifra_proizvoda: number;
  naziv_proizvoda: string;
  jm: string | null;
  sifra_grupe: number | null;
  naziv_grupe: string | null;
  kolicina: number | string;
  nabavna_vrednost: number | string;
  prodajna_vrednost: number | string;
  ruc: number | string;
}

interface Zbir {
  kolicina: number;
  nabavna: number;
  prodajna: number;
  ruc: number;
}

interface Proizvod {
  kljuc: string;
  sifra: number;
  naziv: string;
  jm: string;
  grupa: string;
  periodi: [Zbir | null, Zbir | null, Zbir | null];
}

type SortKolona = "sifra" | "naziv" | "kolicina" | "prodajna" | "ruc" | "proc";

const PERIODI = [0, 1, 2] as const;

// Virtualizacija (vidi docs/STIL_PREGLEDA.md): fiksna visina reda.
const VISINA_REDA = 30;
const OVERSCAN = 15;
const BROJ_KOLONA = 14;
const NAZIV_MIN_SIRINA = 160;

const broj = (v: unknown) => Number(v ?? 0) || 0;

const formatBroj = (v: number | null | undefined) =>
  broj(v)
    .toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, " ");

const formatIznos = (v: number | null | undefined) => `${formatBroj(v)} KM`;

const procenat = (dio: number, osnova: number) =>
  osnova !== 0 ? (dio / osnova) * 100 : null;

const formatProc = (v: number | null) =>
  v === null ? "–" : `${formatBroj(v)} %`;

const prazanZbir = (): Zbir => ({ kolicina: 0, nabavna: 0, prodajna: 0, ruc: 0 });

const formatDatumISO = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const prviDanGodine = () =>
  formatDatumISO(new Date(new Date().getFullYear(), 0, 1));
const danas = () => formatDatumISO(new Date());

const formatDatumDMY = (v: string | undefined | null): string | null => {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}.`;
};

// Isti datum pomjeren za n godina unazad (kao DATE_SUB u proceduri).
const minusGodina = (iso: string, n: number) => {
  const [g, m, d] = iso.split("-").map(Number);
  const zadnjiDan = new Date(g - n, m, 0).getDate();
  return formatDatumISO(new Date(g - n, m - 1, Math.min(d, zadnjiDan)));
};

const TH = ({
  children,
  right,
  center,
  colSpan,
  onClick,
  sort,
  className = "",
}: {
  children?: React.ReactNode;
  right?: boolean;
  center?: boolean;
  colSpan?: number;
  onClick?: () => void;
  sort?: "asc" | "desc" | null;
  className?: string;
}) => (
  <th
    colSpan={colSpan}
    onClick={onClick}
    className={`px-1.5 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white ${center ? "text-center" : right ? "text-right" : "text-left"} ${onClick ? "cursor-pointer select-none hover:brightness-110" : ""} ${className}`}
    style={{ background: `var(--heder, ${PRIMARY})` }}
  >
    <span className="inline-flex items-center gap-0.5">
      {children}
      {sort === "asc" && <ArrowUp size={10} />}
      {sort === "desc" && <ArrowDown size={10} />}
    </span>
  </th>
);

const TD = ({
  children,
  right,
  bold,
  className = "",
  style,
}: {
  children?: React.ReactNode;
  right?: boolean;
  bold?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) => (
  <td
    className={`px-1.5 py-1 whitespace-nowrap ${right ? "text-right" : "text-left"} ${bold ? "font-bold text-gray-800 dark:text-[#ede9f6]" : "text-gray-600 dark:text-[#c5bfd8]"} ${className}`}
    style={style}
  >
    {children}
  </td>
);

function StatTile({
  icon,
  vrijednost,
  naziv,
  boja,
  podnaslov,
}: {
  icon: React.ReactNode;
  vrijednost: string;
  naziv: string;
  boja: string;
  podnaslov?: string;
}) {
  return (
    <div className="flex items-center gap-3 bg-white dark:bg-[#261f38] rounded-2xl shadow-sm px-4 py-3 border border-gray-100 dark:border-[#2d2648]">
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
        {podnaslov && (
          <div
            className="text-[10px] font-semibold truncate"
            style={{ color: boja }}
          >
            {podnaslov}
          </div>
        )}
      </div>
    </div>
  );
}

export function RucPoProizvodima() {
  const [datumOd, setDatumOd] = useState(prviDanGodine());
  const [datumDo, setDatumDo] = useState(danas());
  // Period za koji su učitani podaci (za nazive kolona).
  const [ucitanOd, setUcitanOd] = useState(datumOd);
  const [ucitanDo, setUcitanDo] = useState(datumDo);
  const [redovi, setRedovi] = useState<RucProizvodRed[]>([]);
  const [loading, setLoading] = useState(true);
  const [greska, setGreska] = useState<string | null>(null);
  const [pretraga, setPretraga] = useState("");
  // Prikazuje se samo magacin 1 (Magacin distribucije).
  const magacin = 1;
  // Grupe isključene u listi desno — ne prikazuju se i ne sabiraju.
  const [iskljucene, setIskljucene] = useState<Set<number>>(new Set());
  const [sortKolona, setSortKolona] = useState<SortKolona>("naziv");
  const [sortSmjer, setSortSmjer] = useState<"asc" | "desc">("asc");

  const filterAktivan = iskljucene.size > 0;

  const prebaciGrupu = (sifra: number) =>
    setIskljucene((prev) => {
      const s = new Set(prev);
      if (s.has(sifra)) s.delete(sifra);
      else s.add(sifra);
      return s;
    });

  // Otvara Kretanje proizvoda (kupci po godinama) u novom tabu, za učitani
  // period i izabrani magacin. Stanje ide kroz query string (vidi Dashboard.tsx).
  const otvoriKretanje = (p: Proizvod) => {
    const q = new URLSearchParams({
      section: "analitika-kretanje-proizvoda",
      sifra: String(p.sifra),
      proizvod: p.naziv,
      od: ucitanOd,
      do: ucitanDo,
      magacin: String(magacin),
      naziv: `Kretanje – ${p.naziv}`,
    });
    window.open(
      `${window.location.origin}${import.meta.env.BASE_URL}?${q.toString()}`,
      "_blank",
      "noopener,noreferrer",
    );
  };
  const hederBoja = filterAktivan ? FILTER_BOJA : PRIMARY;

  const datumOdRef = useRef<HTMLInputElement>(null);
  const datumDoRef = useRef<HTMLInputElement>(null);
  const otvoriPicker = (ref: React.RefObject<HTMLInputElement>) => {
    const input = ref.current;
    if (!input) return;
    if (typeof input.showPicker === "function") input.showPicker();
    else input.focus();
  };

  const ucitaj = () => {
    if (!datumOd || !datumDo) return;
    setLoading(true);
    setGreska(null);
    const od = datumOd;
    const doo = datumDo;
    fetch(`${API_URL}/api/ruc/po-proizvodima?datumOd=${od}&datumDo=${doo}`, {
      credentials: "include",
    })
      .then((res) => {
        if (!res.ok)
          throw new Error("Greška pri učitavanju RUC-a po proizvodima");
        return res.json();
      })
      .then((json) => {
        setRedovi(Array.isArray(json.data) ? json.data : []);
        setUcitanOd(od);
        setUcitanDo(doo);
      })
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setLoading(false));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(ucitaj, []);

  // Nazivi perioda: godina (ili "2025/26" kad period prelazi Novu godinu).
  const periodi = useMemo(
    () =>
      PERIODI.map((p) => {
        const od = minusGodina(ucitanOd, p);
        const doo = minusGodina(ucitanDo, p);
        const gOd = od.slice(0, 4);
        const gDo = doo.slice(0, 4);
        return {
          naziv: gOd === gDo ? gOd : `${gOd}/${gDo.slice(2)}`,
          opis: `${formatDatumDMY(od)} – ${formatDatumDMY(doo)}`,
        };
      }),
    [ucitanOd, ucitanDo],
  );

  // Grupe iz podataka (za listu desno).
  const grupe = useMemo(() => {
    const m = new Map<number, string>();
    for (const r of redovi) {
      if (broj(r.magacin) !== magacin) continue;
      const s = broj(r.sifra_grupe);
      if (!m.has(s) || (!m.get(s) && r.naziv_grupe))
        m.set(s, r.naziv_grupe ?? "");
    }
    return [...m.entries()]
      .map(([sifra, naziv]) => ({ sifra, naziv: naziv || `Grupa ${sifra}` }))
      .sort((a, b) => a.naziv.localeCompare(b.naziv, "sr"));
  }, [redovi]);

  // Redovi nakon filtera magacina i grupe, spojeni po proizvodu i JM.
  const proizvodi = useMemo(() => {
    const m = new Map<string, Proizvod>();
    for (const r of redovi) {
      if (broj(r.magacin) !== magacin) continue;
      if (iskljucene.has(broj(r.sifra_grupe))) continue;
      const jm = r.jm ?? "";
      const kljuc = `${r.sifra_proizvoda}|${jm}`;
      let p = m.get(kljuc);
      if (!p) {
        p = {
          kljuc,
          sifra: broj(r.sifra_proizvoda),
          naziv: r.naziv_proizvoda ?? "",
          jm,
          grupa: r.naziv_grupe ?? "",
          periodi: [null, null, null],
        };
        m.set(kljuc, p);
      }
      const per = broj(r.period);
      // Naziv i grupa iz najnovijeg perioda (redovi stižu sortirani po periodu).
      if (per === 0) {
        p.naziv = r.naziv_proizvoda ?? p.naziv;
        if (r.naziv_grupe) p.grupa = r.naziv_grupe;
      } else if (!p.grupa && r.naziv_grupe) p.grupa = r.naziv_grupe;
      const z = (p.periodi[per] ??= prazanZbir());
      z.kolicina += broj(r.kolicina);
      z.nabavna += broj(r.nabavna_vrednost);
      z.prodajna += broj(r.prodajna_vrednost);
      z.ruc += broj(r.ruc);
    }
    return [...m.values()];
  }, [redovi, iskljucene]);

  const prikazani = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    const lista = q
      ? proizvodi.filter(
          (p) =>
            String(p.sifra).includes(q) || p.naziv.toLowerCase().includes(q),
        )
      : [...proizvodi];
    const vr = (p: Proizvod): number | string => {
      const t = p.periodi[0];
      switch (sortKolona) {
        case "sifra":
          return p.sifra;
        case "naziv":
          return p.naziv.toLowerCase();
        case "kolicina":
          return t?.kolicina ?? 0;
        case "prodajna":
          return t?.prodajna ?? 0;
        case "ruc":
          return t?.ruc ?? 0;
        case "proc":
          return t ? (procenat(t.ruc, t.nabavna) ?? -Infinity) : -Infinity;
      }
    };
    const smjer = sortSmjer === "asc" ? 1 : -1;
    lista.sort((a, b) => {
      const x = vr(a);
      const y = vr(b);
      const c =
        typeof x === "string" && typeof y === "string"
          ? x.localeCompare(y, "sr")
          : (x as number) - (y as number);
      return c * smjer || a.sifra - b.sifra;
    });
    return lista;
  }, [proizvodi, pretraga, sortKolona, sortSmjer]);

  const klikSort = (k: SortKolona) => {
    if (sortKolona === k) setSortSmjer((s) => (s === "asc" ? "desc" : "asc"));
    else {
      setSortKolona(k);
      setSortSmjer(k === "sifra" || k === "naziv" ? "asc" : "desc");
    }
  };
  const sortOznaka = (k: SortKolona) => (sortKolona === k ? sortSmjer : null);

  // Ukupno po periodu za prikazane proizvode.
  const ukupno = useMemo(
    () =>
      PERIODI.map((per) =>
        prikazani.reduce((s, p) => {
          const z = p.periodi[per];
          if (z) {
            s.kolicina += z.kolicina;
            s.nabavna += z.nabavna;
            s.prodajna += z.prodajna;
            s.ruc += z.ruc;
          }
          return s;
        }, prazanZbir()),
      ),
    [prikazani],
  );

  const skrolRef = useRef<HTMLDivElement>(null);
  const [skrolTop, setSkrolTop] = useState(0);
  const [visinaOkvira, setVisinaOkvira] = useState(800);

  useEffect(() => {
    const el = skrolRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setVisinaOkvira(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, greska, prikazani.length > 0]);

  // Novi filter/pretraga/sort/učitavanje — nazad na vrh.
  useEffect(() => {
    if (skrolRef.current) skrolRef.current.scrollTop = 0;
    setSkrolTop(0);
  }, [prikazani]);

  const od = Math.max(0, Math.floor(skrolTop / VISINA_REDA) - OVERSCAN);
  const doIdx = Math.min(
    prikazani.length,
    Math.ceil((skrolTop + visinaOkvira) / VISINA_REDA) + OVERSCAN,
  );

  // Zbir količina po JM i periodu (bivša _jm procedura).
  const poJm = useMemo(() => {
    const m = new Map<string, [number, number, number]>();
    for (const p of prikazani) {
      const k = p.jm || "–";
      const v = m.get(k) ?? [0, 0, 0];
      PERIODI.forEach((per) => (v[per] += p.periodi[per]?.kolicina ?? 0));
      m.set(k, v);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "sr"));
  }, [prikazani]);

  const inputDatumClass =
    "px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] cursor-pointer";
  const labelClass =
    "block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1";

  const razlika = ukupno[0].ruc - ukupno[1].ruc;
  // Lijeva ivica kolona svakog perioda.
  const ivica = "border-l-2 border-l-gray-200 dark:border-l-[#3a3158]";

  return (
    <div className="space-y-4">
      {/* Filteri */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className={labelClass}>Datum od</span>
            <div
              className="relative cursor-pointer"
              onClick={() => otvoriPicker(datumOdRef)}
            >
              <input
                ref={datumOdRef}
                type="date"
                value={datumOd}
                onChange={(e) => setDatumOd(e.target.value)}
                style={{ color: "transparent" }}
                className={inputDatumClass}
              />
              <div className="absolute inset-0 flex items-center px-3 text-sm text-gray-800 dark:text-[#ede9f6] pointer-events-none">
                {formatDatumDMY(datumOd) ?? "Izaberite datum"}
              </div>
            </div>
          </div>
          <div>
            <span className={labelClass}>Datum do</span>
            <div
              className="relative cursor-pointer"
              onClick={() => otvoriPicker(datumDoRef)}
            >
              <input
                ref={datumDoRef}
                type="date"
                value={datumDo}
                onChange={(e) => setDatumDo(e.target.value)}
                style={{ color: "transparent" }}
                className={inputDatumClass}
              />
              <div className="absolute inset-0 flex items-center px-3 text-sm text-gray-800 dark:text-[#ede9f6] pointer-events-none">
                {formatDatumDMY(datumDo) ?? "Izaberite datum"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={ucitaj}
            disabled={loading || !datumOd || !datumDo}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
            style={{ background: PRIMARY }}
          >
            <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
            Prikaži
          </button>

          <div className="flex-1" />

          <div>
            <span className={labelClass}>Magacin</span>
            <div
              className="px-2.5 py-2 rounded-xl text-xs font-semibold text-white"
              style={{ background: PRIMARY }}
            >
              Magacin distribucije
            </div>
          </div>

          <div>
            <span className={labelClass}>Pretraga</span>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={pretraga}
                onChange={(e) => setPretraga(e.target.value)}
                placeholder="Šifra ili naziv proizvoda..."
                className="pl-8 pr-3 py-2 w-60 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6]"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-4 items-start">
        {/* Rekapitulacija — lijevo */}
        {!loading && !greska && (
          <div className="w-[310px] flex-shrink-0 flex flex-col gap-3">
            <div
              className="rounded-xl px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-white"
              style={{ background: hederBoja }}
            >
              Rekapitulacija {periodi[0].naziv}
            </div>
            <StatTile
              icon={<ShoppingCart size={16} />}
              vrijednost={formatIznos(ukupno[0].nabavna)}
              naziv="Nabavna vrijednost"
              boja={PRIMARY}
            />
            <StatTile
              icon={<TrendingUp size={16} />}
              vrijednost={formatIznos(ukupno[0].prodajna)}
              naziv="Prodajna vrijednost"
              boja={PRIMARY}
            />
            <StatTile
              icon={<BarChart2 size={16} />}
              vrijednost={formatIznos(ukupno[0].ruc)}
              naziv="RUC"
              podnaslov={`${periodi[1].naziv}: ${formatIznos(ukupno[1].ruc)} · ${periodi[2].naziv}: ${formatIznos(ukupno[2].ruc)}`}
              boja={ukupno[0].ruc < 0 ? "#ef4444" : ACCENT}
            />
            <StatTile
              icon={<Percent size={16} />}
              vrijednost={formatProc(procenat(ukupno[0].ruc, ukupno[0].nabavna))}
              naziv="RUC %"
              podnaslov={`${periodi[1].naziv}: ${formatProc(procenat(ukupno[1].ruc, ukupno[1].nabavna))} · ${periodi[2].naziv}: ${formatProc(procenat(ukupno[2].ruc, ukupno[2].nabavna))}`}
              boja={ukupno[0].ruc < 0 ? "#ef4444" : ACCENT}
            />
            <StatTile
              icon={razlika < 0 ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
              vrijednost={formatIznos(razlika)}
              naziv={`Razlika RUC-a u odnosu na ${periodi[1].naziv}`}
              podnaslov={formatProc(procenat(razlika, ukupno[1].ruc))}
              boja={razlika < 0 ? "#ef4444" : ACCENT}
            />

            {/* Zbir po JM */}
            <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr style={{ "--heder": hederBoja } as React.CSSProperties}>
                    <TH>JM</TH>
                    {periodi.map((p) => (
                      <TH key={p.naziv} right>
                        {p.naziv}
                      </TH>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {poJm.map(([jm, v]) => (
                    <tr
                      key={jm}
                      className="border-b border-gray-200 dark:border-[#3a3158]"
                    >
                      <TD bold>{jm}</TD>
                      {v.map((k, i) => (
                        <TD key={i} right>
                          {formatBroj(k)}
                        </TD>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex-1 min-w-0">
          {loading && (
            <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex items-center justify-center py-20 gap-3">
              <Loader2
                size={22}
                className="animate-spin"
                style={{ color: PRIMARY }}
              />
              <span className="text-sm text-gray-500 dark:text-[#7d7498]">
                Učitavanje...
              </span>
            </div>
          )}

          {greska && (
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

          {!loading && !greska && prikazani.length === 0 && (
            <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20 text-gray-300 dark:text-[#3a3158]">
              <BarChart2 size={28} />
              <p className="text-sm text-gray-400 dark:text-[#5f5878]">
                Nema podataka za izabrani period.
              </p>
            </div>
          )}

          {!loading && !greska && prikazani.length > 0 && (
            <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
              <div
                ref={skrolRef}
                onScroll={(e) => setSkrolTop(e.currentTarget.scrollTop)}
                className="overflow-auto max-h-[calc(100vh-240px)]"
              >
                <table
                  className="w-full table-fixed text-[13px]"
                  style={
                    {
                      "--heder": hederBoja,
                      // 930 = zbir fiksnih kolona; Proizvod nikad uži od NAZIV_MIN_SIRINA.
                      minWidth: 930 + NAZIV_MIN_SIRINA,
                    } as React.CSSProperties
                  }
                >
                  {/* Fiksne širine — kolone se ne pomjeraju dok se skroluje.
                      Grupa je ispred Proizvoda (bez rupe), Proizvod uzima ostatak. */}
                  <colgroup>
                    <col style={{ width: 44 }} />
                    <col style={{ width: 100 }} />
                    <col />
                    <col style={{ width: 64 }} />
                    <col style={{ width: 84 }} />
                    <col style={{ width: 84 }} />
                    <col style={{ width: 80 }} />
                    <col style={{ width: 62 }} />
                    <col style={{ width: 64 }} />
                    <col style={{ width: 80 }} />
                    <col style={{ width: 62 }} />
                    <col style={{ width: 64 }} />
                    <col style={{ width: 80 }} />
                    <col style={{ width: 62 }} />
                  </colgroup>
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <TH colSpan={3} className="!px-px">{""}</TH>
                      {periodi.map((p, i) => (
                        <TH key={i} center colSpan={i === 0 ? 5 : 3}>
                          <span title={p.opis}>{p.naziv}</span>
                        </TH>
                      ))}
                    </tr>
                    <tr>
                      <TH className="!px-px" onClick={() => klikSort("sifra")} sort={sortOznaka("sifra")}>
                        Šifra
                      </TH>
                      <TH>Grupa</TH>
                      <TH onClick={() => klikSort("naziv")} sort={sortOznaka("naziv")}>
                        Proizvod
                      </TH>
                      <TH right onClick={() => klikSort("kolicina")} sort={sortOznaka("kolicina")}>
                        Kol.
                      </TH>
                      <TH right>Nabavna</TH>
                      <TH right onClick={() => klikSort("prodajna")} sort={sortOznaka("prodajna")}>
                        Prodajna
                      </TH>
                      <TH right onClick={() => klikSort("ruc")} sort={sortOznaka("ruc")}>
                        RUC
                      </TH>
                      <TH right onClick={() => klikSort("proc")} sort={sortOznaka("proc")}>
                        RUC %
                      </TH>
                      {[1, 2].map((i) => (
                        <Fragment key={i}>
                          <TH key={`k${i}`} right>Kol.</TH>
                          <TH key={`r${i}`} right>RUC</TH>
                          <TH key={`p${i}`} right>RUC %</TH>
                        </Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {od > 0 && (
                      <tr style={{ height: od * VISINA_REDA }}>
                        <td colSpan={BROJ_KOLONA} />
                      </tr>
                    )}
                    {prikazani.slice(od, doIdx).map((p) => {
                      const [t, p1, p2] = p.periodi;
                      const crveno = (v: number) =>
                        v < 0 ? { color: "#ef4444" } : undefined;
                      return (
                        <tr
                          key={p.kljuc}
                          style={{ height: VISINA_REDA }}
                          className="border-b border-gray-200 dark:border-[#3a3158] hover:bg-[#faf9fc] dark:hover:bg-[#1e1a2d]"
                        >
                          <TD className="!px-px">{p.sifra}</TD>
                          <TD className="truncate">
                            <span className="text-[10px]" title={p.grupa}>{p.grupa}</span>
                          </TD>
                          <TD bold className="truncate">
                            <button
                              type="button"
                              onClick={() => otvoriKretanje(p)}
                              title={`${p.naziv} — kretanje po kupcima (novi tab)`}
                              className="hover:underline hover:text-[#785E9E] cursor-pointer text-left"
                            >
                              {p.naziv}
                            </button>
                            <span className="ml-2 text-[10px] font-normal text-gray-400 dark:text-[#5f5878]">
                              {p.jm}
                            </span>
                          </TD>
                          <TD right className={ivica}>
                            {t ? formatBroj(t.kolicina) : ""}
                          </TD>
                          <TD right>{t ? formatBroj(t.nabavna) : ""}</TD>
                          <TD right>{t ? formatBroj(t.prodajna) : ""}</TD>
                          <TD right bold style={{ color: PRIMARY, ...crveno(t?.ruc ?? 0) }}>
                            {t ? formatBroj(t.ruc) : ""}
                          </TD>
                          <TD right bold style={{ color: PRIMARY, ...crveno(t?.ruc ?? 0) }}>
                            {t ? formatProc(procenat(t.ruc, t.nabavna)) : ""}
                          </TD>
                          {[p1, p2].map((z, i) => (
                            <Fragment key={i}>
                              <TD key={`k${i}`} right className={ivica}>
                                {z ? formatBroj(z.kolicina) : ""}
                              </TD>
                              <TD key={`r${i}`} right style={crveno(z?.ruc ?? 0)}>
                                {z ? formatBroj(z.ruc) : ""}
                              </TD>
                              <TD key={`p${i}`} right style={crveno(z?.ruc ?? 0)}>
                                {z ? formatProc(procenat(z.ruc, z.nabavna)) : ""}
                              </TD>
                            </Fragment>
                          ))}
                        </tr>
                      );
                    })}
                    {doIdx < prikazani.length && (
                      <tr
                        style={{
                          height: (prikazani.length - doIdx) * VISINA_REDA,
                        }}
                      >
                        <td colSpan={BROJ_KOLONA} />
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="sticky bottom-0 border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d]">
                      <TD className="!px-px">{""}</TD>
                      <TD>{""}</TD>
                      <TD bold className="truncate">Ukupno · {prikazani.length} proizvoda</TD>
                      <TD right bold className={ivica}>{""}</TD>
                      <TD right bold>{formatBroj(ukupno[0].nabavna)}</TD>
                      <TD right bold>{formatBroj(ukupno[0].prodajna)}</TD>
                      <TD right bold style={{ color: PRIMARY }}>
                        {formatBroj(ukupno[0].ruc)}
                      </TD>
                      <TD right bold style={{ color: PRIMARY }}>
                        {formatProc(procenat(ukupno[0].ruc, ukupno[0].nabavna))}
                      </TD>
                      {[1, 2].map((i) => (
                        <Fragment key={i}>
                          <TD key={`k${i}`} className={ivica}>{""}</TD>
                          <TD key={`r${i}`} right bold>
                            {formatBroj(ukupno[i].ruc)}
                          </TD>
                          <TD key={`p${i}`} right bold>
                            {formatProc(procenat(ukupno[i].ruc, ukupno[i].nabavna))}
                          </TD>
                        </Fragment>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Grupe proizvoda — desno; isključene se ne prikazuju i ne sabiraju */}
        <div className="w-44 flex-shrink-0 flex flex-col gap-3">
          <div
            className="rounded-xl px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-white"
            style={{ background: hederBoja }}
          >
            Grupe proizvoda
          </div>
          <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm py-2 max-h-[calc(100vh-240px)] overflow-y-auto">
            {grupe.length === 0 ? (
              <div className="px-4 py-3 text-sm text-gray-400 dark:text-[#5f5878]">
                Nema grupa.
              </div>
            ) : (
              grupe.map((g) => (
                <label
                  key={g.sifra}
                  className="flex items-center gap-2 px-3 py-1.5 cursor-pointer hover:bg-[#faf9fc] dark:hover:bg-[#1e1a2d] text-sm text-gray-700 dark:text-[#c5bfd8]"
                >
                  <input
                    type="checkbox"
                    checked={!iskljucene.has(g.sifra)}
                    onChange={() => prebaciGrupu(g.sifra)}
                    className="w-4 h-4 cursor-pointer flex-shrink-0"
                    style={{ accentColor: PRIMARY }}
                  />
                  <span className="truncate" title={g.naziv}>{g.naziv}</span>
                  <span className="ml-auto text-xs text-gray-400 dark:text-[#5f5878]">
                    {g.sifra}
                  </span>
                </label>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
