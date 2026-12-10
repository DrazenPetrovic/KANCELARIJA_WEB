import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Printer, RefreshCw, Search } from "lucide-react";
import { usePrint } from "../context/PrintContext";
import { PrenosM1M2Template } from "../print/templates/PrenosM1M2Template";

// Pregled proizvodnje sa finansijama: prenos iz magacina 1 u magacin 2
// (proizvodna / transferna / VPC), grupisano po radnom nalogu.

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";

// ── Tipovi ─────────────────────────────────────────────────────────────
interface PrenosM1M2 {
  kljuc?: string; // prenos podijeljen po RN: "sifra_tabele-RN"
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
  // Period za koji su podaci stvarno učitani (za štampu) — datumi u poljima
  // mogu biti promijenjeni bez klika na "Prikaži".
  const [ucitaniPeriod, setUcitaniPeriod] = useState({ od, do: doDatuma });

  const ucitaj = async () => {
    setLoading(true);
    setError(null);
    setUcitaniPeriod({ od, do: doDatuma });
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

  return {
    od,
    setOd,
    doDatuma,
    setDoDatuma,
    data,
    loading,
    error,
    ucitaj,
    ucitaniPeriod,
  };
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
  onStampa,
}: {
  onStampa?: () => void;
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
      {onStampa && (
        <button
          type="button"
          onClick={onStampa}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold border disabled:opacity-50"
          style={{ borderColor: PRIMARY, color: PRIMARY }}
        >
          <Printer size={14} />
          Štampa
        </button>
      )}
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
    return {
      proizvodna,
      transferna,
      vpc,
      razlika: transferna - proizvodna,
      razlikaVpc: vpc - transferna,
    };
  }, [filtrirani]);

  // Grupisanje po RN (prenosi bez RN se grupišu po datumu)
  const grupe = useMemo(() => {
    const m = new Map<
      string,
      {
        kljuc: string;
        rn: string;
        datum: string;
        stavke: PrenosM1M2[];
        proizvodna: number;
        transferna: number;
        vpc: number;
      }
    >();
    for (const r of filtrirani) {
      const datum = r.datum_prebacivanja.split(" ")[0];
      const kljuc = r.brojevi_rn || `bez-${datum}`;
      let g = m.get(kljuc);
      if (!g) {
        g = {
          kljuc,
          rn: r.brojevi_rn,
          datum: r.datum_prebacivanja,
          stavke: [],
          proizvodna: 0,
          transferna: 0,
          vpc: 0,
        };
        m.set(kljuc, g);
      }
      if (r.datum_prebacivanja < g.datum) g.datum = r.datum_prebacivanja;
      g.stavke.push(r);
      g.proizvodna += r.vrijednost_proizvodna;
      g.transferna += r.vrijednost_transferna;
      g.vpc += r.vrijednost_vpc;
    }
    // svaki RN je posebna grupa: novije prvo, pa veći broj RN
    return Array.from(m.values()).sort(
      (a, b) =>
        b.datum.localeCompare(a.datum) ||
        (Number(b.rn) || 0) - (Number(a.rn) || 0),
    );
  }, [filtrirani]);

  // broj stvarnih prenosa (jedan prenos može biti podijeljen na više RN)
  const brojPrenosa = useMemo(
    () => new Set(filtrirani.map((r) => r.sifra_tabele)).size,
    [filtrirani],
  );

  const { openPrint } = usePrint();
  const stampaj = () => {
    const od = formatDatum(p.ucitaniPeriod.od);
    const doD = formatDatum(p.ucitaniPeriod.do);
    openPrint({
      title: `Prenos M1-M2 ${od} - ${doD}`,
      orientation: "landscape",
      format: "A4",
      component: (
        <PrenosM1M2Template
          od={od}
          do={doD}
          filter={pretraga.trim() ? `Pretraga: "${pretraga.trim()}"` : ""}
          brojPrenosa={brojPrenosa}
          grupe={grupe.map((g) => ({
            datum: formatDatum(g.datum),
            rn: g.rn || "bez RN",
            brojProizvoda: g.stavke.length,
            vrijednostProizvodna: fmt(g.proizvodna),
            vrijednostTransferna: fmt(g.transferna),
            vrijednostVpc: fmt(g.vpc),
            razlika: fmt(g.transferna - g.proizvodna),
            razlikaVpc: fmt(g.vpc - g.transferna),
            stavke: g.stavke.map((r) => ({
              naziv: r.naziv_proizvoda,
              sifra: String(r.sifra_proizvoda),
              jm: r.jm,
              kolicina: fmt(r.kolicina, 3),
              proizvodnaCijena: fmt(r.proizvodna_cijena, 5),
              vrijednostProizvodna: fmt(r.vrijednost_proizvodna),
              transfernaCijena: fmt(r.transferna_cijena, 5),
              vrijednostTransferna: fmt(r.vrijednost_transferna),
              vpc: fmt(r.vpc),
              vrijednostVpc: fmt(r.vrijednost_vpc),
              razlika: fmt(r.vrijednost_transferna - r.vrijednost_proizvodna),
              razlikaVpc: fmt(r.vrijednost_vpc - r.vrijednost_transferna),
            })),
          }))}
          ukupno={{
            proizvodna: fmt(zbir.proizvodna),
            transferna: fmt(zbir.transferna),
            vpc: fmt(zbir.vpc),
            razlika: fmt(zbir.razlika),
            razlikaVpc: fmt(zbir.razlikaVpc),
          }}
        />
      ),
    });
  };

  return (
    <div className="space-y-4">
      <Filter
        {...p}
        pretraga={pretraga}
        setPretraga={setPretraga}
        placeholder="Broj RN, šifra ili naziv proizvoda..."
        onStampa={stampaj}
      />

      <div className="flex items-start gap-4">
        {/* Rekapitulacija — lijevo od tabele */}
        <div className="w-60 shrink-0 flex flex-col gap-3">
          <Kartica naziv="Broj RN grupa" vrijednost={String(grupe.length)} />
          <Kartica
            naziv="Broj prenosa"
            vrijednost={String(brojPrenosa)}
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
          <Kartica
            naziv="Razlika VPC − transferna"
            vrijednost={fmt(zbir.razlikaVpc)}
            boja={zbir.razlikaVpc < 0 ? "#ef4444" : "#5f8f2a"}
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
                      <TH right>Razl. T − P</TH>
                      <TH right>Razl. VPC − T</TH>
                    </tr>
                  </thead>
                  <tbody>
                    {filtrirani.length === 0 && (
                      <tr>
                        <td
                          colSpan={13}
                          className="px-3 py-8 text-center text-sm text-gray-400 dark:text-[#5f5878]"
                        >
                          Nema prenosa u periodu.
                        </td>
                      </tr>
                    )}
                    {grupe.map((g) => {
                      const razlikaG = g.transferna - g.proizvodna;
                      const razlikaVpcG = g.vpc - g.transferna;
                      return (
                        <Fragment key={g.kljuc}>
                          {/* Red grupe (RN) — naglašen; proizvodi su uvijek prikazani ispod */}
                          <tr className="border-t-2 border-[#785E9E] bg-[#ede8f5] dark:bg-[#312a50] [&>td]:py-1.5">
                            <TD bold className="border-l-4 border-[#785E9E]">
                              {formatDatum(g.datum)}
                            </TD>
                            {/* RN se lomi u više redova kad ima više naloga */}
                            <TD
                              bold
                              className="!whitespace-normal min-w-[90px]"
                            >
                              {g.rn || "bez RN"}
                            </TD>
                            <TD className="w-full text-xs !text-[#785E9E] dark:!text-[#b9a6dc]">
                              {g.stavke.length}{" "}
                              {g.stavke.length === 1 ? "proizvod" : "proizvoda"}
                            </TD>
                            <TD />
                            <TD />
                            <TD />
                            <TD right bold>
                              {fmt(g.proizvodna)}
                            </TD>
                            <TD />
                            <TD right bold>
                              {fmt(g.transferna)}
                            </TD>
                            <TD />
                            <TD right bold>
                              {fmt(g.vpc)}
                            </TD>
                            <TD right bold className={razlikaKlasa(razlikaG)}>
                              {fmt(razlikaG)}
                            </TD>
                            <TD
                              right
                              bold
                              className={razlikaKlasa(razlikaVpcG)}
                            >
                              {fmt(razlikaVpcG)}
                            </TD>
                          </tr>
                          {g.stavke.map((r) => {
                            const razlika =
                              r.vrijednost_transferna - r.vrijednost_proizvodna;
                            return (
                              <tr
                                key={r.kljuc ?? r.sifra_tabele}
                                className="border-b border-gray-100 dark:border-[#2d2648] [&>td]:py-0.5 text-xs hover:bg-purple-50/60 dark:hover:bg-[#2d2648]"
                              >
                                <TD />
                                <TD />
                                <TD bold className="!whitespace-normal">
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
                                <TD right className={razlikaKlasa(razlika)}>
                                  {fmt(razlika)}
                                </TD>
                                <TD
                                  right
                                  className={razlikaKlasa(
                                    r.vrijednost_vpc - r.vrijednost_transferna,
                                  )}
                                >
                                  {fmt(
                                    r.vrijednost_vpc - r.vrijednost_transferna,
                                  )}
                                </TD>
                              </tr>
                            );
                          })}
                        </Fragment>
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
                        <TD
                          right
                          bold
                          className={razlikaKlasa(zbir.razlikaVpc)}
                        >
                          {fmt(zbir.razlikaVpc)}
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
