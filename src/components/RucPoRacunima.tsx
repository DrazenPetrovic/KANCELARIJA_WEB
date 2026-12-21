import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart2,
  Loader2,
  Percent,
  Receipt,
  RefreshCcw,
  Search,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";
// Virtualizacija tabele — fiksna visina reda (px) i broj redova van ekrana.
const VISINA_REDA = 40;
const OVERSCAN = 15;
// Minimalna širina kolone Partner (px); zbir ostalih kolona je 988 (+70 za
// "Vrsta art."), vidi <colgroup>.
const PARTNER_MIN_SIRINA = 245;
// Boja hedera kad je bar jedna podgrupa isključena (isto kao Poslovanje).
const FILTER_BOJA = "#D9822B";

// GET /api/racuni/podgrupe — isto kao u PoslovanjeDnevno.tsx.
interface RacunPodgrupa {
  sifra_podgrupe: number;
  opis_podgrupe: string;
}

// Red sa erp.ruc_po_racunima_pregled (prvi result set).
interface RucRed {
  sifra_tabele: number;
  broj_racuna: number;
  vrsta_racuna: number;
  vrsta_racuna_pod: number | null;
  datum_racuna: string;
  sifra_partnera: number;
  naziv_partnera: string;
  napomena: string | null;
  vrsta_artikla: number | null;
  nabavna_vrednost: number;
  prodajna_vrednost: number;
  pdv: number;
  ruc_1: number;
  ruc_1_proc: number | null;
  vrednost_proizvoda: number;
  ruc_2: number;
  ruc_2_proc: number | null;
  ruc: number;
  ruc_proc: number | null;
}

// Drugi result set — broj računa po vrstama.
interface BrojeviRacuna {
  ukupan_broj_racuna: number;
  broj_ziralnih: number;
  broj_ziralnih_ko: number;
  broj_gotovinskih: number;
  broj_gotovinskih_ko: number;
  broj_razni_kupac: number;
  broj_razni_kupac_ko: number;
}

// vrsta_racuna_novi: 1 gotovinski, 2 žiralni, 3 gotovinski KO, 4 žiralni KO.
const VRSTE_RACUNA: { kod: number; naziv: string; kratko: string }[] = [
  { kod: 1, naziv: "Gotovinski", kratko: "MP" },
  { kod: 2, naziv: "Žiralni", kratko: "VP" },
  { kod: 3, naziv: "Gotovinski KO", kratko: "MP KO" },
  { kod: 4, naziv: "Žiralni KO", kratko: "VP KO" },
];
const jeKO = (vrsta: number) => vrsta === 3 || vrsta === 4;
// q_racun_po.vrsta: 1 = proizvodi, 2 = roba.
const nazivVrsteArtikla = (v: number | null) =>
  v === 2 ? "Roba" : v === 1 ? "Proizvodi" : String(v ?? 0);

// MP = gotovinski (1, 3), VP = žiralni (2, 4).
const jeMP = (vrsta: number) => vrsta === 1 || vrsta === 3;

const broj = (v: unknown) => Number(v ?? 0) || 0;

const formatBroj = (v: number | null | undefined) =>
  broj(v)
    .toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, " ");

const formatIznos = (v: number | null | undefined) => `${formatBroj(v)} KM`;

const formatProc = (v: number | null | undefined) =>
  `${formatBroj(isFinite(Number(v)) ? v : 0)} %`;

const procenat = (dio: number, osnova: number) =>
  osnova !== 0 ? (dio / osnova) * 100 : null;

// Lokalni datum kao yyyy-MM-dd (bez prolaska kroz UTC).
const formatDatumISO = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const prviDanMjeseca = () => {
  const d = new Date();
  return formatDatumISO(new Date(d.getFullYear(), d.getMonth(), 1));
};
const danas = () => formatDatumISO(new Date());

const formatDatumDMY = (v: string | undefined | null): string | null => {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}.`;
};

const TH = ({
  children,
  right,
}: {
  children: React.ReactNode;
  right?: boolean;
}) => (
  <th
    className={`sticky top-0 z-10 px-1.5 py-2 text-[9px] font-bold uppercase tracking-wide whitespace-nowrap truncate text-white ${right ? "text-right" : "text-left"}`}
    // --heder postavlja tabela: narandžasto kad je neka podgrupa isključena.
    style={{ background: `var(--heder, ${PRIMARY})` }}
  >
    {children}
  </th>
);

const TD = ({
  children,
  right,
  bold,
  className = "",
  style,
}: {
  children: React.ReactNode;
  right?: boolean;
  bold?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) => (
  <td
    className={`px-1.5 py-2.5 whitespace-nowrap ${right ? "text-right" : "text-left"} ${bold ? "font-bold text-gray-800 dark:text-[#ede9f6]" : "text-gray-600 dark:text-[#c5bfd8]"} ${className}`}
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
    <div className="flex items-center gap-3 bg-white dark:bg-[#261f38] rounded-2xl shadow-sm px-4 py-3 flex-1 min-w-[170px] border border-gray-100 dark:border-[#2d2648]">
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

export function RucPoRacunima() {
  const [datumOd, setDatumOd] = useState(prviDanMjeseca());
  const [datumDo, setDatumDo] = useState(danas());
  // false = jedan red po računu; true = red po računu i vrsti (roba/proizvodi).
  const [razdvoji, setRazdvoji] = useState(false);
  const [redovi, setRedovi] = useState<RucRed[]>([]);
  const [brojevi, setBrojevi] = useState<BrojeviRacuna | null>(null);
  const [ucitanoPoVrsti, setUcitanoPoVrsti] = useState(false);
  const [loading, setLoading] = useState(true);
  const [greska, setGreska] = useState<string | null>(null);
  const [pretraga, setPretraga] = useState("");
  // Prazan skup = sve vrste računa.
  const [vrsteFilter, setVrsteFilter] = useState<Set<number>>(new Set());
  const [podgrupe, setPodgrupe] = useState<RacunPodgrupa[]>([]);
  // Podgrupe isključene u listi desno — ne prikazuju se i ne sabiraju.
  const [iskljucene, setIskljucene] = useState<Set<number>>(new Set());
  const hederBoja = iskljucene.size > 0 ? FILTER_BOJA : PRIMARY;

  const prebaciPodgrupu = (sifra: number) =>
    setIskljucene((prev) => {
      const s = new Set(prev);
      if (s.has(sifra)) s.delete(sifra);
      else s.add(sifra);
      return s;
    });

  useEffect(() => {
    fetch(`${API_URL}/api/racuni/podgrupe`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) =>
        setPodgrupe(
          [...((json?.data ?? []) as RacunPodgrupa[])].sort(
            (a, b) => Number(a.sifra_podgrupe) - Number(b.sifra_podgrupe),
          ),
        ),
      )
      .catch(() => {});
  }, []);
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
    const zahtjevPoVrsti = razdvoji;
    fetch(
      `${API_URL}/api/ruc/po-racunima?datumOd=${datumOd}&datumDo=${datumDo}&poVrsti=${zahtjevPoVrsti ? 1 : 0}`,
      { credentials: "include" },
    )
      .then((res) => {
        if (!res.ok) throw new Error("Greška pri učitavanju RUC-a po računima");
        return res.json();
      })
      .then((json) => {
        setRedovi(json.data?.redovi ?? []);
        setBrojevi(json.data?.brojevi ?? null);
        setUcitanoPoVrsti(zahtjevPoVrsti);
      })
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setLoading(false));
  };

  // Uključivanje/isključivanje razdvajanja odmah ponovo učitava.
  useEffect(ucitaj, [razdvoji]);

  const toggleVrsta = (kod: number) =>
    setVrsteFilter((prev) => {
      const s = new Set(prev);
      if (s.has(kod)) s.delete(kod);
      else s.add(kod);
      return s;
    });

  const filtrirani = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    return redovi.filter((r) => {
      if (iskljucene.has(broj(r.vrsta_racuna_pod))) return false;
      if (vrsteFilter.size > 0 && !vrsteFilter.has(broj(r.vrsta_racuna)))
        return false;
      if (!q) return true;
      return (
        String(r.broj_racuna).includes(q) ||
        String(r.sifra_partnera).includes(q) ||
        (r.naziv_partnera ?? "").toLowerCase().includes(q) ||
        (r.napomena ?? "").toLowerCase().includes(q)
      );
    });
  }, [redovi, pretraga, vrsteFilter, iskljucene]);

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
  }, [loading, greska, filtrirani.length > 0]);

  // Novi filter/pretraga/učitavanje — nazad na vrh.
  useEffect(() => {
    if (skrolRef.current) skrolRef.current.scrollTop = 0;
    setSkrolTop(0);
  }, [filtrirani]);

  // Tačan broj kolona za prazne redove virtualizacije — veći colSpan bi u
  // table-fixed napravio "fantomske" kolone (prazan blok desno).
  const brojKolona = ucitanoPoVrsti ? 15 : 14;
  const od = Math.max(0, Math.floor(skrolTop / VISINA_REDA) - OVERSCAN);
  const doIdx = Math.min(
    filtrirani.length,
    Math.ceil((skrolTop + visinaOkvira) / VISINA_REDA) + OVERSCAN,
  );

  const ukupno = useMemo(() => {
    const z = filtrirani.reduce(
      (s, r) => ({
        nabavna: s.nabavna + broj(r.nabavna_vrednost),
        prodajna: s.prodajna + broj(r.prodajna_vrednost),
        pdv: s.pdv + broj(r.pdv),
        ruc1: s.ruc1 + broj(r.ruc_1),
        vrProizvoda: s.vrProizvoda + broj(r.vrednost_proizvoda),
        ruc2: s.ruc2 + broj(r.ruc_2),
        ruc: s.ruc + broj(r.ruc),
      }),
      {
        nabavna: 0,
        prodajna: 0,
        pdv: 0,
        ruc1: 0,
        vrProizvoda: 0,
        ruc2: 0,
        ruc: 0,
      },
    );
    const racuna = new Set(filtrirani.map((r) => r.sifra_tabele)).size;
    return { ...z, racuna };
  }, [filtrirani]);

  const nazivVrste = (kod: number) =>
    VRSTE_RACUNA.find((v) => v.kod === kod)?.kratko ?? String(kod);

  const inputDatumClass =
    "px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] cursor-pointer";
  const labelClass =
    "block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1";

  const brojeviTekst = brojevi
    ? `MP ${broj(brojevi.broj_gotovinskih)} · VP ${broj(brojevi.broj_ziralnih)} · KO ${
        broj(brojevi.broj_gotovinskih_ko) + broj(brojevi.broj_ziralnih_ko)
      }`
    : undefined;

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

          <label className="flex items-center gap-2 px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-[#3a3158] cursor-pointer select-none text-gray-700 dark:text-[#c5bfd8]">
            <input
              type="checkbox"
              checked={razdvoji}
              onChange={(e) => setRazdvoji(e.target.checked)}
              disabled={loading}
              className="accent-[#785E9E]"
            />
            Razdvoji robu i proizvode
          </label>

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
            <span className={labelClass}>Vrsta računa</span>
            <div className="flex gap-1">
              {VRSTE_RACUNA.map((v) => {
                const aktivan = vrsteFilter.has(v.kod);
                return (
                  <button
                    key={v.kod}
                    type="button"
                    onClick={() => toggleVrsta(v.kod)}
                    title={v.naziv}
                    className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                      aktivan
                        ? "text-white border-transparent"
                        : "text-gray-600 dark:text-[#c5bfd8] border-gray-200 dark:border-[#3a3158] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                    }`}
                    style={aktivan ? { background: PRIMARY } : {}}
                  >
                    {v.kratko}
                  </button>
                );
              })}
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
                placeholder="Broj računa, partner, napomena..."
                className="pl-8 pr-3 py-2 w-64 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6]"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-3 items-start">
      {/* Rekapitulacija — lijevo */}
      {!loading && !greska && (
        <div className="w-60 flex-shrink-0 flex flex-col gap-3">
          <div
            className="rounded-xl px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-white"
            style={{ background: hederBoja }}
          >
            Rekapitulacija
          </div>
          <StatTile
            icon={<Receipt size={16} />}
            vrijednost={String(ukupno.racuna)}
            naziv="Broj računa"
            podnaslov={brojeviTekst}
            boja={PRIMARY}
          />
          <StatTile
            icon={<ShoppingCart size={16} />}
            vrijednost={formatIznos(ukupno.nabavna)}
            naziv="Nabavna vrijednost"
            boja={PRIMARY}
          />
          <StatTile
            icon={<TrendingUp size={16} />}
            vrijednost={formatIznos(ukupno.prodajna)}
            naziv="Prodajna vrijednost (VP)"
            boja={PRIMARY}
          />
          <StatTile
            icon={<BarChart2 size={16} />}
            vrijednost={formatIznos(ukupno.ruc1)}
            naziv="RUC distr."
            podnaslov={formatProc(procenat(ukupno.ruc1, ukupno.nabavna))}
            boja={ukupno.ruc1 < 0 ? "#ef4444" : PRIMARY}
          />
          <StatTile
            icon={<BarChart2 size={16} />}
            vrijednost={formatIznos(ukupno.ruc2)}
            naziv="RUC proiz."
            podnaslov={formatProc(procenat(ukupno.ruc2, ukupno.vrProizvoda))}
            boja={ukupno.ruc2 < 0 ? "#ef4444" : PRIMARY}
          />
          <StatTile
            icon={<BarChart2 size={16} />}
            vrijednost={formatIznos(ukupno.ruc)}
            naziv="RUC ukupno"
            boja={ukupno.ruc < 0 ? "#ef4444" : ACCENT}
          />
          <StatTile
            icon={<Percent size={16} />}
            vrijednost={formatProc(procenat(ukupno.ruc, ukupno.nabavna))}
            naziv="RUC %"
            boja={ukupno.ruc < 0 ? "#ef4444" : ACCENT}
          />
          {brojevi &&
            broj(brojevi.broj_razni_kupac) +
              broj(brojevi.broj_razni_kupac_ko) >
              0 && (
              <div className="text-xs text-gray-400 dark:text-[#5f5878] px-1">
                Razni kupac: <strong>{broj(brojevi.broj_razni_kupac)}</strong>{" "}
                gotovinskih,{" "}
                <strong>{broj(brojevi.broj_razni_kupac_ko)}</strong> KO
                <br />
                Ukupno računa u periodu:{" "}
                <strong>{broj(brojevi.ukupan_broj_racuna)}</strong>
              </div>
            )}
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

      {!loading && !greska && filtrirani.length === 0 && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20 text-gray-300 dark:text-[#3a3158]">
          <BarChart2 size={28} />
          <p className="text-sm text-gray-400 dark:text-[#5f5878]">
            Nema podataka za izabrani period.
          </p>
        </div>
      )}

      {!loading && !greska && filtrirani.length > 0 && (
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
                  // Partner nikad uži od PARTNER_MIN_SIRINA (ostale su fiksne).
                  minWidth:
                    988 + (ucitanoPoVrsti ? 70 : 0) + PARTNER_MIN_SIRINA,
                } as React.CSSProperties
              }
            >
              {/* Fiksne širine — kolone se ne pomjeraju dok se skroluje
                  (virtualizacija crta samo vidljive redove). Partner uzima ostatak. */}
              <colgroup>
                <col style={{ width: 78 }} />
                <col style={{ width: 52 }} />
                <col style={{ width: 52 }} />
                <col />
                {ucitanoPoVrsti && <col style={{ width: 70 }} />}
                <col style={{ width: 86 }} />
                <col style={{ width: 86 }} />
                <col style={{ width: 76 }} />
                <col style={{ width: 82 }} />
                <col style={{ width: 78 }} />
                <col style={{ width: 86 }} />
                <col style={{ width: 80 }} />
                <col style={{ width: 78 }} />
                <col style={{ width: 86 }} />
                <col style={{ width: 68 }} />
              </colgroup>
              <thead>
                <tr>
                  <TH>Datum</TH>
                  <TH right>Broj</TH>
                  <TH>Vrsta</TH>
                  <TH>Partner</TH>
                  {ucitanoPoVrsti && <TH>Vrsta art.</TH>}
                  <TH right>Nabavna</TH>
                  <TH right>Prodajna</TH>
                  <TH right>PDV</TH>
                  <TH right>RUC distr.</TH>
                  <TH right>RUC distr. %</TH>
                  <TH right>Vred. proiz.</TH>
                  <TH right>RUC proiz.</TH>
                  <TH right>RUC proiz. %</TH>
                  <TH right>RUC</TH>
                  <TH right>RUC %</TH>
                </tr>
              </thead>
              <tbody>
                {od > 0 && (
                  <tr style={{ height: od * VISINA_REDA }}>
                    <td colSpan={brojKolona} />
                  </tr>
                )}
                {filtrirani.slice(od, doIdx).map((r, k) => {
                  const i = od + k;
                  const vrsta = broj(r.vrsta_racuna);
                  const ko = jeKO(vrsta);
                  const mp = jeMP(vrsta);
                  const ruc = broj(r.ruc);
                  // Kad je razdvojeno po robi/proizvodima, redovi istog
                  // računa (više od jednog) dobijaju zajednički okvir.
                  const prvi =
                    i === 0 ||
                    filtrirani[i - 1].sifra_tabele !== r.sifra_tabele;
                  const zadnji =
                    i === filtrirani.length - 1 ||
                    filtrirani[i + 1].sifra_tabele !== r.sifra_tabele;
                  const uGrupi = ucitanoPoVrsti && !(prvi && zadnji);
                  const okvir = uGrupi
                    ? [
                        "[&>td:first-child]:border-l-2 [&>td:first-child]:border-l-[#785E9E]",
                        "[&>td:last-child]:border-r-2 [&>td:last-child]:border-r-[#785E9E]",
                        prvi ? "[&>td]:border-t-2 [&>td]:border-t-[#785E9E]" : "",
                        zadnji ? "[&>td]:border-b-2 [&>td]:border-b-[#785E9E]" : "",
                      ].join(" ")
                    : "";
                  return (
                    <tr
                      key={`${r.sifra_tabele}-${r.vrsta_artikla ?? ""}-${i}`}
                      style={{ height: VISINA_REDA }}
                      className={`border-b border-gray-200 dark:border-[#3a3158] hover:[&>td]:bg-black/[0.04] dark:hover:[&>td]:bg-white/[0.04] ${
                        mp
                          ? "bg-[#f3eefa] dark:bg-[#2a2240]"
                          : "bg-[#eef7e4] dark:bg-[#1f2a1c]"
                      } ${ko ? "[&>td]:!text-red-600 dark:[&>td]:!text-red-400" : ""} ${okvir}`}
                    >
                      <TD>{formatDatumDMY(r.datum_racuna)}</TD>
                      <TD right bold>
                        {r.broj_racuna}
                      </TD>
                      <TD>
                        <span
                          className="text-[9px] font-bold px-1.5 py-0.5 rounded"
                          style={{
                            background: mp ? `${PRIMARY}26` : `${ACCENT}33`,
                            color: ko ? "#dc2626" : mp ? PRIMARY : "#4d7c0f",
                          }}
                        >
                          {nazivVrste(vrsta)}
                        </span>
                      </TD>
                      <TD className="truncate">
                        <span title={r.napomena ?? undefined}>
                          {r.naziv_partnera}
                        </span>
                        <span
                          className={`ml-2 text-[10px] ${ko ? "" : "text-gray-400 dark:text-[#5f5878]"}`}
                        >
                          {r.sifra_partnera}
                        </span>
                      </TD>
                      {ucitanoPoVrsti && (
                        <TD>{nazivVrsteArtikla(r.vrsta_artikla)}</TD>
                      )}
                      <TD right>{formatBroj(r.nabavna_vrednost)}</TD>
                      <TD right>{formatBroj(r.prodajna_vrednost)}</TD>
                      <TD right>{formatBroj(r.pdv)}</TD>
                      <TD right>{formatBroj(r.ruc_1)}</TD>
                      <TD right>{formatProc(r.ruc_1_proc)}</TD>
                      <TD right>{formatBroj(r.vrednost_proizvoda)}</TD>
                      <TD right>{formatBroj(r.ruc_2)}</TD>
                      <TD right>{formatProc(r.ruc_2_proc)}</TD>
                      <TD right bold style={{ color: PRIMARY }}>
                        {formatBroj(ruc)}
                      </TD>
                      <TD right bold style={{ color: PRIMARY }}>
                        {formatProc(r.ruc_proc)}
                      </TD>
                    </tr>
                  );
                })}
                {doIdx < filtrirani.length && (
                  <tr
                    style={{
                      height: (filtrirani.length - doIdx) * VISINA_REDA,
                    }}
                  >
                    <td colSpan={brojKolona} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>

      {/* Podgrupe računa — desno; isključene se ne prikazuju i ne sabiraju */}
      <div className="w-52 flex-shrink-0 flex flex-col gap-3">
        <div
          className="rounded-xl px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-white"
          style={{ background: hederBoja }}
        >
          Podgrupe računa
        </div>
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm py-2">
          {podgrupe.length === 0 ? (
            <div className="px-4 py-3 text-sm text-gray-400 dark:text-[#5f5878]">
              Nema podgrupa.
            </div>
          ) : (
            podgrupe.map((p) => {
              const sifra = Number(p.sifra_podgrupe);
              return (
                <label
                  key={sifra}
                  className="flex items-center gap-2.5 px-4 py-1.5 cursor-pointer hover:bg-[#faf9fc] dark:hover:bg-[#1e1a2d] text-sm text-gray-700 dark:text-[#c5bfd8]"
                >
                  <input
                    type="checkbox"
                    checked={!iskljucene.has(sifra)}
                    onChange={() => prebaciPodgrupu(sifra)}
                    className="w-4 h-4 cursor-pointer"
                    style={{ accentColor: PRIMARY }}
                  />
                  <span className="truncate">{p.opis_podgrupe}</span>
                  <span className="ml-auto text-xs text-gray-400 dark:text-[#5f5878]">
                    {sifra}
                  </span>
                </label>
              );
            })
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
