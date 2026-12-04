import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Loader2, Search } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";

// Red iz erp.partneri_dugovanja_zbirno.
interface DugRed {
  sifra_kup_z: number;
  Naziv_partnera: string | null;
  Ukupan_dug: number | string | null;
  Dug_petnaest: number | string | null;
  Dug_dvadesetcetiri: number | string | null;
  Dug_trideset: number | string | null;
  Dug_sezdeset: number | string | null;
  Dug_stodvadeset: number | string | null;
  pripada_radniku: number | null;
  Naziv_radnika: string | null;
  Najstariji_racun: string | null;
}

interface Komercijalista {
  sifra_radnika: number;
  naziv_radnika: string;
}

type IznosKljuc =
  | "Ukupan_dug"
  | "Dug_petnaest"
  | "Dug_dvadesetcetiri"
  | "Dug_trideset"
  | "Dug_sezdeset"
  | "Dug_stodvadeset";

type SortKljuc = IznosKljuc | "sifra_kup_z" | "Naziv_partnera" | "Naziv_radnika" | "Najstariji_racun";

const IZNOSI: { kljuc: IznosKljuc; naziv: string }[] = [
  { kljuc: "Ukupan_dug", naziv: "Ukupan dug" },
  { kljuc: "Dug_petnaest", naziv: "Preko 15 d" },
  { kljuc: "Dug_dvadesetcetiri", naziv: "Preko 24 d" },
  { kljuc: "Dug_trideset", naziv: "Preko 30 d" },
  { kljuc: "Dug_sezdeset", naziv: "Preko 60 d" },
  { kljuc: "Dug_stodvadeset", naziv: "Preko 120 d" },
];

// Početni redoslijed: najprije najveći dug preko 120 dana, pa preko 60,
// pa preko 24, pa ukupan dug (svaki sljedeći kad su prethodni jednaki).
const POCETNI_SORT: IznosKljuc[] = [
  "Dug_stodvadeset",
  "Dug_sezdeset",
  "Dug_dvadesetcetiri",
  "Ukupan_dug",
];

const broj = (v:number | string | null | undefined) => Number(v ?? 0) || 0;

const formatIznos = (v: number) =>
  v.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDatum = (v: string | null) => {
  if (!v) return "–";
  const [godina, mjesec, dan] = String(v).slice(0, 10).split("-");
  return `${dan}.${mjesec}.${godina}.`;
};

export function PartneriDugovanja() {
  const [filter, setFilter] = useState("0");
  const [data, setData] = useState<DugRed[]>([]);
  const [komercijalisti, setKomercijalisti] = useState<Komercijalista[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pretraga, setPretraga] = useState("");
  // kljuc null = početni redoslijed (vidi POCETNI_SORT).
  const [sort, setSort] = useState<{ kljuc: SortKljuc | null; opadajuce: boolean }>({
    kljuc: null,
    opadajuce: true,
  });

  useEffect(() => {
    fetch(`${API_URL}/api/partneri/komercijalisti`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => setKomercijalisti(j.data ?? []))
      .catch(() => setKomercijalisti([]));
  }, []);

  useEffect(() => {
    let otkazano = false;
    setLoading(true);
    setError(null);
    fetch(`${API_URL}/api/partneri/dugovanja?sifra=${filter}`, { credentials: "include" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.success) throw new Error(j.error || "Greška pri učitavanju dugovanja");
        return j.data as DugRed[];
      })
      .then((rows) => !otkazano && setData(rows ?? []))
      .catch((e: Error) => {
        if (!otkazano) {
          setData([]);
          setError(e.message);
        }
      })
      .finally(() => !otkazano && setLoading(false));
    return () => {
      otkazano = true;
    };
  }, [filter]);

  const filtrirani = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    const lista = q
      ? data.filter(
          (r) =>
            String(r.sifra_kup_z).includes(q) ||
            (r.Naziv_partnera ?? "").toLowerCase().includes(q) ||
            (r.Naziv_radnika ?? "").toLowerCase().includes(q),
        )
      : data;
    const { kljuc, opadajuce } = sort;
    const smjer = opadajuce ? -1 : 1;
    if (kljuc === null) {
      return [...lista].sort((a, b) => {
        for (const k of POCETNI_SORT) {
          const razlika = broj(b[k]) - broj(a[k]);
          if (razlika !== 0) return razlika;
        }
        return 0;
      });
    }
    return [...lista].sort((a, b) => {
      if (kljuc === "Naziv_partnera" || kljuc === "Naziv_radnika" || kljuc === "Najstariji_racun") {
        return smjer * String(a[kljuc] ?? "").localeCompare(String(b[kljuc] ?? ""), "sr");
      }
      return smjer * (broj(a[kljuc]) - broj(b[kljuc]));
    });
  }, [data, pretraga, sort]);

  const ukupno = useMemo(() => {
    const u = {} as Record<IznosKljuc, number>;
    for (const { kljuc } of IZNOSI) {
      u[kljuc] = filtrirani.reduce((s, r) => s + broj(r[kljuc]), 0);
    }
    return u;
  }, [filtrirani]);

  const promijeniSort = (kljuc: SortKljuc) =>
    setSort((s) =>
      s.kljuc === kljuc
        ? { kljuc, opadajuce: !s.opadajuce }
        : { kljuc, opadajuce: IZNOSI.some((i) => i.kljuc === kljuc) },
    );

  const TH = ({ kljuc, children, right }: { kljuc: SortKljuc; children: React.ReactNode; right?: boolean }) => {
    const aktivan = sort.kljuc === kljuc;
    const Ikona = !aktivan ? ArrowUpDown : sort.opadajuce ? ArrowDown : ArrowUp;
    return (
      <th
        onClick={() => promijeniSort(kljuc)}
        className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white cursor-pointer select-none ${right ? "text-right" : "text-left"}`}
        style={{ background: PRIMARY }}
      >
        <span className={`inline-flex items-center gap-1 ${right ? "flex-row-reverse" : ""}`}>
          {children}
          <Ikona size={11} className={aktivan ? "opacity-100" : "opacity-50"} />
        </span>
      </th>
    );
  };

  const tdClass = "px-3 py-1 whitespace-nowrap text-gray-600 dark:text-[#c5bfd8]";

  return (
    <div className="space-y-2 w-full">
      <div className="w-[90%] mx-auto bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-72">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878]"
            />
            <input
              type="text"
              placeholder="Šifra, naziv, komercijalista..."
              value={pretraga}
              onChange={(e) => setPretraga(e.target.value)}
              className="pl-8 pr-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl w-full focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] placeholder:text-gray-400 dark:placeholder:text-[#5f5878]"
            />
          </div>

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors text-gray-700 dark:text-[#c5bfd8] bg-white dark:bg-[#1e1a2d]"
          >
            <option value="0">Svi dužnici</option>
            <option value="-1">20 najvećih dužnika</option>
            {komercijalisti.map((k) => (
              <option key={k.sifra_radnika} value={String(k.sifra_radnika)}>
                {k.naziv_radnika}
              </option>
            ))}
          </select>

          {!loading && !error && (
            <span className="ml-auto text-xs text-gray-400 dark:text-[#5f5878]">
              Ukupno: {filtrirani.length} / {data.length}
            </span>
          )}
        </div>
      </div>

      <div className="w-[90%] mx-auto bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
        {loading && (
          <div className="flex items-center justify-center py-20 gap-3">
            <Loader2 size={22} className="animate-spin" style={{ color: PRIMARY }} />
            <span className="text-sm text-gray-500 dark:text-[#7d7498]">Učitavanje...</span>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-center py-20">
            <p className="text-sm text-red-500 dark:text-red-400">{error}</p>
          </div>
        )}

        {!loading && !error && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <TH kljuc="sifra_kup_z">Šifra</TH>
                  <TH kljuc="Naziv_partnera">Naziv partnera</TH>
                  <TH kljuc="Naziv_radnika">Komercijalista</TH>
                  <TH kljuc="Najstariji_racun">Najstariji račun</TH>
                  {IZNOSI.map((i) => (
                    <TH key={i.kljuc} kljuc={i.kljuc} right>
                      {i.naziv}
                    </TH>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtrirani.length === 0 && (
                  <tr>
                    <td colSpan={4 + IZNOSI.length} className="px-3 py-8 text-center text-sm text-gray-400 dark:text-[#5f5878]">
                      Nema dužnika
                    </td>
                  </tr>
                )}
                {filtrirani.map((r) => (
                  <tr
                    key={r.sifra_kup_z}
                    className="border-b border-gray-200 dark:border-[#3a3158] hover:bg-[#faf9fc] dark:hover:bg-[#1e1a2d]"
                  >
                    <td className={`${tdClass} text-[10px] text-gray-400 dark:text-[#5f5878]`}>{r.sifra_kup_z}</td>
                    <td className={`${tdClass} font-semibold text-gray-800 dark:text-[#ede9f6]`}>
                      {r.Naziv_partnera ?? "–"}
                    </td>
                    <td className={tdClass}>{r.Naziv_radnika ?? "–"}</td>
                    <td className={tdClass}>{formatDatum(r.Najstariji_racun)}</td>
                    {IZNOSI.map((i, idx) => {
                      const v = broj(r[i.kljuc]);
                      return (
                        <td
                          key={i.kljuc}
                          className={`${tdClass} text-right ${
                            idx === 0
                              ? "font-bold text-gray-800 dark:text-[#ede9f6]"
                              : v > 0 && idx >= 4
                                ? "text-red-500"
                                : ""
                          }`}
                        >
                          {v ? formatIznos(v) : "–"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              {filtrirani.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d] font-bold text-gray-800 dark:text-[#ede9f6]">
                    <td className="px-3 py-2" colSpan={4}>
                      Ukupno
                    </td>
                    {IZNOSI.map((i) => (
                      <td key={i.kljuc} className="px-3 py-2 text-right whitespace-nowrap">
                        {formatIznos(ukupno[i.kljuc])}
                      </td>
                    ))}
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
