import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  Landmark,
  Loader2,
  Percent,
  Receipt,
  RefreshCcw,
  Search,
  TrendingUp,
} from "lucide-react";

// Pregledi -> Pregled troškova: računi troškova iz ziralni.kuf (unos:
// Ulazi -> Unos troškova). Podaci: erp.kalkulacija_troskovi_pregled; period,
// pretraga i brzi filteri se primjenjuju na ekranu. Stil: docs/STIL_PREGLEDA.md.

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";
const INO_BOJA = "#b45309";
const NEPLACEN_BOJA = "#e0564f";

interface Trosak {
  sifra_kuf: number;
  datum_racuna: string | null;
  datum_unosa: string | null;
  sifra_dobavljaca: number;
  naziv_dobavljaca: string | null;
  grad_dobavljaca: string | null;
  jib_dobavljaca: string | null;
  broj_racuna: string | null;
  opis: string | null;
  konto: string | null;
  dodatni_opis_troska: string | null;
  osnovica: number | string;
  iskazani_pdv: number | string;
  ulazni_pdv: number | string;
  ukupno: number | string;
  racun_placen: number | string | null;
  vrsta_pdv: number | string | null;
  tip_dokumenta_el_kuf: string | null;
}

type PoDatumu = "unosa" | "racuna";
type BrziFilter = "sve" | "neplaceni" | "placeni" | "ino" | "neodbitni";

const BRZI_FILTERI: { kod: BrziFilter; naziv: string; boja: string }[] = [
  { kod: "sve", naziv: "Sve", boja: PRIMARY },
  { kod: "neplaceni", naziv: "Neplaćeni", boja: NEPLACEN_BOJA },
  { kod: "placeni", naziv: "Plaćeni", boja: ACCENT },
  { kod: "ino", naziv: "INO PDV", boja: INO_BOJA },
  { kod: "neodbitni", naziv: "PDV se ne odbija", boja: "#6b7280" },
];

const VRSTA_PDV_NAZIV: Record<string, string> = {
  "1": "INO",
  "2": "INO + vrij.",
};

const broj = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};

const formatBroj = (v: number) =>
  v
    .toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, " ");
const formatIznos = (v: number) => `${formatBroj(v)} KM`;

const p2 = (n: number) => String(n).padStart(2, "0");
const formatDatumISO = (d: Date) =>
  `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const prviDanMjeseca = () => {
  const d = new Date();
  return formatDatumISO(new Date(d.getFullYear(), d.getMonth(), 1));
};
const danas = () => formatDatumISO(new Date());

// Datum iz baze stiže kao "yyyy-MM-dd HH:mm:ss" (dateStrings).
const datumDio = (v: string | null) => (v ? v.slice(0, 10) : "");
const formatDatumDMY = (v: string | null) => {
  const [g, m, d] = datumDio(v).split("-");
  return g && m && d ? `${d}.${m}.${g}.` : null;
};

const placen = (t: Trosak) => Number(t.racun_placen ?? 0) === 1;

// Pozadina reda po PDV-u (naizmjenično svjetlije/tamnije), isto kao u
// pregledu KUF-a:
//   - ulazni PDV = iskazani            -> zelena
//   - ulazni > 0, a manji (djelimično) -> plava
//   - iskazan PDV, a ulazni 0          -> narandžasta
//   - bez iskazanog PDV-a              -> obična
const pozadinaReda = (t: Trosak, neparan: boolean) => {
  const iskazani = broj(t.iskazani_pdv);
  const ulazni = broj(t.ulazni_pdv);
  if (iskazani > 0) {
    if (ulazni >= iskazani - 0.005)
      return neparan
        ? "bg-green-100/70 dark:bg-green-500/15"
        : "bg-green-50 dark:bg-green-500/10";
    if (ulazni > 0)
      return neparan
        ? "bg-sky-100/80 dark:bg-sky-500/15"
        : "bg-sky-50 dark:bg-sky-500/10";
    return neparan
      ? "bg-amber-100/80 dark:bg-amber-500/15"
      : "bg-amber-50 dark:bg-amber-500/10";
  }
  return neparan ? "bg-[#f6f3fa] dark:bg-[#1e1a2d]" : "";
};

const LEGENDA_PDV = [
  {
    naziv: "Ulazni PDV = iskazani",
    klasa:
      "bg-green-100 dark:bg-green-500/25 border-green-300 dark:border-green-500/40",
  },
  {
    naziv: "Ulazni PDV djelimično",
    klasa: "bg-sky-100 dark:bg-sky-500/25 border-sky-300 dark:border-sky-500/40",
  },
  {
    naziv: "Iskazani PDV, ulazni 0 (ne odbija se)",
    klasa:
      "bg-amber-100 dark:bg-amber-500/25 border-amber-300 dark:border-amber-500/40",
  },
  {
    naziv: "Bez PDV-a",
    klasa: "bg-white dark:bg-[#261f38] border-gray-300 dark:border-[#3a3158]",
  },
];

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
    <div
      className="flex flex-1 items-center gap-2 bg-white dark:bg-[#261f38] rounded-xl px-3 py-1.5 min-w-[140px] border"
      style={{ borderColor: PRIMARY }}
    >
      <div
        className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: `${boja}1f` }}
      >
        <div style={{ color: boja }}>{icon}</div>
      </div>
      <div className="min-w-0">
        <div className="text-sm font-bold leading-tight text-gray-800 dark:text-[#ede9f6]">
          {vrijednost}
        </div>
        <div className="text-[10px] text-gray-400 dark:text-[#5f5878] truncate">
          {naziv}
        </div>
      </div>
    </div>
  );
}

// Kolone su uske koliko sadržaj traži (w-px); sav preostali prostor dobija
// kolona označena sa "siroka" (Dobavljač).
const TH = ({
  children,
  right,
  siroka,
}: {
  children?: React.ReactNode;
  right?: boolean;
  siroka?: boolean;
}) => (
  <th
    className={`px-1.5 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white ${siroka ? "w-full" : "w-px"} ${right ? "text-right" : "text-left"}`}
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
  title,
  siroka,
}: {
  children?: React.ReactNode;
  right?: boolean;
  bold?: boolean;
  className?: string;
  title?: string;
  siroka?: boolean;
}) => (
  <td
    title={title}
    className={`px-1.5 py-2.5 ${siroka ? "w-full whitespace-normal" : "w-px whitespace-nowrap"} ${right ? "text-right tabular-nums" : "text-left"} ${bold ? "font-bold text-gray-800 dark:text-[#ede9f6]" : "text-gray-600 dark:text-[#c5bfd8]"} ${className}`}
  >
    {children}
  </td>
);

const Znacka = ({ tekst, boja }: { tekst: string; boja: string }) => (
  <span
    className="text-[9px] font-bold px-1.5 py-0.5 rounded-md whitespace-nowrap"
    style={{ background: `${boja}1f`, color: boja }}
  >
    {tekst}
  </span>
);

function DatumFilter({
  naziv,
  value,
  onChange,
}: {
  naziv: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
        {naziv}
      </span>
      <div
        className="relative cursor-pointer"
        onClick={() => {
          const i = ref.current;
          if (!i) return;
          if (typeof i.showPicker === "function") i.showPicker();
          else i.focus();
        }}
      >
        <input
          ref={ref}
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{ color: "transparent" }}
          className="px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] cursor-pointer"
        />
        <div className="absolute inset-0 flex items-center px-3 text-sm text-gray-800 dark:text-[#ede9f6] pointer-events-none">
          {formatDatumDMY(value) ?? "Izaberite datum"}
        </div>
      </div>
    </div>
  );
}

export function TroskoviPregled() {
  const [troskovi, setTroskovi] = useState<Trosak[]>([]);
  const [loading, setLoading] = useState(true);
  const [greska, setGreska] = useState<string | null>(null);

  const [datumOd, setDatumOd] = useState(prviDanMjeseca());
  const [datumDo, setDatumDo] = useState(danas());
  // Period se primjenjuje tek na "Prikaži".
  const [primijenjeniOd, setPrimijenjeniOd] = useState(datumOd);
  const [primijenjeniDo, setPrimijenjeniDo] = useState(datumDo);
  const [poDatumu, setPoDatumu] = useState<PoDatumu>("unosa");
  const [pretraga, setPretraga] = useState("");
  const [brziFilter, setBrziFilter] = useState<BrziFilter>("sve");

  const ucitaj = async () => {
    setLoading(true);
    setGreska(null);
    try {
      const res = await fetch(`${API_URL}/api/troskovi/pregled`, {
        credentials: "include",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success)
        throw new Error(json?.error || "Greška pri učitavanju troškova");
      setTroskovi(json.data ?? []);
    } catch (err) {
      setGreska(err instanceof Error ? err.message : "Nepoznata greška");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void ucitaj();
  }, []);

  const prikazi = () => {
    setPrimijenjeniOd(datumOd);
    setPrimijenjeniDo(datumDo);
    void ucitaj();
  };

  const filtrirano = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    return troskovi.filter((t) => {
      const d = datumDio(poDatumu === "unosa" ? t.datum_unosa : t.datum_racuna);
      if (primijenjeniOd && d < primijenjeniOd) return false;
      if (primijenjeniDo && d > primijenjeniDo) return false;
      if (brziFilter === "neplaceni" && placen(t)) return false;
      if (brziFilter === "placeni" && !placen(t)) return false;
      if (brziFilter === "ino" && Number(t.vrsta_pdv ?? 0) === 0) return false;
      if (
        brziFilter === "neodbitni" &&
        !(broj(t.iskazani_pdv) > broj(t.ulazni_pdv))
      )
        return false;
      if (!q) return true;
      return (
        String(t.sifra_kuf) === q ||
        String(t.sifra_dobavljaca) === q ||
        (t.naziv_dobavljaca ?? "").toLowerCase().includes(q) ||
        (t.broj_racuna ?? "").toLowerCase().includes(q) ||
        (t.opis ?? "").toLowerCase().includes(q) ||
        (t.dodatni_opis_troska ?? "").toLowerCase().includes(q) ||
        (t.konto ?? "").startsWith(q)
      );
    });
  }, [
    troskovi,
    pretraga,
    brziFilter,
    poDatumu,
    primijenjeniOd,
    primijenjeniDo,
  ]);

  const suma = (f: (t: Trosak) => unknown) =>
    filtrirano.reduce((s, t) => s + broj(f(t)), 0);
  const ukupnoOsnovica = suma((t) => t.osnovica);
  const ukupnoIskazani = suma((t) => t.iskazani_pdv);
  const ukupnoUlazni = suma((t) => t.ulazni_pdv);
  const ukupno = suma((t) => t.ukupno);

  const dodatniOpis = (t: Trosak) => {
    const s = (t.dodatni_opis_troska ?? "").trim();
    return s && s !== "-" ? s : "";
  };

  return (
    <div className="space-y-4">
      {/* Filteri */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
              Period po datumu
            </span>
            <div className="flex gap-1.5">
              {(
                [
                  { kod: "unosa", naziv: "Unosa" },
                  { kod: "racuna", naziv: "Računa" },
                ] as const
              ).map((p) => {
                const aktivan = poDatumu === p.kod;
                return (
                  <button
                    key={p.kod}
                    type="button"
                    onClick={() => setPoDatumu(p.kod)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${aktivan ? "text-white" : "bg-white dark:bg-[#1e1a2d] border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:border-[#785E9E]"}`}
                    style={
                      aktivan
                        ? { background: PRIMARY, borderColor: PRIMARY }
                        : undefined
                    }
                  >
                    {p.naziv}
                  </button>
                );
              })}
            </div>
          </div>
          <DatumFilter naziv="Datum od" value={datumOd} onChange={setDatumOd} />
          <DatumFilter naziv="Datum do" value={datumDo} onChange={setDatumDo} />
          <button
            type="button"
            onClick={prikazi}
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
            style={{ background: PRIMARY }}
          >
            <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
            Prikaži
            {!loading && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white/20 text-xs font-bold">
                {filtrirano.length}
              </span>
            )}
          </button>
          <div className="flex-1 min-w-[200px]">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
              Pretraga
            </span>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878]"
              />
              <input
                type="text"
                value={pretraga}
                onChange={(e) => setPretraga(e.target.value)}
                placeholder="Dobavljač, broj računa, opis, konto ili KUF"
                className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6]"
              />
            </div>
          </div>
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
              Brzi filter
            </span>
            <div className="flex flex-wrap gap-1.5">
              {BRZI_FILTERI.map((f) => {
                const aktivan = brziFilter === f.kod;
                return (
                  <button
                    key={f.kod}
                    type="button"
                    onClick={() => setBrziFilter(f.kod)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${aktivan ? "text-white" : "bg-white dark:bg-[#1e1a2d] border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:border-[#785E9E]"}`}
                    style={
                      aktivan
                        ? { background: f.boja, borderColor: f.boja }
                        : undefined
                    }
                  >
                    {f.naziv}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Statistika */}
      {!loading && !greska && (
        <div className="flex flex-wrap gap-2">
          <StatTile
            icon={<FileText size={14} />}
            vrijednost={String(filtrirano.length)}
            naziv="Broj računa"
            boja={PRIMARY}
          />
          <StatTile
            icon={<Landmark size={14} />}
            vrijednost={formatIznos(ukupnoOsnovica)}
            naziv="Osnovica (bez PDV-a)"
            boja={PRIMARY}
          />
          <StatTile
            icon={<Percent size={14} />}
            vrijednost={formatIznos(ukupnoIskazani)}
            naziv="Iskazani PDV"
            boja={PRIMARY}
          />
          <StatTile
            icon={<Percent size={14} />}
            vrijednost={formatIznos(ukupnoUlazni)}
            naziv="Ulazni PDV (odbitni)"
            boja={ACCENT}
          />
          <StatTile
            icon={<TrendingUp size={14} />}
            vrijednost={formatIznos(ukupno)}
            naziv="Ukupno sa PDV-om"
            boja={ACCENT}
          />
        </div>
      )}

      {loading && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex items-center justify-center py-20 gap-3">
          <Loader2 size={22} className="animate-spin" style={{ color: PRIMARY }} />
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
            onClick={() => void ucitaj()}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: `${PRIMARY}1f`, color: PRIMARY }}
          >
            Pokušaj ponovo
          </button>
        </div>
      )}

      {!loading && !greska && filtrirano.length === 0 && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20 text-gray-300 dark:text-[#3a3158]">
          <Receipt size={28} />
          <p className="text-sm text-gray-400 dark:text-[#5f5878]">
            Nema troškova za izabrani period.
          </p>
        </div>
      )}

      {!loading && !greska && filtrirano.length > 0 && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 text-[10px] text-gray-500 dark:text-[#9e96b8] border-b border-gray-100 dark:border-[#2d2648]">
            {LEGENDA_PDV.map((l) => (
              <span key={l.naziv} className="flex items-center gap-1.5">
                <span className={`w-3 h-3 rounded-sm border ${l.klasa}`} />
                {l.naziv}
              </span>
            ))}
          </div>
          <div
            className="overflow-x-auto"
            style={{ maxHeight: "70vh", overflowY: "auto" }}
          >
            <table className="table-auto w-full text-sm">
              <thead>
                <tr className="sticky top-0 z-10">
                  <TH>KUF</TH>
                  <TH>Datum računa</TH>
                  <TH siroka>Dobavljač</TH>
                  <TH>Broj računa</TH>
                  <TH>Opis troška</TH>
                  <TH>Dodatni opis</TH>
                  <TH right>Osnovica</TH>
                  <TH right>Isk. PDV</TH>
                  <TH right>Ul. PDV</TH>
                  <TH right>Ukupno</TH>
                  <TH>Status</TH>
                </tr>
              </thead>
              <tbody>
                {filtrirano.map((t, i) => {
                  const dod = dodatniOpis(t);
                  const vrstaPdv = VRSTA_PDV_NAZIV[String(t.vrsta_pdv ?? 0)];
                  return (
                    <tr
                      key={t.sifra_kuf}
                      className={`border-b border-gray-200 dark:border-[#3a3158] hover:bg-[#ede8f5] dark:hover:bg-[#312a50] transition-colors ${pozadinaReda(t, i % 2 === 1)}`}
                    >
                      <TD bold>
                        <span style={{ color: PRIMARY }}>{t.sifra_kuf}</span>
                      </TD>
                      <TD>
                        {formatDatumDMY(t.datum_racuna) ?? "-"}
                        <span
                          className="ml-2 text-[10px] text-gray-400 dark:text-[#5f5878]"
                          title="Datum unosa"
                        >
                          unos {formatDatumDMY(t.datum_unosa) ?? "-"}
                        </span>
                      </TD>
                      <TD siroka>
                        <span className="font-semibold text-gray-800 dark:text-[#ede9f6]">
                          {t.naziv_dobavljaca ?? `#${t.sifra_dobavljaca}`}
                        </span>
                        {t.grad_dobavljaca && (
                          <span className="ml-2 text-[10px] text-gray-400 dark:text-[#5f5878]">
                            {t.grad_dobavljaca}
                          </span>
                        )}
                      </TD>
                      <TD>{t.broj_racuna || "-"}</TD>
                      <TD
                        className="max-w-[240px] truncate"
                        title={t.opis ?? undefined}
                      >
                        {t.opis || "-"}
                        {t.konto && (
                          <span className="ml-2 text-[10px] font-mono text-gray-400 dark:text-[#5f5878]">
                            {t.konto}
                          </span>
                        )}
                      </TD>
                      <TD
                        className="max-w-[220px] truncate"
                        title={dod || undefined}
                      >
                        {dod || (
                          <span className="text-gray-300 dark:text-[#5f5878]">
                            -
                          </span>
                        )}
                      </TD>
                      <TD right>{formatBroj(broj(t.osnovica))}</TD>
                      <TD right>{formatBroj(broj(t.iskazani_pdv))}</TD>
                      <TD
                        right
                        className={
                          broj(t.iskazani_pdv) > broj(t.ulazni_pdv)
                            ? "!text-amber-600 dark:!text-amber-400"
                            : ""
                        }
                      >
                        {formatBroj(broj(t.ulazni_pdv))}
                      </TD>
                      <TD right bold>
                        {formatBroj(broj(t.ukupno))}
                      </TD>
                      <TD>
                        <span className="flex gap-1">
                          <Znacka
                            tekst={placen(t) ? "PLAĆEN" : "NEPLAĆEN"}
                            boja={placen(t) ? ACCENT : NEPLACEN_BOJA}
                          />
                          {vrstaPdv && <Znacka tekst={vrstaPdv} boja={INO_BOJA} />}
                        </span>
                      </TD>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d] sticky bottom-0">
                  <TD bold>Ukupno</TD>
                  <TD />
                  <TD siroka />
                  <TD />
                  <TD />
                  <TD />
                  <TD right bold>
                    {formatBroj(ukupnoOsnovica)}
                  </TD>
                  <TD right bold>
                    {formatBroj(ukupnoIskazani)}
                  </TD>
                  <TD right bold>
                    {formatBroj(ukupnoUlazni)}
                  </TD>
                  <TD right bold>
                    {formatBroj(ukupno)}
                  </TD>
                  <TD />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
