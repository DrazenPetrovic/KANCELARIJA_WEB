import { useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  CreditCard,
  Info,
  Landmark,
  Loader2,
  Printer,
  Receipt,
  RefreshCcw,
  Tags,
  TrendingUp,
} from "lucide-react";
import { usePrint } from "../context/PrintContext";
import { MjesecniPrihodiTemplate } from "../print/templates/MjesecniPrihodiTemplate";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";
const STOPA_PDV = 0.17;

// Red vraćen sa erp.sp_mjesecni_prihodi(datumOd, datumDo).
interface PrihodRed {
  kategorija: string;
  nacin_placanja: string;
  storno: number;
  ukupno: number;
  pdv: number;
  rabat: number;
  veleprodajna_vrednost: number;
}

interface GrupaPlacanja {
  naziv: string;
  stavke: PrihodRed[];
  ukupno: number;
  storno: number;
  pdv: number;
  rabat: number;
  veleprodajnaVrednost: number;
}

interface CelijaVrijednosti {
  ukupno: number;
  pdv: number;
  rabat: number;
  vpc: number;
}

const praznaCelija: CelijaVrijednosti = { ukupno: 0, pdv: 0, rabat: 0, vpc: 0 };

const formatIznos = (v: number | null | undefined) =>
  `${Number(v ?? 0)
    .toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, " ")} KM`;

const jeStorno = (v: number) => Number(v) === 1;

const jeProizvod = (kategorija: string) =>
  kategorija.toLowerCase().includes("proizv");
const jeRoba = (kategorija: string) => kategorija.toLowerCase().includes("rob");
// Usluge — računi iz podgrupa 20–30 (i stare vrste 5/6); u gotovinsku ili
// žiralnu grupu idu po vrsta_racuna_novi (1/3 gotovinski, 2/4 žiralni).
const jeUsluga = (kategorija: string) =>
  kategorija.toLowerCase().includes("uslug");

// Nalazi red za konkretnu kombinaciju kategorije i storno flaga unutar grupe
// (svaka kombinacija je jedinstvena — sp_mjesecni_prihodi grupiše po njoj).
const pronadjiCeliju = (
  stavke: PrihodRed[],
  test: (kategorija: string) => boolean,
  storno: boolean,
): CelijaVrijednosti => {
  const red = stavke.find(
    (r) => test(r.kategorija) && jeStorno(r.storno) === storno,
  );
  if (!red) return praznaCelija;
  return {
    ukupno: Number(red.ukupno || 0),
    pdv: Number(red.pdv || 0),
    rabat: Number(red.rabat || 0),
    vpc: Number(red.veleprodajna_vrednost || 0),
  };
};

// Formatira lokalni datum kao yyyy-MM-dd (bez prolaska kroz UTC, jer
// toISOString() pomjera datum unazad za korisnike u zonama ispred UTC-a).
const formatDatumISO = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const prviDanMjeseca = () => {
  const d = new Date();
  return formatDatumISO(new Date(d.getFullYear(), d.getMonth(), 1));
};

const danas = () => formatDatumISO(new Date());

// dd.MM.yyyy — za prikaz u poljima Datum od / Datum do.
const formatDatumDMY = (v: string | undefined | null): string | null => {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}.`;
};

// Vizuelni identitet grupe po nazivu načina plaćanja — vrijednosti dolaze iz
// baze pa se prepoznaju po ključnoj riječi, ne po tačnom stringu.
const izgledGrupe = (naziv: string) => {
  const n = naziv.toLowerCase();
  if (n.includes("gotov")) return { icon: <Banknote size={16} />, boja: PRIMARY };
  if (n.includes("žiral") || n.includes("ziral") || n.includes("virman"))
    return { icon: <Landmark size={16} />, boja: ACCENT };
  return { icon: <CreditCard size={16} />, boja: "#6b7280" };
};

const prioritetGrupe = (naziv: string) => {
  const n = naziv.toLowerCase();
  if (n.includes("gotov")) return 0;
  if (n.includes("žiral") || n.includes("ziral") || n.includes("virman"))
    return 1;
  return 2;
};

function StatTile({
  icon,
  vrijednost,
  naziv,
  boja,
  podnaslov,
  izracunato,
}: {
  icon: React.ReactNode;
  vrijednost: string;
  naziv: string;
  boja: string;
  // Dodatna linija ispod naziva (npr. "17% = X KM") — za polja koja su izvedena
  // iz drugih vrijednosti u hederu, ne dolaze direktno iz baze.
  podnaslov?: string;
  // Vizuelno izdvaja polje isprekidanim okvirom u boji polja — označava da je
  // vrijednost izračunata (npr. Osnovica = VP - Rabat), a ne sirov zbir kolone.
  izracunato?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 bg-white dark:bg-[#261f38] rounded-2xl shadow-sm px-4 py-3 flex-1 min-w-[170px] ${
        izracunato
          ? "border-2 border-dashed"
          : "border border-gray-100 dark:border-[#2d2648]"
      }`}
      style={izracunato ? { borderColor: boja } : undefined}
    >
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
          <div className="text-[10px] font-semibold truncate" style={{ color: boja }}>
            {podnaslov}
          </div>
        )}
      </div>
    </div>
  );
}

const podnaslovClass =
  "text-right px-3 py-1.5 text-[9px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878]";
const razdvajac = "border-r-2 border-gray-200 dark:border-[#3a3158]";

function PodnasloviCelije({ separator }: { separator?: boolean }) {
  return (
    <>
      <th className={podnaslovClass}>Ukupno</th>
      <th className={podnaslovClass}>VP</th>
      <th className={podnaslovClass}>Rabat</th>
      <th className={`${podnaslovClass} ${separator ? razdvajac : ""}`}>PDV</th>
    </>
  );
}

function CelijeRed({
  v,
  boja,
  separator,
}: {
  v: CelijaVrijednosti;
  boja: string;
  separator?: boolean;
}) {
  return (
    <>
      <td className="px-3 py-2.5 text-right font-bold" style={{ color: boja }}>
        {formatIznos(v.ukupno)}
      </td>
      <td className="px-3 py-2.5 text-right text-gray-600 dark:text-[#c5bfd8]">
        {formatIznos(v.vpc)}
      </td>
      <td className="px-3 py-2.5 text-right text-gray-600 dark:text-[#c5bfd8]">
        {formatIznos(v.rabat)}
      </td>
      <td
        className={`px-3 py-2.5 text-right text-gray-600 dark:text-[#c5bfd8] ${separator ? razdvajac : ""}`}
      >
        {formatIznos(v.pdv)}
      </td>
    </>
  );
}

interface IzvozInfo {
  broj_racuna: number;
  osnovica: number;
  ukupno: number;
}

export function MjesecniPrihodi() {
  const { openPrint } = usePrint();
  const [datumOd, setDatumOd] = useState(prviDanMjeseca());
  const [datumDo, setDatumDo] = useState(danas());
  const [redovi, setRedovi] = useState<PrihodRed[]>([]);
  const [loading, setLoading] = useState(true);
  const [greska, setGreska] = useState<string | null>(null);
  // Izvozne fakture (0% PDV) — informativno, da operater vidi zašto Osnovica
  // x 17% ne odgovara stvarnom PDV-u kad ima izvoza u periodu.
  const [izvoz, setIzvoz] = useState<IzvozInfo | null>(null);
  const datumOdRef = useRef<HTMLInputElement>(null);
  const datumDoRef = useRef<HTMLInputElement>(null);

  const otvoriPicker = (ref: React.RefObject<HTMLInputElement>) => {
    const input = ref.current;
    if (!input) return;
    if (typeof input.showPicker === "function") {
      input.showPicker();
    } else {
      input.focus();
    }
  };

  const ucitaj = () => {
    if (!datumOd || !datumDo) return;
    setLoading(true);
    setGreska(null);
    fetch(
      `${API_URL}/api/mjesecni-prihodi?datumOd=${datumOd}&datumDo=${datumDo}`,
      { credentials: "include" },
    )
      .then((res) => {
        if (!res.ok) throw new Error("Greška pri učitavanju mjesečnih prihoda");
        return res.json();
      })
      .then((json) => setRedovi(json.data ?? []))
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setLoading(false));

    // Best-effort — ako ovaj poziv ne uspije, rekapitulacija i dalje radi,
    // samo se ne prikazuje informativni red o izvozu.
    setIzvoz(null);
    fetch(
      `${API_URL}/api/mjesecni-prihodi/izvoz?datumOd=${datumOd}&datumDo=${datumDo}`,
      { credentials: "include" },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success) setIzvoz(json.data);
      })
      .catch(() => {});
  };

  useEffect(ucitaj, []);

  // Neto vrijednosti za heder — erp.mjesecni_prihodi_pregled već vraća storno
  // redove sa negativnim iznosima (ukupno/pdv/rabat/veleprodajna_vrednost), pa
  // je običan zbir preko svih redova dovoljan da storno ispravno umanji promet.
  const netZaKolonu = (kolona: keyof PrihodRed) =>
    redovi.reduce((s, r) => s + Number(r[kolona] || 0), 0);
  const ukupnoNeto = useMemo(() => netZaKolonu("ukupno"), [redovi]);
  const vpNeto = useMemo(
    () => netZaKolonu("veleprodajna_vrednost"),
    [redovi],
  );
  const rabatNeto = useMemo(() => netZaKolonu("rabat"), [redovi]);
  const osnovicaNeto = useMemo(() => vpNeto - rabatNeto, [vpNeto, rabatNeto]);
  const osnovicaPdv17 = useMemo(
    () => osnovicaNeto * STOPA_PDV,
    [osnovicaNeto],
  );
  const pdvNeto = useMemo(() => netZaKolonu("pdv"), [redovi]);

  const grupe = useMemo((): GrupaPlacanja[] => {
    const map = new Map<string, GrupaPlacanja>();
    for (const r of redovi) {
      const kljuc = r.nacin_placanja || "Ostalo";
      let g = map.get(kljuc);
      if (!g) {
        g = {
          naziv: kljuc,
          stavke: [],
          ukupno: 0,
          storno: 0,
          pdv: 0,
          rabat: 0,
          veleprodajnaVrednost: 0,
        };
        map.set(kljuc, g);
      }
      g.stavke.push(r);
      g.pdv += Number(r.pdv || 0);
      g.rabat += Number(r.rabat || 0);
      g.veleprodajnaVrednost += Number(r.veleprodajna_vrednost || 0);
      if (jeStorno(r.storno)) g.storno += Number(r.ukupno || 0);
      else g.ukupno += Number(r.ukupno || 0);
    }
    return [...map.values()].sort(
      (a, b) =>
        prioritetGrupe(a.naziv) - prioritetGrupe(b.naziv) ||
        a.naziv.localeCompare(b.naziv, "bs"),
    );
  }, [redovi]);

  return (
    <div className="space-y-4">
      {/* Naslov */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#ede8f5] dark:bg-[#312a50]">
          <TrendingUp size={20} style={{ color: PRIMARY }} />
        </div>
        <div className="flex-1">
          <h2 className="text-xl font-bold text-gray-800 dark:text-[#ede9f6]">
            Mjesečni prihodi
          </h2>
          <p className="text-xs text-gray-400 dark:text-[#5f5878]">
            Prihodi po načinu plaćanja i kategoriji za izabrani period
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            openPrint({
              title: `Mjesečni prihodi ${formatDatumDMY(datumOd) ?? ""} - ${formatDatumDMY(datumDo) ?? ""}`,
              orientation: "portrait",
              format: "A4",
              component: (
                <MjesecniPrihodiTemplate
                  redovi={redovi}
                  datumOd={datumOd}
                  datumDo={datumDo}
                  izvoz={izvoz}
                />
              ),
            })
          }
          disabled={loading || redovi.length === 0}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-40"
          style={{ background: PRIMARY }}
        >
          <Printer size={15} />
          Štampaj
        </button>
      </div>

      {/* Filteri */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
              Datum od
            </span>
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
                className="px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] cursor-pointer"
              />
              <div className="absolute inset-0 flex items-center px-3 text-sm text-gray-800 dark:text-[#ede9f6] pointer-events-none">
                {formatDatumDMY(datumOd) ?? "Izaberite datum"}
              </div>
            </div>
          </div>
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
              Datum do
            </span>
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
                className="px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] cursor-pointer"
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
        </div>
      </div>

      {/* Statistika */}
      {!loading && !greska && (
        <div className="flex flex-wrap gap-3">
          <StatTile
            icon={<TrendingUp size={16} />}
            vrijednost={formatIznos(ukupnoNeto)}
            naziv="Ukupno"
            boja={ACCENT}
          />
          <StatTile
            icon={<Landmark size={16} />}
            vrijednost={formatIznos(vpNeto)}
            naziv="Veleprodajna vrednost"
            boja={PRIMARY}
          />
          <StatTile
            icon={<CreditCard size={16} />}
            vrijednost={formatIznos(rabatNeto)}
            naziv="Rabat"
            boja={PRIMARY}
          />
          <StatTile
            icon={<Receipt size={16} />}
            vrijednost={formatIznos(osnovicaNeto)}
            naziv="Osnovica"
            podnaslov={`17% = ${formatIznos(osnovicaPdv17)}`}
            boja={PRIMARY}
            izracunato
          />
          <StatTile
            icon={<Tags size={16} />}
            vrijednost={formatIznos(pdvNeto)}
            naziv="PDV"
            boja={PRIMARY}
          />
        </div>
      )}

      {/* Napomena o izvoznim fakturama — one ulaze u Osnovicu ali imaju 0%
          PDV, pa "Osnovica x 17%" inače djeluje kao da PDV fali. */}
      {!loading && !greska && izvoz && izvoz.broj_racuna > 0 && (
        <div
          className="flex items-start gap-2.5 rounded-2xl px-4 py-3 text-xs"
          style={{ background: "#f59e0b1f", color: "#92620a" }}
        >
          <Info size={16} className="flex-shrink-0 mt-0.5" />
          <span>
            U periodu ima <strong>{izvoz.broj_racuna}</strong> izvozn
            {izvoz.broj_racuna === 1 ? "a" : "ih"} računa (0% PDV) u iznosu od{" "}
            <strong>{formatIznos(izvoz.osnovica)}</strong> — ušli su u
            Veleprodajnu vrednost i Osnovicu, ali ne i u PDV, zato Osnovica ×
            17% ne odgovara stvarnom PDV-u za ovaj period.
          </span>
        </div>
      )}

      {/* Grupe po načinu plaćanja */}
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
            onClick={ucitaj}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: `${PRIMARY}1f`, color: PRIMARY }}
          >
            Pokušaj ponovo
          </button>
        </div>
      )}

      {!loading && !greska && grupe.length === 0 && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20 text-gray-300 dark:text-[#3a3158]">
          <TrendingUp size={28} />
          <p className="text-sm text-gray-400 dark:text-[#5f5878]">
            Nema podataka za izabrani period.
          </p>
        </div>
      )}

      {!loading && !greska && grupe.length > 0 && (
        <div className="space-y-4">
          {grupe.map((g) => {
            const { icon, boja } = izgledGrupe(g.naziv);
            return (
              <div
                key={g.naziv}
                className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden"
              >
                {/* Header grupe */}
                <div
                  className="flex items-center gap-3 px-4 py-3"
                  style={{ background: `${boja}14` }}
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ background: `${boja}26` }}
                  >
                    <div style={{ color: boja }}>{icon}</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm text-gray-800 dark:text-[#ede9f6]">
                      {g.naziv}
                    </div>
                    <div className="text-xs text-gray-400 dark:text-[#5f5878]">
                      {g.stavke.length}{" "}
                      {g.stavke.length === 1 ? "stavka" : "stavki"}
                      {g.storno !== 0
                        ? ` · stornirano ${formatIznos(Math.abs(g.storno))}`
                        : ""}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-lg font-bold" style={{ color: boja }}>
                      {formatIznos(g.ukupno)}
                    </div>
                    <div className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878]">
                      Ukupno
                    </div>
                  </div>
                </div>

                {/* Tabela grupe — vertikalno: redovi su kategorije
                    (Proizvod/Roba/Usluga), a dvije kolone su promet i storno. */}
                {(() => {
                  const STORNO_BOJA = "#f59e0b";
                  const kategorije = [
                    { naziv: "Proizvod", test: jeProizvod },
                    { naziv: "Roba", test: jeRoba },
                    { naziv: "Usluga", test: jeUsluga },
                  ].map((k) => ({
                    naziv: k.naziv,
                    normal: pronadjiCeliju(g.stavke, k.test, false),
                    storno: pronadjiCeliju(g.stavke, k.test, true),
                  }));
                  const zbir = (kljuc: "normal" | "storno") =>
                    kategorije.reduce(
                      (s, k) => ({
                        ukupno: s.ukupno + k[kljuc].ukupno,
                        pdv: s.pdv + k[kljuc].pdv,
                        rabat: s.rabat + k[kljuc].rabat,
                        vpc: s.vpc + k[kljuc].vpc,
                      }),
                      praznaCelija,
                    );
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-[#faf9fc] dark:bg-[#1e1a2d]">
                            <th
                              rowSpan={2}
                              className={`text-left px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] ${razdvajac}`}
                            >
                              Kategorija
                            </th>
                            <th
                              colSpan={4}
                              className={`text-center px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide ${razdvajac}`}
                              style={{ color: boja }}
                            >
                              Promet
                            </th>
                            <th
                              colSpan={4}
                              className="text-center px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide"
                              style={{ color: STORNO_BOJA }}
                            >
                              Storno (KO)
                            </th>
                          </tr>
                          <tr className="bg-[#faf9fc] dark:bg-[#1e1a2d]">
                            <PodnasloviCelije separator />
                            <PodnasloviCelije />
                          </tr>
                        </thead>
                        <tbody>
                          {kategorije.map((k) => (
                            <tr
                              key={k.naziv}
                              className="border-t border-gray-100 dark:border-[#2d2648]"
                            >
                              <td
                                className={`px-3 py-2.5 font-semibold text-gray-700 dark:text-[#ede9f6] whitespace-nowrap ${razdvajac}`}
                              >
                                {k.naziv}
                              </td>
                              <CelijeRed v={k.normal} boja={boja} separator />
                              <CelijeRed v={k.storno} boja={STORNO_BOJA} />
                            </tr>
                          ))}
                          <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d]">
                            <td
                              className={`px-3 py-2.5 font-bold uppercase text-[11px] text-gray-700 dark:text-[#ede9f6] ${razdvajac}`}
                            >
                              Ukupno
                            </td>
                            <CelijeRed v={zbir("normal")} boja={boja} separator />
                            <CelijeRed v={zbir("storno")} boja={STORNO_BOJA} />
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
