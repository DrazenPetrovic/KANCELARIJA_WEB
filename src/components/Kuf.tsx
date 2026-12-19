import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  Landmark,
  Loader2,
  Printer,
  Receipt,
  RefreshCcw,
  Search,
  Tags,
  TrendingUp,
  X,
} from "lucide-react";
import { usePrint } from "../context/PrintContext";
import { KufPregledTemplate } from "../print/templates/KufPregledTemplate";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";

// Red vraćen sa erp.kuf_pregled() (preko preglediRazni.service getKuf()).
interface KufRed {
  sifra: number;
  broj_dokumenta: string;
  datum_dokumenta: string;
  naziv_partnera: string;
  adresa_partnera: string;
  PIB: string;
  opis: string;
  vrednost_bez_pdv: number;
  iskazani_pdv: number;
  ulazni_pdv: number;
  ulazni_pdv_uvoz: number;
  sif_drzave: number;
  datum_ulaza_dokumenta: string;
  grad_partnera: string;
  drzava_partnera: string;
  entitet_partnera: string;
  JIB: string;
  tip_dokumenta: string;
  // 1 = račun plaćen, 0 = nije plaćen.
  racun_placen: number;
}

const formatIznos = (v: number | null | undefined) =>
  `${Number(v ?? 0)
    .toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, " ")} KM`;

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

const formatSifru = (v: string | number | null | undefined): string =>
  v && String(v) !== "0" ? String(v) : "-";

const TIP_DOKUMENTA_NAZIV: Record<string, string> = {
  "01": "Ulazne fakture za robu i usluge iz zemlje",
  "02": "Ulazna faktura za vlastitu potrošnju (Vanposlovne svrhe)",
  "03": "Ulazna faktura - avansna (Dati avansi)",
  "04": "JCI (Uvoz)",
  "05": "Ostalo (Fakture za usluge primljene iz inostranstva itd)",
};

const opisTipaDokumenta = (v: string | null | undefined): string | null =>
  v ? (TIP_DOKUMENTA_NAZIV[v] ?? null) : null;

// dd.MM.yyyy — za prikaz u poljima Datum od / Datum do i u koloni Datum.
const formatDatumDMY = (v: string | undefined | null): string | null => {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}.`;
};

const formatDatumVrijemeDMY = (v: string | undefined | null): string | null => {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${formatDatumDMY(v)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function StatTile({
  icon,
  vrijednost,
  naziv,
  boja,
  izracunato,
}: {
  icon: React.ReactNode;
  vrijednost: string;
  naziv: string;
  boja: string;
  // Vizuelno izdvaja polje isprekidanim okvirom u boji polja — označava da je
  // vrijednost izračunata (zbir dvije kolone), a ne sirov zbir kolone.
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
      </div>
    </div>
  );
}

// Pozadina reda po PDV-u (naizmjenično svjetlije/tamnije):
//   - iskazani PDV, ulazni (domaći + uvoz) jednak iskazanom -> zelena
//   - iskazani PDV, ulazni > 0 ali manji (djelimično)       -> plava
//   - iskazani PDV, a ulazni 0 (PDV se ne odbija)           -> narandžasta
//   - bez iskazanog PDV-a                                   -> obična
const ulazniUkupno = (r: { ulazni_pdv: number; ulazni_pdv_uvoz: number }) =>
  Number(r.ulazni_pdv || 0) + Number(r.ulazni_pdv_uvoz || 0);

const pozadinaReda = (
  r: { iskazani_pdv: number; ulazni_pdv: number; ulazni_pdv_uvoz: number },
  neparan: boolean,
) => {
  const iskazani = Number(r.iskazani_pdv || 0);
  const ulazni = ulazniUkupno(r);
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

// Kolone su uske koliko sadržaj traži (w-px); sav preostali prostor dobija
// kolona označena sa "siroka" (Dobavljač).
const TH = ({
  children,
  right,
  siroka,
}: {
  children: React.ReactNode;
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

// Windowing tabele — kod velikog broja redova drži se u DOM-u samo vidljivi
// opseg (+ overscan), a razlika u visini se nadoknađuje "spacer" <tr> prije/
// poslije, isti pristup kao u Kif.tsx.
const ROW_HEIGHT_PX = 56;
const OVERSCAN_REDOVA = 15;
const PRAG_VIRTUALIZACIJE = 150;
const BROJ_KOLONA = 9;

const TD = ({
  children,
  right,
  bold,
  boja,
  siroka,
}: {
  children: React.ReactNode;
  right?: boolean;
  bold?: boolean;
  boja?: string;
  siroka?: boolean;
}) => (
  <td
    className={`px-1.5 py-2.5 ${siroka ? "w-full whitespace-normal" : "w-px whitespace-nowrap"} ${right ? "text-right" : "text-left"} ${bold ? "font-bold" : "text-gray-600 dark:text-[#c5bfd8]"}`}
    style={boja ? { color: boja } : undefined}
  >
    {children}
  </td>
);

export function Kuf() {
  const { openPrint } = usePrint();
  const [datumOd, setDatumOd] = useState(prviDanMjeseca());
  const [datumDo, setDatumDo] = useState(danas());
  // Primijenjeni period — mijenja se samo na klik "Prikaži", da odabir datuma
  // sam po sebi ne filtrira tabelu.
  const [primenjeniOd, setPrimenjeniOd] = useState(datumOd);
  const [primenjeniDo, setPrimenjeniDo] = useState(datumDo);
  const [redovi, setRedovi] = useState<KufRed[]>([]);
  const [loading, setLoading] = useState(true);
  const [greska, setGreska] = useState<string | null>(null);
  const [pretragaPartnera, setPretragaPartnera] = useState("");
  const [placenFilter, setPlacenFilter] = useState<"" | "1" | "0">("");
  const datumOdRef = useRef<HTMLInputElement>(null);
  const datumDoRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [visinaKontejnera, setVisinaKontejnera] = useState(600);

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
    setLoading(true);
    setGreska(null);
    fetch(`${API_URL}/api/pregledi-razni/kuf`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Greška pri učitavanju KUF-a");
        return res.json();
      })
      .then((json) => setRedovi(json.data ?? []))
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setLoading(false));
  };

  // kuf_pregled ne prima parametre (vraća sve stavke) — period se filtrira ovdje.
  useEffect(ucitaj, []);

  const prikazi = () => {
    setPrimenjeniOd(datumOd);
    setPrimenjeniDo(datumDo);
    ucitaj();
  };

  const redoviFiltrirano = useMemo(() => {
    const od = primenjeniOd ? new Date(`${primenjeniOd}T00:00:00`) : null;
    const doo = primenjeniDo ? new Date(`${primenjeniDo}T23:59:59`) : null;
    // Pretraga partnera filtrira odmah (bez "Prikaži") — po nazivu, JIB-u ili PIB-u.
    const q = pretragaPartnera.trim().toLowerCase();
    return redovi
      .filter((r) => {
        const d = new Date(r.datum_ulaza_dokumenta);
        if (isNaN(d.getTime())) return false;
        if (od && d < od) return false;
        if (doo && d > doo) return false;
        if (
          q &&
          ![r.naziv_partnera, r.JIB, r.PIB].some((v) =>
            String(v ?? "").toLowerCase().includes(q),
          )
        )
          return false;
        if (
          placenFilter !== "" &&
          String(Number(r.racun_placen) === 1 ? 1 : 0) !== placenFilter
        )
          return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.datum_ulaza_dokumenta).getTime() -
          new Date(a.datum_ulaza_dokumenta).getTime(),
      );
  }, [redovi, primenjeniOd, primenjeniDo, pretragaPartnera, placenFilter]);

  const jeVirtualizovano = redoviFiltrirano.length > PRAG_VIRTUALIZACIJE;

  useEffect(() => {
    if (!jeVirtualizovano) return;
    const el = scrollRef.current;
    if (!el) return;
    setVisinaKontejnera(el.clientHeight);
    setScrollTop(el.scrollTop);
    const naScroll = () => setScrollTop(el.scrollTop);
    const naResize = () => setVisinaKontejnera(el.clientHeight);
    el.addEventListener("scroll", naScroll, { passive: true });
    window.addEventListener("resize", naResize);
    return () => {
      el.removeEventListener("scroll", naScroll);
      window.removeEventListener("resize", naResize);
    };
  }, [jeVirtualizovano]);

  let startIndex = 0;
  let endIndex = redoviFiltrirano.length;
  if (jeVirtualizovano) {
    const prviVidljivi = Math.floor(scrollTop / ROW_HEIGHT_PX);
    const brojVidljivih = Math.ceil(visinaKontejnera / ROW_HEIGHT_PX);
    startIndex = Math.max(0, prviVidljivi - OVERSCAN_REDOVA);
    endIndex = Math.min(
      redoviFiltrirano.length,
      prviVidljivi + brojVidljivih + OVERSCAN_REDOVA,
    );
  }
  const vidljiviRedovi = jeVirtualizovano
    ? redoviFiltrirano.slice(startIndex, endIndex)
    : redoviFiltrirano;
  const visinaPrijeRedova = startIndex * ROW_HEIGHT_PX;
  const visinaPoslijeRedova = (redoviFiltrirano.length - endIndex) * ROW_HEIGHT_PX;

  const ukupnoVrednostBezPdv = useMemo(
    () =>
      redoviFiltrirano.reduce((s, r) => s + Number(r.vrednost_bez_pdv || 0), 0),
    [redoviFiltrirano],
  );
  const ukupnoIskazaniPdv = useMemo(
    () => redoviFiltrirano.reduce((s, r) => s + Number(r.iskazani_pdv || 0), 0),
    [redoviFiltrirano],
  );
  const ukupnoUlazniPdv = useMemo(
    () => redoviFiltrirano.reduce((s, r) => s + Number(r.ulazni_pdv || 0), 0),
    [redoviFiltrirano],
  );
  const ukupnoUlazniPdvUvoz = useMemo(
    () =>
      redoviFiltrirano.reduce((s, r) => s + Number(r.ulazni_pdv_uvoz || 0), 0),
    [redoviFiltrirano],
  );
  // kuf_pregled ne vraća gotov "ukupno" — izvodi se na frontendu kao osnovica +
  // iskazani PDV, isti obrazac kao ukupno=osnovica+pdv u Kif.tsx.
  const ukupnoUkupno = useMemo(
    () => ukupnoVrednostBezPdv + ukupnoIskazaniPdv,
    [ukupnoVrednostBezPdv, ukupnoIskazaniPdv],
  );

  return (
    <div className="space-y-4">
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
            onClick={prikazi}
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
            style={{ background: PRIMARY }}
          >
            <RefreshCcw size={14} className={loading ? "animate-spin" : ""} />
            Prikaži
            {!loading && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white/20 text-xs font-bold">
                {redoviFiltrirano.length}
              </span>
            )}
          </button>
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
              Plaćanje
            </span>
            <select
              value={placenFilter}
              onChange={(e) => setPlacenFilter(e.target.value as "" | "1" | "0")}
              className="px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6]"
            >
              <option value="">Svi</option>
              <option value="1">Plaćeni</option>
              <option value="0">Neplaćeni</option>
            </select>
          </div>
          <div className="w-full sm:w-72">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-[#5f5878] mb-1">
              Partner
            </span>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
              <input
                value={pretragaPartnera}
                onChange={(e) => setPretragaPartnera(e.target.value)}
                placeholder="Naziv, JIB ili PIB..."
                className="pl-8 pr-7 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl w-full focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] placeholder:text-gray-400 dark:placeholder:text-[#5f5878]"
              />
              {pretragaPartnera && (
                <button
                  type="button"
                  onClick={() => setPretragaPartnera("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-[#c5bfd8]"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              openPrint({
                title: `KUF ${formatDatumDMY(primenjeniOd) ?? ""} - ${formatDatumDMY(primenjeniDo) ?? ""}`,
                orientation: "portrait",
                format: "A4",
                component: (
                  <KufPregledTemplate
                    redovi={redoviFiltrirano}
                    datumOd={primenjeniOd}
                    datumDo={primenjeniDo}
                  />
                ),
              })
            }
            disabled={loading || redoviFiltrirano.length === 0}
            className="ml-auto flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-40"
            style={{ background: PRIMARY }}
          >
            <Printer size={15} />
            Štampaj
          </button>
        </div>
      </div>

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

      {!loading && !greska && redoviFiltrirano.length === 0 && (
        <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm flex flex-col items-center justify-center gap-2 py-20 text-gray-300 dark:text-[#3a3158]">
          <BookMarked size={28} />
          <p className="text-sm text-gray-400 dark:text-[#5f5878]">
            {pretragaPartnera.trim()
              ? `Nema podataka za partnera „${pretragaPartnera}" u izabranom periodu.`
              : "Nema podataka za izabrani period."}
          </p>
        </div>
      )}

      {!loading && !greska && redoviFiltrirano.length > 0 && (
        // Isti raspored kao Kartica proizvoda: tabela centrirana prema cijelom
        // ekranu, rekapitulacija apsolutno gore lijevo (xl+); na užim
        // ekranima rekapitulacija pada ispod tabele.
        <div className="relative flex flex-col gap-4 xl:block">
        <div className="w-fit max-w-full xl:w-[calc((100%-36rem)*1.05)] xl:max-w-[calc((100%-36rem)*1.05)] mx-auto bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 text-[10px] text-gray-500 dark:text-[#9e96b8] border-b border-gray-100 dark:border-[#2d2648]">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-green-100 dark:bg-green-500/25 border border-green-300 dark:border-green-500/40" />
              Ulazni PDV = iskazani
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-sky-100 dark:bg-sky-500/25 border border-sky-300 dark:border-sky-500/40" />
              Ulazni PDV djelimično
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-100 dark:bg-amber-500/25 border border-amber-300 dark:border-amber-500/40" />
              Iskazani PDV, ulazni 0 (ne odbija se)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-white dark:bg-[#261f38] border border-gray-300 dark:border-[#3a3158]" />
              Bez PDV-a
            </span>
          </div>
          <div
            ref={jeVirtualizovano ? scrollRef : undefined}
            className="overflow-x-auto"
            style={
              jeVirtualizovano
                ? { maxHeight: "70vh", overflowY: "auto" }
                : undefined
            }
          >
            <table className="table-auto w-full text-sm">
              <thead>
                <tr
                  className={`border-b border-gray-100 dark:border-[#2d2648] ${jeVirtualizovano ? "sticky top-0 z-10" : ""}`}
                >
                  <TH>#</TH>
                  <TH>Datum</TH>
                  <TH>Broj dokumenta</TH>
                  <TH siroka>Dobavljač</TH>
                  <TH>JIB / PIB</TH>
                  <TH>Entitet</TH>
                  <TH>Opis</TH>
                  <TH right>Osnovica / PDV</TH>
                  <TH right>Ukupno</TH>
                </tr>
              </thead>
              <tbody>
                {jeVirtualizovano && visinaPrijeRedova > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={BROJ_KOLONA}
                      style={{
                        height: visinaPrijeRedova,
                        padding: 0,
                        border: "none",
                      }}
                    />
                  </tr>
                )}
                {vidljiviRedovi.map((r, i) => (
                  <tr
                    key={r.sifra}
                    // Parnost po apsolutnom indeksu (startIndex + i), da se kod
                    // virtualizacije boja reda ne mijenja pri skrolovanju.
                    className={`border-b border-gray-100 dark:border-[#2d2648] hover:bg-[#ede8f5] dark:hover:bg-[#312a50] transition-colors ${pozadinaReda(
                      r,
                      (startIndex + i) % 2 === 1,
                    )}`}
                  >
                    <TD>{r.sifra}</TD>
                    <TD>
                      <span
                        title={
                          r.datum_dokumenta
                            ? `Datum dokumenta: ${formatDatumDMY(r.datum_dokumenta)}`
                            : undefined
                        }
                      >
                        {formatDatumVrijemeDMY(r.datum_ulaza_dokumenta) ?? "—"}
                      </span>
                    </TD>
                    <TD>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-gray-800 dark:text-[#ede9f6]">
                          {r.broj_dokumenta}
                        </span>
                        {r.tip_dokumenta && (
                          <span
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded-md flex-shrink-0"
                            style={{ background: `${PRIMARY}1f`, color: PRIMARY }}
                          >
                            {r.tip_dokumenta}
                          </span>
                        )}
                        {Number(r.racun_placen) === 1 ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md flex-shrink-0 bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400">
                            PLAĆEN
                          </span>
                        ) : (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md flex-shrink-0 bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                            NEPLAĆEN
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[10px] font-medium truncate max-w-[220px]"
                        style={{ color: ACCENT }}
                        title={opisTipaDokumenta(r.tip_dokumenta) ?? undefined}
                      >
                        {opisTipaDokumenta(r.tip_dokumenta) ?? "—"}
                      </div>
                    </TD>
                    <TD siroka>
                      <div className="font-semibold text-gray-800 dark:text-[#ede9f6]">
                        {r.naziv_partnera}
                      </div>
                      <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                        {[r.adresa_partnera, r.grad_partnera]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    </TD>
                    <TD>
                      <div>{formatSifru(r.JIB)}</div>
                      <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                        {formatSifru(r.PIB)}
                      </div>
                    </TD>
                    <TD>{r.entitet_partnera || "—"}</TD>
                    <TD>
                      <span
                        className="block truncate max-w-[240px]"
                        title={r.opis || undefined}
                      >
                        {r.opis || "—"}
                      </span>
                    </TD>
                    <TD right>
                      <div>{formatIznos(r.vrednost_bez_pdv)}</div>
                      <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                        {formatIznos(r.iskazani_pdv)}
                      </div>
                    </TD>
                    <TD right bold>
                      {formatIznos(
                        Number(r.vrednost_bez_pdv || 0) +
                          Number(r.iskazani_pdv || 0),
                      )}
                    </TD>
                  </tr>
                ))}
                {jeVirtualizovano && visinaPoslijeRedova > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={BROJ_KOLONA}
                      style={{
                        height: visinaPoslijeRedova,
                        padding: 0,
                        border: "none",
                      }}
                    />
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d]">
                  <TD bold>Ukupno</TD>
                  <TD>{""}</TD>
                  <TD>{""}</TD>
                  <TD siroka>{""}</TD>
                  <TD>{""}</TD>
                  <TD>{""}</TD>
                  <TD>{""}</TD>
                  <TD right>
                    <div>{formatIznos(ukupnoVrednostBezPdv)}</div>
                    <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                      {formatIznos(ukupnoIskazaniPdv)}
                    </div>
                  </TD>
                  <TD right bold>
                    {formatIznos(ukupnoUkupno)}
                  </TD>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

          {/* Rekapitulacija — vertikalno, gore lijevo (xl+) */}
          <div className="flex flex-col gap-3 w-full xl:w-[243px] flex-shrink-0 mt-4 xl:mt-[5%] xl:absolute xl:top-0 xl:left-[1%] origin-top-left xl:scale-90">
            <div
              className="rounded-xl px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-white"
              style={{ background: PRIMARY }}
            >
              Rekapitulacija
            </div>
            <StatTile
              icon={<TrendingUp size={16} />}
              vrijednost={formatIznos(ukupnoUkupno)}
              naziv="Ukupno"
              boja={ACCENT}
              izracunato
            />
            <StatTile
              icon={<Landmark size={16} />}
              vrijednost={formatIznos(ukupnoVrednostBezPdv)}
              naziv="Vrijednost bez PDV"
              boja={PRIMARY}
            />
            <StatTile
              icon={<Receipt size={16} />}
              vrijednost={formatIznos(ukupnoIskazaniPdv)}
              naziv="Iskazani PDV"
              boja={PRIMARY}
            />
            <StatTile
              icon={<Tags size={16} />}
              vrijednost={formatIznos(ukupnoUlazniPdv)}
              naziv="Ulazni PDV"
              boja={PRIMARY}
            />
            <StatTile
              icon={<Tags size={16} />}
              vrijednost={formatIznos(ukupnoUlazniPdvUvoz)}
              naziv="Ulazni PDV (uvoz)"
              boja={PRIMARY}
            />
          </div>
        </div>
      )}
    </div>
  );
}
