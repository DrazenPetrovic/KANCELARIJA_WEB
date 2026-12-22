import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart2,
  Loader2,
  Package,
  RefreshCcw,
  Search,
  TrendingUp,
  Users,
} from "lucide-react";

// Kretanje proizvoda — koliko je jednog proizvoda uzeo svaki kupac, za izabrani
// period i isti period 1 i 2 godine ranije. Otvara se iz RUC po proizvodima
// (klik na naziv proizvoda → novi tab sa ?section=analitika-kretanje-proizvoda).
// Podaci: GET /api/ruc/kretanje-proizvoda → erp.ruc_kretanje_proizvoda.

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";
const FILTER_BOJA = "#D9822B";

// Virtualizacija (vidi docs/STIL_PREGLEDA.md).
const VISINA_REDA = 30;
const OVERSCAN = 15;
const BROJ_KOLONA = 11;
const KUPAC_MIN_SIRINA = 220;

const PERIODI = [0, 1, 2] as const;

// Red sa erp.ruc_kretanje_proizvoda.
interface KretanjeRed {
  magacin: number; // 1 ili 2
  period: number; // 0 = izabrani, 1 = godinu ranije, 2 = dvije ranije
  sifra_partnera: number;
  naziv_partnera: string | null;
  jm: string | null;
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

interface Kupac {
  sifra: number;
  naziv: string;
  periodi: [Zbir | null, Zbir | null, Zbir | null];
}

type SortKolona = "sifra" | "kupac" | "kol0" | "kol1" | "kol2" | "prod0" | "ruc0";

const broj = (v: unknown) => Number(v ?? 0) || 0;

const formatBroj = (v: number | null | undefined) =>
  broj(v)
    .toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, " ");

const formatIznos = (v: number | null | undefined) => `${formatBroj(v)} KM`;

const prazanZbir = (): Zbir => ({ kolicina: 0, nabavna: 0, prodajna: 0, ruc: 0 });

const formatDatumISO = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const prviDanGodine = () =>
  formatDatumISO(new Date(new Date().getFullYear(), 0, 1));
const danas = () => formatDatumISO(new Date());
const jeISODatum = (v: string | null | undefined): v is string =>
  !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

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

interface KretanjeProizvodaProps {
  initialSifra?: string | null;
  initialProizvod?: string | null;
  initialOd?: string | null;
  initialDo?: string | null;
  initialMagacin?: string | null;
}

export function KretanjeProizvoda({
  initialSifra,
  initialProizvod,
  initialOd,
  initialDo,
  initialMagacin,
}: KretanjeProizvodaProps) {
  const [sifra, setSifra] = useState(initialSifra ?? "");
  const [datumOd, setDatumOd] = useState(
    jeISODatum(initialOd) ? initialOd : prviDanGodine(),
  );
  const [datumDo, setDatumDo] = useState(
    jeISODatum(initialDo) ? initialDo : danas(),
  );
  const [ucitanOd, setUcitanOd] = useState(datumOd);
  const [ucitanDo, setUcitanDo] = useState(datumDo);
  const [ucitanaSifra, setUcitanaSifra] = useState<string | null>(null);
  const [nazivProizvoda, setNazivProizvoda] = useState(initialProizvod ?? "");
  const [redovi, setRedovi] = useState<KretanjeRed[]>([]);
  const [loading, setLoading] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);
  const [pretraga, setPretraga] = useState("");
  const [magacin, setMagacin] = useState<0 | 1 | 2>(() => {
    const m = Number(initialMagacin);
    return m === 1 || m === 2 ? m : 0;
  });
  const [sortKolona, setSortKolona] = useState<SortKolona>("kol0");
  const [sortSmjer, setSortSmjer] = useState<"asc" | "desc">("desc");

  const hederBoja = magacin !== 0 ? FILTER_BOJA : PRIMARY;

  const datumOdRef = useRef<HTMLInputElement>(null);
  const datumDoRef = useRef<HTMLInputElement>(null);
  const otvoriPicker = (ref: React.RefObject<HTMLInputElement>) => {
    const input = ref.current;
    if (!input) return;
    if (typeof input.showPicker === "function") input.showPicker();
    else input.focus();
  };

  const ucitaj = () => {
    const s = sifra.trim();
    if (!s || !datumOd || !datumDo) return;
    setLoading(true);
    setGreska(null);
    const od = datumOd;
    const doo = datumDo;
    const q = new URLSearchParams({ sifra: s, datumOd: od, datumDo: doo });
    fetch(`${API_URL}/api/ruc/kretanje-proizvoda?${q.toString()}`, {
      credentials: "include",
    })
      .then((res) => {
        if (!res.ok)
          throw new Error("Greška pri učitavanju kretanja proizvoda");
        return res.json();
      })
      .then((json) => {
        setRedovi(Array.isArray(json.data) ? json.data : []);
        setUcitanOd(od);
        setUcitanDo(doo);
        // Naziv proizvoda iz URL-a važi samo za šifru sa kojom je tab otvoren.
        if (s !== (initialSifra ?? "")) setNazivProizvoda("");
        setUcitanaSifra(s);
      })
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setLoading(false));
  };

  // Tab otvoren iz RUC po proizvodima odmah učitava.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (sifra.trim()) ucitaj();
  }, []);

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

  const jm = useMemo(
    () => [...new Set(redovi.map((r) => r.jm).filter(Boolean))].join(", "),
    [redovi],
  );

  // Redovi nakon filtera magacina, spojeni po kupcu.
  const kupci = useMemo(() => {
    const m = new Map<number, Kupac>();
    for (const r of redovi) {
      if (magacin !== 0 && broj(r.magacin) !== magacin) continue;
      const s = broj(r.sifra_partnera);
      let k = m.get(s);
      if (!k) {
        k = { sifra: s, naziv: r.naziv_partnera ?? "", periodi: [null, null, null] };
        m.set(s, k);
      }
      const per = broj(r.period);
      if (per === 0 && r.naziv_partnera) k.naziv = r.naziv_partnera;
      else if (!k.naziv && r.naziv_partnera) k.naziv = r.naziv_partnera;
      const z = (k.periodi[per] ??= prazanZbir());
      z.kolicina += broj(r.kolicina);
      z.nabavna += broj(r.nabavna_vrednost);
      z.prodajna += broj(r.prodajna_vrednost);
      z.ruc += broj(r.ruc);
    }
    return [...m.values()];
  }, [redovi, magacin]);

  const prikazani = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    const lista = q
      ? kupci.filter(
          (k) => String(k.sifra).includes(q) || k.naziv.toLowerCase().includes(q),
        )
      : [...kupci];
    const vr = (k: Kupac): number | string => {
      switch (sortKolona) {
        case "sifra":
          return k.sifra;
        case "kupac":
          return k.naziv.toLowerCase();
        case "kol0":
          return k.periodi[0]?.kolicina ?? 0;
        case "kol1":
          return k.periodi[1]?.kolicina ?? 0;
        case "kol2":
          return k.periodi[2]?.kolicina ?? 0;
        case "prod0":
          return k.periodi[0]?.prodajna ?? 0;
        case "ruc0":
          return k.periodi[0]?.ruc ?? 0;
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
  }, [kupci, pretraga, sortKolona, sortSmjer]);

  const klikSort = (k: SortKolona) => {
    if (sortKolona === k) setSortSmjer((s) => (s === "asc" ? "desc" : "asc"));
    else {
      setSortKolona(k);
      setSortSmjer(k === "sifra" || k === "kupac" ? "asc" : "desc");
    }
  };
  const sortOznaka = (k: SortKolona) => (sortKolona === k ? sortSmjer : null);

  // Ukupno i broj kupaca po periodu (iz svih prikazanih, ne samo vidljivih).
  const ukupno = useMemo(
    () =>
      PERIODI.map((per) =>
        prikazani.reduce(
          (s, k) => {
            const z = k.periodi[per];
            if (z) {
              s.kolicina += z.kolicina;
              s.nabavna += z.nabavna;
              s.prodajna += z.prodajna;
              s.ruc += z.ruc;
              s.kupaca += 1;
            }
            return s;
          },
          { ...prazanZbir(), kupaca: 0 },
        ),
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

  useEffect(() => {
    if (skrolRef.current) skrolRef.current.scrollTop = 0;
    setSkrolTop(0);
  }, [prikazani]);

  const od = Math.max(0, Math.floor(skrolTop / VISINA_REDA) - OVERSCAN);
  const doIdx = Math.min(
    prikazani.length,
    Math.ceil((skrolTop + visinaOkvira) / VISINA_REDA) + OVERSCAN,
  );

  const inputDatumClass =
    "px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] cursor-pointer";
  const labelClass =
    "block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1";
  const ivica = "border-l-2 border-l-gray-200 dark:border-l-[#3a3158]";
  const sa = (per: number) =>
    `${periodi[per].naziv}: ${formatBroj(ukupno[per].kolicina)}`;

  return (
    <div className="space-y-4">
      {/* Filteri */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className={labelClass}>Šifra proizvoda</span>
            <input
              type="text"
              inputMode="numeric"
              value={sifra}
              onChange={(e) => setSifra(e.target.value.replace(/\D/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && ucitaj()}
              className="px-3 py-2 w-28 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6]"
            />
          </div>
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
            disabled={loading || !sifra.trim() || !datumOd || !datumDo}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
            style={{ background: PRIMARY }}
          >
            <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
            Prikaži
          </button>

          {ucitanaSifra && (
            <div className="self-center pl-2 min-w-0">
              <div className="text-base font-bold text-gray-800 dark:text-[#ede9f6] truncate">
                {nazivProizvoda || `Proizvod ${ucitanaSifra}`}
              </div>
              <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                Šifra {ucitanaSifra}
                {jm && ` · JM: ${jm}`}
              </div>
            </div>
          )}

          <div className="flex-1" />

          <div>
            <span className={labelClass}>Magacin</span>
            <div className="flex gap-1">
              {(
                [
                  [0, "Oba"],
                  [1, "Magacin 1"],
                  [2, "Magacin 2"],
                ] as const
              ).map(([kod, naziv]) => {
                const aktivan = magacin === kod;
                return (
                  <button
                    key={kod}
                    type="button"
                    onClick={() => setMagacin(kod)}
                    className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                      aktivan
                        ? "text-white border-transparent"
                        : "text-gray-600 dark:text-[#c5bfd8] border-gray-200 dark:border-[#3a3158] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                    }`}
                    style={
                      aktivan
                        ? { background: kod === 0 ? PRIMARY : FILTER_BOJA }
                        : {}
                    }
                  >
                    {naziv}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className={labelClass}>Pretraga kupca</span>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={pretraga}
                onChange={(e) => setPretraga(e.target.value)}
                placeholder="Šifra ili naziv kupca..."
                className="pl-8 pr-3 py-2 w-60 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6]"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-4 items-start">
        {/* Rekapitulacija — lijevo */}
        {!loading && !greska && ucitanaSifra && (
          <div className="w-[310px] flex-shrink-0 flex flex-col gap-3">
            <div
              className="rounded-xl px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-white"
              style={{ background: hederBoja }}
            >
              Rekapitulacija {periodi[0].naziv}
            </div>
            <StatTile
              icon={<Package size={16} />}
              vrijednost={`${formatBroj(ukupno[0].kolicina)}${jm ? ` ${jm}` : ""}`}
              naziv="Količina"
              podnaslov={`${sa(1)} · ${sa(2)}`}
              boja={PRIMARY}
            />
            <StatTile
              icon={<Users size={16} />}
              vrijednost={String(ukupno[0].kupaca)}
              naziv="Broj kupaca"
              podnaslov={`${periodi[1].naziv}: ${ukupno[1].kupaca} · ${periodi[2].naziv}: ${ukupno[2].kupaca}`}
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
          </div>
        )}

        <div className="flex-1 min-w-0">
          {!ucitanaSifra && !loading && !greska && (
            <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20 text-gray-300 dark:text-[#3a3158]">
              <Package size={28} />
              <p className="text-sm text-gray-400 dark:text-[#5f5878]">
                Unesite šifru proizvoda i kliknite Prikaži.
              </p>
            </div>
          )}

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

          {!loading && !greska && ucitanaSifra && prikazani.length === 0 && (
            <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20 text-gray-300 dark:text-[#3a3158]">
              <BarChart2 size={28} />
              <p className="text-sm text-gray-400 dark:text-[#5f5878]">
                Nema prodaje ovog proizvoda u izabranom periodu.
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
                      minWidth: 818 + KUPAC_MIN_SIRINA,
                    } as React.CSSProperties
                  }
                >
                  <colgroup>
                    <col style={{ width: 50 }} />
                    <col />
                    {PERIODI.map((p) => (
                      <Fragment3 key={p} />
                    ))}
                  </colgroup>
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <TH colSpan={2} className="!px-px">{""}</TH>
                      {periodi.map((p, i) => (
                        <TH key={i} center colSpan={3}>
                          <span title={p.opis}>{p.naziv}</span>
                        </TH>
                      ))}
                    </tr>
                    <tr>
                      <TH className="!px-px" onClick={() => klikSort("sifra")} sort={sortOznaka("sifra")}>
                        Šifra
                      </TH>
                      <TH onClick={() => klikSort("kupac")} sort={sortOznaka("kupac")}>
                        Kupac
                      </TH>
                      <TH right onClick={() => klikSort("kol0")} sort={sortOznaka("kol0")}>
                        Kol.
                      </TH>
                      <TH right onClick={() => klikSort("prod0")} sort={sortOznaka("prod0")}>
                        Prodajna
                      </TH>
                      <TH right onClick={() => klikSort("ruc0")} sort={sortOznaka("ruc0")}>
                        RUC
                      </TH>
                      <TH right onClick={() => klikSort("kol1")} sort={sortOznaka("kol1")}>
                        Kol.
                      </TH>
                      <TH right>Prodajna</TH>
                      <TH right>RUC</TH>
                      <TH right onClick={() => klikSort("kol2")} sort={sortOznaka("kol2")}>
                        Kol.
                      </TH>
                      <TH right>Prodajna</TH>
                      <TH right>RUC</TH>
                    </tr>
                  </thead>
                  <tbody>
                    {od > 0 && (
                      <tr style={{ height: od * VISINA_REDA }}>
                        <td colSpan={BROJ_KOLONA} />
                      </tr>
                    )}
                    {prikazani.slice(od, doIdx).map((k) => (
                      <tr
                        key={k.sifra}
                        style={{ height: VISINA_REDA }}
                        className="border-b border-gray-200 dark:border-[#3a3158] hover:bg-[#faf9fc] dark:hover:bg-[#1e1a2d]"
                      >
                        <TD className="!px-px">{k.sifra}</TD>
                        <TD bold className="truncate">
                          <span title={k.naziv}>{k.naziv}</span>
                        </TD>
                        {k.periodi.map((z, i) => (
                          <PeriodCelije
                            key={i}
                            z={z}
                            istakni={i === 0}
                            ivica={ivica}
                          />
                        ))}
                      </tr>
                    ))}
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
                      <TD bold className="truncate">
                        Ukupno · {prikazani.length} kupaca
                      </TD>
                      {ukupno.map((z, i) => (
                        <PeriodCelije key={i} z={z} istakni bold ivica={ivica} />
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Tri kolone jednog perioda u <colgroup>: količina, prodajna, RUC.
function Fragment3() {
  return (
    <>
      <col style={{ width: 80 }} />
      <col style={{ width: 90 }} />
      <col style={{ width: 86 }} />
    </>
  );
}

// Ćelije jednog perioda: količina, prodajna, RUC.
function PeriodCelije({
  z,
  istakni,
  bold,
  ivica,
}: {
  z: Zbir | null;
  istakni?: boolean;
  bold?: boolean;
  ivica: string;
}) {
  const crveno = (z?.ruc ?? 0) < 0 ? { color: "#ef4444" } : undefined;
  return (
    <>
      <TD
        right
        bold={istakni || bold}
        className={ivica}
        style={istakni ? { color: PRIMARY } : undefined}
      >
        {z ? formatBroj(z.kolicina) : ""}
      </TD>
      <TD right bold={bold}>
        {z ? formatBroj(z.prodajna) : ""}
      </TD>
      <TD right bold={bold} style={crveno}>
        {z ? formatBroj(z.ruc) : ""}
      </TD>
    </>
  );
}
