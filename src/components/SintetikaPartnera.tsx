import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Banknote,
  CircleSlash2,
  ListX,
  Loader2,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Truck,
  Undo2,
  UserX,
} from "lucide-react";
import { usePrint } from "../context/PrintContext";
import { PARTNERI_IZUZETCI_SIFRE } from "../utils/partneriIzuzetciSifre";
import {
  SintetikaPartneraTemplate,
  type SintetikaPrintDetalji,
  type SintetikaPrintStavka,
} from "../print/templates/SintetikaPartneraTemplate";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";

interface SintetikaRed {
  sifra_partnera: number;
  naziv_partnera: string | null;
  adresa_partnera: string | null;
  // Naziv kolone dolazi iz pogleda ziralni.q_partneri, s velikim početnim slovom.
  Naziv_grada: string | null;
  ukupno_rac: number | string | null;
  ukupno_uplata: number | string | null;
  saldo: number | string | null;
  konto: string | number | null;
}

function formatIznos(v: number | string | null | undefined) {
  if (v === null || v === undefined) return "–";
  const [cijeliDio, decimalniDio] = Number(v).toFixed(2).split(".");
  const negativan = cijeliDio.startsWith("-");
  const cijeliBezZnaka = negativan ? cijeliDio.slice(1) : cijeliDio;
  const grupisano = cijeliBezZnaka.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${negativan ? "-" : ""}${grupisano}.${decimalniDio} KM`;
}

const danasnjiDatum = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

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

const TH = ({
  children,
  right,
}: {
  children: React.ReactNode;
  right?: boolean;
}) => (
  <th
    className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white ${right ? "text-right" : "text-left"}`}
    style={{ background: PRIMARY }}
  >
    {children}
  </th>
);

type SortPolje = "sifra" | "naziv";
type SmjerSortiranja = "asc" | "desc";

const SortableTH = ({
  children,
  aktivno,
  smjer,
  onClick,
}: {
  children: React.ReactNode;
  aktivno: boolean;
  smjer: SmjerSortiranja;
  onClick: () => void;
}) => (
  <th
    onClick={onClick}
    className="px-3 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white text-left cursor-pointer select-none"
    style={{ background: PRIMARY }}
  >
    <span className="inline-flex items-center gap-1">
      {children}
      {aktivno ? (
        smjer === "asc" ? (
          <ArrowUp size={12} />
        ) : (
          <ArrowDown size={12} />
        )
      ) : (
        <ArrowUpDown size={12} className="opacity-50" />
      )}
    </span>
  </th>
);

const TD = ({
  children,
  right,
  bold,
}: {
  children: React.ReactNode;
  right?: boolean;
  bold?: boolean;
}) => (
  <td
    className={`px-3 py-2.5 whitespace-nowrap ${right ? "text-right" : "text-left"} ${bold ? "font-bold text-gray-800 dark:text-[#ede9f6]" : "text-gray-600 dark:text-[#c5bfd8]"}`}
  >
    {children}
  </td>
);

// Jedna stavka prometa — vidi erp.kartica_partnera_pregled.
interface KarticaStavka {
  rb: number;
  datum: string | null;
  opis: string | null;
  duguje: number;
  potrazuje: number;
  saldo: number;
  izvor_id: number | null;
  vrsta_prometa: number;
  vrsta_prometa_opis: string;
  vrsta_uplate?: number | null;
  vrsta_uplate_opis: string | null;
}

// vrsta_prometa: 1 račun, 2 kalkulacija, 3 KUF, 4 početno stanje, 5 uplata.
const VRSTA_PROMETA_UPLATA = 5;

// Plaćenost se označava preko erp.izvodi_uplate_azuriranje_placenosti
// (vrsta prometa → tip dokumenta).
const VRSTA_PROMETA_POCETNO_STANJE = 4;
const TIP_DOKUMENTA_PLACENOST: Record<
  number,
  "RACUN" | "KALKULACIJA" | "KUF" | "POCETNO_STANJE"
> = {
  1: "RACUN",
  2: "KALKULACIJA",
  3: "KUF",
  [VRSTA_PROMETA_POCETNO_STANJE]: "POCETNO_STANJE",
};

// Knjižna odobrenja (opis "KO MP-...", "KO VP-...", "KO USLUGA-...") se ne
// vraćaju u neplaćene.
const jeKnjiznoOdobrenje = (s: KarticaStavka) =>
  Number(s.vrsta_prometa) === 1 && !!s.opis?.startsWith("KO ");

// Ako opis sadrži podatke o izvodu, prikazuje se samo to:
// "zbirna uplata - Izvod:..." / "kompenzacija br 8/26 - Izvod:..." → "Izvod:...".
// "MP - 10-42-G - Gotovinska uplata :Kupac#10492" → "MP - 10-42-G"; bez broja
// računa ispred ("Gotovinska uplata :...") ostaje kako jeste.
const prikazOpisa = (opis: string | null) =>
  opis
    ?.replace(/^.*?\s-\s*(?=Izvod:)/i, "")
    .replace(/(\S)\s*-\s*Gotovinska uplata\b.*$/i, "$1") || "—";

function TabelaStavki({
  naslov,
  stavke,
  iznos,
  placen,
  siriOpis,
  promijeniPlacenost,
}: {
  naslov: string;
  stavke: KarticaStavka[];
  iznos: (s: KarticaStavka) => number;
  placen?: (s: KarticaStavka) => boolean;
  siriOpis?: boolean;
  promijeniPlacenost?: (s: KarticaStavka, placen: 0 | 1) => Promise<void>;
}) {
  const [oznacava, setOznacava] = useState<number | null>(null);
  const [greska, setGreska] = useState<string | null>(null);
  const brojKolona = promijeniPlacenost ? 5 : 4;

  const [zaPotvrdu, setZaPotvrdu] = useState<{
    stavka: KarticaStavka;
    placen: 0 | 1;
  } | null>(null);

  const klikOznaci = (s: KarticaStavka, novoPlacen: 0 | 1) => {
    if (!promijeniPlacenost || oznacava !== null) return;
    setGreska(null);
    setZaPotvrdu({ stavka: s, placen: novoPlacen });
  };

  const potvrdiOznacavanje = async () => {
    if (!promijeniPlacenost || !zaPotvrdu || oznacava !== null) return;
    setOznacava(zaPotvrdu.stavka.rb);
    setGreska(null);
    try {
      await promijeniPlacenost(zaPotvrdu.stavka, zaPotvrdu.placen);
      setZaPotvrdu(null);
    } catch (e) {
      setGreska(
        e instanceof Error ? e.message : "Greška pri ažuriranju plaćenosti",
      );
    } finally {
      setOznacava(null);
    }
  };

  const ukupno = stavke.reduce((z, s) => z + iznos(s), 0);
  const sortirane = sortirajPoDatumu(stavke);
  return (
    <div className="flex-1 min-w-[360px]">
      <div
        className="mb-1.5 text-xs font-bold uppercase tracking-wide"
        style={{ color: PRIMARY }}
      >
        {naslov}
      </div>
      <div className="rounded-xl border-2 border-red-500 overflow-hidden">
        <div className="rounded-xl border border-gray-100 dark:border-[#2d2648] overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <TH>Datum</TH>
                <TH>Vrsta</TH>
                <TH>Opis</TH>
                <TH right>Iznos</TH>
                {promijeniPlacenost && <TH>{null}</TH>}
              </tr>
            </thead>
            <tbody>
              {stavke.length === 0 && (
                <tr>
                  <td
                    colSpan={brojKolona}
                    className="px-3 py-8 text-center text-sm text-gray-400 dark:text-[#5f5878]"
                  >
                    Nema stavki
                  </td>
                </tr>
              )}
              {sortirane.map((s) => (
                <tr
                  key={s.rb}
                  className={`border-b border-gray-200 dark:border-[#3a3158] [&>td]:py-1 ${placen?.(s) ? "bg-green-100/70 dark:bg-green-900/30" : ""}`}
                >
                  <TD>{formatDatum(s.datum)}</TD>
                  <TD>{s.vrsta_uplate_opis || s.vrsta_prometa_opis}</TD>
                  <TD>
                    <span
                      className={
                        siriOpis
                          ? "block max-w-[560px] whitespace-normal"
                          : "block max-w-[240px] truncate"
                      }
                      title={s.opis ?? undefined}
                    >
                      {prikazOpisa(s.opis)}
                    </span>
                  </TD>
                  <TD right>{formatIznos(iznos(s))}</TD>
                  {promijeniPlacenost && (
                    <TD>
                      {s.izvor_id != null &&
                        TIP_DOKUMENTA_PLACENOST[Number(s.vrsta_prometa)] &&
                        (!placen?.(s) ? (
                          <button
                            type="button"
                            onClick={() => klikOznaci(s, 1)}
                            disabled={oznacava !== null}
                            title="Označi kao plaćen"
                            className="p-1 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors disabled:opacity-40"
                          >
                            {oznacava === s.rb ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Banknote size={14} />
                            )}
                          </button>
                        ) : (
                          !jeKnjiznoOdobrenje(s) && (
                            <button
                              type="button"
                              onClick={() => klikOznaci(s, 0)}
                              disabled={oznacava !== null}
                              title="Vrati u neplaćene"
                              className="p-1 rounded-lg text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors disabled:opacity-40"
                            >
                              {oznacava === s.rb ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Undo2 size={14} />
                              )}
                            </button>
                          )
                        ))}
                    </TD>
                  )}
                </tr>
              ))}
            </tbody>
            {stavke.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] bg-[#faf9fc] dark:bg-[#1e1a2d] [&>td]:py-1">
                  <TD bold>Ukupno</TD>
                  <TD>{null}</TD>
                  <TD>{null}</TD>
                  <TD right bold>
                    {formatIznos(ukupno)}
                  </TD>
                  {promijeniPlacenost && <TD>{null}</TD>}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {zaPotvrdu &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.55)" }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[460px] max-w-[95vw] flex flex-col overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: PRIMARY }}
              >
                {zaPotvrdu.placen === 1 ? (
                  <Banknote size={18} className="text-white flex-shrink-0" />
                ) : (
                  <Undo2 size={18} className="text-white flex-shrink-0" />
                )}
                <div className="font-bold text-white text-base">
                  {zaPotvrdu.placen === 1
                    ? "Označavanje plaćenosti"
                    : "Vraćanje u neplaćene"}
                </div>
              </div>

              <div className="px-5 py-4 space-y-3 text-sm text-gray-600 dark:text-[#c5bfd8]">
                <p>
                  Da li želite označiti{" "}
                  {zaPotvrdu.stavka.vrsta_prometa_opis.toLowerCase()}{" "}
                  {zaPotvrdu.placen === 1 ? "plaćenim" : "neplaćenim"}?
                </p>
                <div className="rounded-xl border border-gray-100 dark:border-[#2d2648] bg-[#faf9fc] dark:bg-[#1e1a2d] px-4 py-3 space-y-1">
                  <div className="font-bold text-gray-800 dark:text-[#ede9f6]">
                    {zaPotvrdu.stavka.opis || "—"}
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>{formatDatum(zaPotvrdu.stavka.datum)}</span>
                    <span className="font-bold text-gray-800 dark:text-[#ede9f6]">
                      {formatIznos(iznos(zaPotvrdu.stavka))}
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-400">
                  <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                  Izmjena se odmah upisuje u bazu.
                </div>
                {greska && (
                  <div className="text-xs font-medium text-red-500">
                    {greska}
                  </div>
                )}
              </div>

              <div className="flex gap-2 px-4 py-3 border-t border-gray-100 dark:border-[#2d2648]">
                <button
                  type="button"
                  onClick={() => setZaPotvrdu(null)}
                  disabled={oznacava !== null}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#261f38] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all disabled:opacity-40"
                >
                  Odustani
                </button>
                <button
                  type="button"
                  onClick={() => void potvrdiOznacavanje()}
                  disabled={oznacava !== null}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-40 ${zaPotvrdu.placen === 1 ? "bg-blue-600 hover:bg-blue-700" : "bg-orange-600 hover:bg-orange-700"}`}
                >
                  {oznacava !== null && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  {zaPotvrdu.placen === 1
                    ? "Označi plaćenim"
                    : "Označi neplaćenim"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

const formatDatum = (v: string | null) => {
  if (!v) return "–";
  const [godina, mjesec, dan] = v.slice(0, 10).split("-");
  return `${dan}.${mjesec}.${godina}.`;
};

type PlaceniDokumenti = Record<number, Set<number>>;

// Stavke kartice partnera (kupac ili dobavljač + bankovni transferi) i
// plaćeni dokumenti — koristi se i za proširivanje reda i za štampu.
async function ucitajDokumentePartnera(
  sifraPartnera: number,
  konto: number,
): Promise<{ stavke: KarticaStavka[]; placeni: PlaceniDokumenti }> {
  const ucitaj = (url: string) =>
    fetch(url, { credentials: "include" }).then((r) =>
      r.ok ? r.json() : Promise.reject(new Error("Greška pri učitavanju")),
    );
  const [k, p] = await Promise.all([
    ucitaj(`${API_URL}/api/kartice/partner/${sifraPartnera}`),
    ucitaj(
      `${API_URL}/api/partneri/sintetika/${sifraPartnera}/placeni?konto=${konto}`,
    ),
  ]);
  const kartica = konto === 1 ? k.data?.kupac : k.data?.dobavljac;
  return {
    // Transferi (13/14) dolaze kao posebna kartica "BANKA" i idu među uplate.
    // Početno stanje nema izvor_id iz kartice — njegova šifra za
    // označavanje plaćenosti je šifra partnera.
    stavke: [
      ...((kartica?.stavke ?? []) as KarticaStavka[]).map((s) =>
        Number(s.vrsta_prometa) === VRSTA_PROMETA_POCETNO_STANJE
          ? { ...s, izvor_id: sifraPartnera }
          : s,
      ),
      ...((k.data?.banka?.stavke ?? []) as KarticaStavka[]),
    ],
    placeni: {
      1: new Set(p.data?.racuni ?? []),
      2: new Set(p.data?.kalkulacije ?? []),
      3: new Set(p.data?.kuf ?? []),
      4: new Set(p.data?.pocetnoStanje ?? []),
    },
  };
}

// Stavke do izabranog datuma, podijeljene na dokumente i uplate.
const podijeliStavke = (stavke: KarticaStavka[], datum: string) => {
  const prikazane = stavke.filter(
    (s) => !s.datum || s.datum.slice(0, 10) <= datum,
  );
  return {
    dokumenti: prikazane.filter(
      (s) => Number(s.vrsta_prometa) !== VRSTA_PROMETA_UPLATA,
    ),
    uplate: prikazane.filter(
      (s) => Number(s.vrsta_prometa) === VRSTA_PROMETA_UPLATA,
    ),
  };
};

// Kupcu dokumenti povećavaju dug (duguje), a uplate ga smanjuju (potražuje);
// kod dobavljača je obrnuto. Pozajmice i povrati pretplate idu sa minusom.
const iznosDokumentaZa = (konto: number) => (s: KarticaStavka) =>
  konto === 1 ? Number(s.duguje) : Number(s.potrazuje);
// Transfer: 13 (ka banci, ulaz novca) plus, 14 (od banke, izlaz novca) minus.
const iznosUplateZa = (konto: number) => (s: KarticaStavka) =>
  [13, 14].includes(Number(s.vrsta_uplate))
    ? Number(s.duguje) - Number(s.potrazuje)
    : konto === 1
    ? Number(s.potrazuje) - Number(s.duguje)
    : Number(s.duguje) - Number(s.potrazuje);

// Najnoviji dokument prvi; stavke bez datuma (početno stanje) idu na kraj.
const sortirajPoDatumu = (stavke: KarticaStavka[]) => {
  const vrijeme = (s: KarticaStavka) =>
    s.datum ? new Date(s.datum.replace(" ", "T")).getTime() : -Infinity;
  return [...stavke].sort((a, b) => vrijeme(b) - vrijeme(a));
};

const jePlacen = (placeni: PlaceniDokumenti) => (s: KarticaStavka) =>
  s.izvor_id != null &&
  !!placeni[Number(s.vrsta_prometa)]?.has(Number(s.izvor_id));

// Dokumenti partnera do izabranog datuma: kupac (konto 1) ima račune i uplate,
// a dobavljač (konto 2) kalkulacije, KUF i uplate. Procedura nema parametar za
// datum, pa se stavke filtriraju ovdje.
function StavkePartnera({
  sifraPartnera,
  konto,
  datum,
}: {
  sifraPartnera: number;
  konto: number;
  datum: string;
}) {
  const [stavke, setStavke] = useState<KarticaStavka[]>([]);
  // Plaćeni dokumenti po vrsti prometa (1 račun, 2 kalkulacija, 3 KUF).
  const [placeni, setPlaceni] = useState<PlaceniDokumenti>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    ucitajDokumentePartnera(sifraPartnera, konto)
      .then((d) => {
        if (cancelled) return;
        setStavke(d.stavke);
        setPlaceni(d.placeni);
      })
      .catch(() => {
        if (!cancelled) setError("Greška pri učitavanju dokumenata");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sifraPartnera, konto]);

  const { dokumenti, uplate } = useMemo(
    () => podijeliStavke(stavke, datum),
    [stavke, datum],
  );
  const iznosDokumenta = iznosDokumentaZa(konto);
  const iznosUplate = iznosUplateZa(konto);

  // Isto kao kod unosa uplata iz izvoda — erp.izvodi_uplate_azuriranje_placenosti.
  const promijeniPlacenost = async (s: KarticaStavka, placen: 0 | 1) => {
    const vrsta = Number(s.vrsta_prometa);
    const res = await fetch(`${API_URL}/api/izvodi/azuriranje-placenosti`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dokumenti: [
          {
            tip_dokumenta: TIP_DOKUMENTA_PLACENOST[vrsta],
            sifra_dokumenta: s.izvor_id,
            placen,
          },
        ],
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.success) {
      throw new Error(d.message || d.error || "Greška pri ažuriranju plaćenosti");
    }
    setPlaceni((prev) => {
      const skup = new Set(prev[vrsta]);
      if (placen === 1) skup.add(Number(s.izvor_id));
      else skup.delete(Number(s.izvor_id));
      return { ...prev, [vrsta]: skup };
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 gap-2">
        <Loader2
          size={16}
          className="animate-spin"
          style={{ color: PRIMARY }}
        />
        <span className="text-sm text-gray-500 dark:text-[#7d7498]">
          Učitavanje...
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <p className="px-3 py-8 text-center text-sm text-red-500 dark:text-red-400">
        {error}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-3">
      <TabelaStavki
        naslov={konto === 1 ? "Računi" : "Kalkulacije i KUF"}
        stavke={dokumenti}
        iznos={iznosDokumenta}
        placen={jePlacen(placeni)}
        promijeniPlacenost={promijeniPlacenost}
      />
      <TabelaStavki
        naslov="Uplate"
        stavke={uplate}
        iznos={iznosUplate}
        siriOpis
      />
    </div>
  );
}

// Dodavanje / skidanje partnera sa liste izuzetaka za Sintetiku partnera —
// erp.partneri_izuzetci_unos (izuzeti_iz_pregleda = 1).
function IzuzetakModal({
  partner,
  izuzet,
  onClose,
  onSacuvano,
}: {
  partner: SintetikaRed;
  izuzet: boolean;
  onClose: () => void;
  onSacuvano: (sifra: number, izuzet: boolean) => void;
}) {
  const [cuva, setCuva] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  const sacuvaj = async () => {
    setCuva(true);
    setGreska(null);
    try {
      const res = await fetch(`${API_URL}/api/partneri/izuzetci`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sifra_partnera: partner.sifra_partnera,
          izuzeti_iz_pregleda: PARTNERI_IZUZETCI_SIFRE.SINTETIKA_PARTNERA,
          aktivno: izuzet ? 0 : 1,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) {
        throw new Error(d.error || d.message || "Greška pri izmjeni liste izuzetaka");
      }
      onSacuvano(partner.sifra_partnera, !izuzet);
      onClose();
    } catch (e) {
      setGreska(e instanceof Error ? e.message : "Greška pri izmjeni liste izuzetaka");
      setCuva(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.55)" }}
    >
      <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[460px] max-w-[95vw] flex flex-col overflow-hidden">
        <div
          className="px-6 py-4 flex items-center gap-3"
          style={{ background: PRIMARY }}
        >
          <ListX size={18} className="text-white flex-shrink-0" />
          <div className="font-bold text-white text-base">Lista izuzetaka</div>
        </div>

        <div className="px-5 py-4 space-y-3 text-sm text-gray-600 dark:text-[#c5bfd8]">
          <p>
            {izuzet
              ? "Partner je na listi izuzetaka za Sintetiku partnera. Da li ga želite skinuti sa liste?"
              : "Da li želite staviti partnera na listu izuzetaka za Sintetiku partnera?"}
          </p>
          <div className="rounded-xl border border-gray-100 dark:border-[#2d2648] bg-[#faf9fc] dark:bg-[#1e1a2d] px-4 py-3 space-y-1">
            <div className="font-bold text-gray-800 dark:text-[#ede9f6]">
              {partner.sifra_partnera} — {partner.naziv_partnera || "—"}
            </div>
            <div>
              {[partner.adresa_partnera, partner.Naziv_grada]
                .filter(Boolean)
                .join(", ") || "—"}
            </div>
          </div>
          <div className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
            Izmjena se odmah upisuje u bazu.
          </div>
          {greska && (
            <div className="text-xs font-medium text-red-500">{greska}</div>
          )}
        </div>

        <div className="flex gap-2 px-4 py-3 border-t border-gray-100 dark:border-[#2d2648]">
          <button
            type="button"
            onClick={onClose}
            disabled={cuva}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#261f38] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all disabled:opacity-40"
          >
            Odustani
          </button>
          <button
            type="button"
            onClick={() => void sacuvaj()}
            disabled={cuva}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-40 ${izuzet ? "bg-orange-600 hover:bg-orange-700" : "bg-blue-600 hover:bg-blue-700"}`}
          >
            {cuva && <Loader2 size={14} className="animate-spin" />}
            {izuzet ? "Skini sa liste" : "Stavi na listu"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function SintetikaPartnera() {
  const [data, setData] = useState<SintetikaRed[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pretraga, setPretraga] = useState("");
  const [datum, setDatum] = useState(danasnjiDatum);
  const [prikaziBezPrometa, setPrikaziBezPrometa] = useState(false);
  const [sakrijSaldoNula, setSakrijSaldoNula] = useState(false);
  const [kontoFilter, setKontoFilter] = useState("");
  const [sortPolje, setSortPolje] = useState<SortPolje>("sifra");
  const [sortSmjer, setSortSmjer] = useState<SmjerSortiranja>("asc");
  const [otvoreniRed, setOtvoreniRed] = useState<string | null>(null);
  // Šifre partnera na listi izuzetaka za Sintetiku (izuzeti_iz_pregleda = 1).
  const [izuzeti, setIzuzeti] = useState<Set<number>>(new Set());
  const [sakrijIzuzete, setSakrijIzuzete] = useState(false);
  const [izuzetakPartner, setIzuzetakPartner] = useState<SintetikaRed | null>(
    null,
  );

  useEffect(() => {
    fetch(
      `${API_URL}/api/partneri/izuzetci?vrsta=${PARTNERI_IZUZETCI_SIFRE.SINTETIKA_PARTNERA}`,
      { credentials: "include" },
    )
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) =>
        setIzuzeti(
          new Set(
            ((d.data ?? []) as { sifra_partnera: number }[]).map((r) =>
              Number(r.sifra_partnera),
            ),
          ),
        ),
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`${API_URL}/api/partneri/sintetika?datum=${datum}`, {
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (!cancelled) setData(d.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("Greška pri učitavanju sintetike partnera");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [datum]);

  const filtrirani = useMemo(() => {
    const q = pretraga.toLowerCase().trim();
    const smjer = sortSmjer === "asc" ? 1 : -1;
    return data
      .filter(
        (r) =>
          (prikaziBezPrometa ||
            Number(r.ukupno_rac) !== 0 ||
            Number(r.ukupno_uplata) !== 0) &&
          (!sakrijSaldoNula || Number(r.saldo) !== 0) &&
          (!sakrijIzuzete || !izuzeti.has(Number(r.sifra_partnera))) &&
          (!kontoFilter || String(r.konto) === kontoFilter) &&
          (!q ||
            String(r.sifra_partnera).includes(q) ||
            r.naziv_partnera?.toLowerCase().includes(q) ||
            r.adresa_partnera?.toLowerCase().includes(q) ||
            r.Naziv_grada?.toLowerCase().includes(q)),
      )
      .sort((a, b) =>
        sortPolje === "sifra"
          ? (a.sifra_partnera - b.sifra_partnera) * smjer
          : (a.naziv_partnera ?? "").localeCompare(
              b.naziv_partnera ?? "",
              "sr",
            ) * smjer,
      );
  }, [
    data,
    pretraga,
    prikaziBezPrometa,
    sakrijSaldoNula,
    sakrijIzuzete,
    izuzeti,
    kontoFilter,
    sortPolje,
    sortSmjer,
  ]);

  // Zbir salda filtriranih partnera, posebno za kupce i dobavljače.
  const rekapitulacija = useMemo(
    () =>
      [
        { naziv: "Kupci", konto: 1, dobavljac: false },
        { naziv: "Dobavljači", konto: 2, dobavljac: true },
      ].map((g) => {
        const lista = filtrirani.filter((r) => Number(r.konto) === g.konto);
        return {
          ...g,
          broj: lista.length,
          saldo: lista.reduce((z, r) => z + Number(r.saldo ?? 0), 0),
        };
      }),
    [filtrirani],
  );

  const { openPrint } = usePrint();
  const [stampaMeni, setStampaMeni] = useState(false);
  // Tekst napretka dok se za proširenu štampu učitavaju dokumenti partnera.
  const [pripremaStampe, setPripremaStampe] = useState<string | null>(null);
  const [greskaStampe, setGreskaStampe] = useState<string | null>(null);

  // Štampa tačno ono što je trenutno filtrirano i sortirano u tabeli.
  const stampaj = async (prosireno: boolean) => {
    setStampaMeni(false);
    setGreskaStampe(null);
    const redovi = filtrirani;

    let detalji = new Map<string, SintetikaPrintDetalji>();
    if (prosireno) {
      let gotovo = 0;
      setPripremaStampe(`Učitavanje dokumenata 0 / ${redovi.length}`);
      try {
        // Po nekoliko partnera paralelno, da se server ne zatrpa zahtjevima.
        const PARALELNO = 6;
        for (let i = 0; i < redovi.length; i += PARALELNO) {
          const dio = redovi.slice(i, i + PARALELNO);
          const rezultati = await Promise.all(
            dio.map((r) =>
              ucitajDokumentePartnera(r.sifra_partnera, Number(r.konto)),
            ),
          );
          rezultati.forEach((d, j) => {
            const r = dio[j];
            const konto = Number(r.konto);
            const { dokumenti, uplate } = podijeliStavke(d.stavke, datum);
            const placen = jePlacen(d.placeni);
            const iznosDok = iznosDokumentaZa(konto);
            const iznosUpl = iznosUplateZa(konto);
            const uStavke = (
              lista: KarticaStavka[],
              iznos: (s: KarticaStavka) => number,
              saPlacenim: boolean,
            ): SintetikaPrintStavka[] =>
              sortirajPoDatumu(lista).map((s) => ({
                datum: formatDatum(s.datum),
                vrsta: s.vrsta_uplate_opis || s.vrsta_prometa_opis,
                opis: prikazOpisa(s.opis),
                iznos: formatIznos(iznos(s)),
                placen: saPlacenim && placen(s),
              }));
            const zbir = (
              lista: KarticaStavka[],
              iznos: (s: KarticaStavka) => number,
            ) => formatIznos(lista.reduce((z, s) => z + iznos(s), 0));
            detalji.set(`${r.sifra_partnera}-${r.konto}`, {
              naslovDokumenata: konto === 1 ? "Računi" : "Kalkulacije i KUF",
              dokumenti: uStavke(dokumenti, iznosDok, true),
              ukupnoDokumenti: zbir(dokumenti, iznosDok),
              uplate: uStavke(uplate, iznosUpl, false),
              ukupnoUplate: zbir(uplate, iznosUpl),
            });
          });
          gotovo += dio.length;
          setPripremaStampe(
            `Učitavanje dokumenata ${gotovo} / ${redovi.length}`,
          );
        }
      } catch {
        setGreskaStampe("Greška pri učitavanju dokumenata za štampu");
        detalji = new Map();
        setPripremaStampe(null);
        return;
      }
      setPripremaStampe(null);
    }

    const ukupnoZa = (naziv: string, lista: SintetikaRed[]) => ({
      naziv,
      racuni: formatIznos(lista.reduce((z, r) => z + Number(r.ukupno_rac ?? 0), 0)),
      uplate: formatIznos(
        lista.reduce((z, r) => z + Number(r.ukupno_uplata ?? 0), 0),
      ),
      saldo: formatIznos(lista.reduce((z, r) => z + Number(r.saldo ?? 0), 0)),
    });
    const kupci = redovi.filter((r) => Number(r.konto) === 1);
    const dobavljaci = redovi.filter((r) => Number(r.konto) === 2);
    const ukupno = [
      ...(kupci.length ? [ukupnoZa("Ukupno kupci", kupci)] : []),
      ...(dobavljaci.length ? [ukupnoZa("Ukupno dobavljači", dobavljaci)] : []),
    ];

    const filter = [
      kontoFilter === "1" ? "Samo kupci" : kontoFilter === "2" ? "Samo dobavljači" : "",
      prikaziBezPrometa ? "Uključeni partneri bez prometa" : "",
      sakrijSaldoNula ? "Bez partnera sa saldom 0" : "",
      pretraga.trim() ? `Pretraga: "${pretraga.trim()}"` : "",
    ]
      .concat(sakrijIzuzete ? ["Bez partnera sa liste izuzetaka"] : [])
      .filter(Boolean)
      .join(" · ");

    openPrint({
      title: `Sintetika partnera ${formatDatum(datum)}`,
      orientation: "portrait",
      format: "A4",
      component: (
        <SintetikaPartneraTemplate
          datum={formatDatum(datum)}
          filter={filter}
          prosireno={prosireno}
          ukupno={ukupno}
          redovi={redovi.map((r) => ({
            kljuc: `${r.sifra_partnera}-${r.konto}`,
            sifra: r.sifra_partnera,
            naziv: r.naziv_partnera || "—",
            adresa: r.adresa_partnera || "—",
            grad: r.Naziv_grada || "—",
            racuni: formatIznos(r.ukupno_rac),
            uplate: formatIznos(r.ukupno_uplata),
            saldo: formatIznos(r.saldo),
            konto: Number(r.konto) === 2 ? "D" : "K",
            detalji: detalji.get(`${r.sifra_partnera}-${r.konto}`) ?? null,
          }))}
        />
      ),
    });
  };

  const promijeniSortiranje = (polje: SortPolje) => {
    if (sortPolje === polje) {
      setSortSmjer((s) => (s === "asc" ? "desc" : "asc"));
    } else {
      setSortPolje(polje);
      setSortSmjer("asc");
    }
  };

  return (
    <div className="space-y-2 w-full">
      {/* Pretraga — 20% šira od tabele (84% naspram 70%). */}
      <div className="w-[84%] mx-auto bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-4">
        <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-72">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878]"
            />
            <input
              type="text"
              placeholder="Šifra, naziv, adresa, grad..."
              value={pretraga}
              onChange={(e) => setPretraga(e.target.value)}
              className="pl-8 pr-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl w-full focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] placeholder:text-gray-400 dark:placeholder:text-[#5f5878]"
            />
          </div>

          <DatumPolje value={datum} onChange={setDatum} />

          <select
            value={kontoFilter}
            onChange={(e) => setKontoFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors text-gray-700 dark:text-[#c5bfd8] bg-white dark:bg-[#1e1a2d]"
          >
            <option value="">Kupci i dobavljači</option>
            <option value="1">Kupci</option>
            <option value="2">Dobavljači</option>
          </select>

          {[
            {
              ukljuceno: prikaziBezPrometa,
              promijeni: () => setPrikaziBezPrometa((v) => !v),
              Ikona: UserX,
              naziv: "Prikaži i partnere bez prometa",
            },
            {
              ukljuceno: sakrijSaldoNula,
              promijeni: () => setSakrijSaldoNula((v) => !v),
              Ikona: CircleSlash2,
              naziv: "Sakrij partnere sa saldom 0",
            },
            {
              ukljuceno: sakrijIzuzete,
              promijeni: () => setSakrijIzuzete((v) => !v),
              Ikona: ListX,
              naziv: `Sakrij partnere sa liste izuzetaka (${izuzeti.size})`,
            },
          ].map(({ ukljuceno, promijeni, Ikona, naziv }) => (
            <button
              key={naziv}
              type="button"
              onClick={promijeni}
              title={naziv}
              aria-pressed={ukljuceno}
              className={`p-2 rounded-xl border transition-colors ${
                ukljuceno
                  ? "bg-[#785E9E] border-[#785E9E] text-white"
                  : "border-gray-200 dark:border-[#3a3158] text-gray-500 dark:text-[#9f97b8] hover:border-[#785E9E] hover:text-[#785E9E]"
              }`}
            >
              <Ikona className="w-4 h-4" />
            </button>
          ))}
        </div>

        {/* Rekapitulacija salda po kupcima i dobavljačima (prati filtere). */}
        <div className="flex-1 flex justify-center">
          {!loading && !error && (
            <table className="text-xs">
              <tbody>
                {rekapitulacija.map((r) => (
                  <tr
                    key={r.naziv}
                    className={
                      r.dobavljac
                        ? "text-red-500"
                        : "text-gray-700 dark:text-[#c5bfd8]"
                    }
                  >
                    <td className="px-3 py-0.5 font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        {r.dobavljac ? <Truck size={13} /> : <ShoppingCart size={13} />}
                        {r.naziv}
                      </span>
                    </td>
                    <td className="px-3 py-0.5 text-right">{r.broj}</td>
                    <td className="px-3 py-0.5 text-right font-bold whitespace-nowrap">
                      {formatIznos(r.saldo)}
                    </td>
                  </tr>
                ))}
                {/* Razlika = saldo kupaca + saldo dobavljača, sa predznakom
                    (minus = kupci nama duguju više). */}
                <tr className="border-t border-gray-200 dark:border-[#3a3158] text-gray-800 dark:text-[#ede9f6]">
                  <td className="px-3 pt-1 font-bold">Razlika</td>
                  <td className="px-3 pt-1">{""}</td>
                  <td className="px-3 pt-1 text-right font-bold whitespace-nowrap">
                    {formatIznos(
                      (rekapitulacija[0]?.saldo ?? 0) +
                        (rekapitulacija[1]?.saldo ?? 0),
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <div className="flex flex-col items-end gap-1">
          <div className="relative">
            <button
              type="button"
              onClick={() => setStampaMeni((v) => !v)}
              disabled={
                loading || !!error || filtrirani.length === 0 || !!pripremaStampe
              }
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-40"
              style={{ background: PRIMARY }}
            >
              {pripremaStampe ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Printer size={15} />
              )}
              {pripremaStampe ?? "Štampaj"}
            </button>
            {stampaMeni && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setStampaMeni(false)}
                />
                <div className="absolute right-0 mt-1 z-20 w-60 bg-white dark:bg-[#261f38] rounded-xl border border-gray-100 dark:border-[#2d2648] shadow-lg overflow-hidden">
                  {[
                    {
                      prosireno: false,
                      naziv: "Osnovna tabela",
                      opis: "Samo partneri i saldo",
                    },
                    {
                      prosireno: true,
                      naziv: "Proširena",
                      opis: "Uz svakog partnera računi i uplate",
                    },
                  ].map((o) => (
                    <button
                      key={o.naziv}
                      type="button"
                      onClick={() => void stampaj(o.prosireno)}
                      className="w-full text-left px-4 py-2.5 hover:bg-[#ede8f5] dark:hover:bg-[#312a50] transition-colors"
                    >
                      <div className="text-sm font-semibold text-gray-800 dark:text-[#ede9f6]">
                        {o.naziv}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-[#7d7498]">
                        {o.opis}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          {!loading && !error && (
            <span className="text-xs text-gray-400 dark:text-[#5f5878]">
              Ukupno: {filtrirani.length} / {data.length}
            </span>
          )}
        </div>
          {greskaStampe && (
            <span className="w-full text-right text-xs text-red-500 dark:text-red-400">
              {greskaStampe}
            </span>
          )}
        </div>
      </div>

      {/* Tabela */}
      <div className="w-[70%] mx-auto min-w-[320px] bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
        {loading && (
          <div className="flex items-center justify-center py-20 gap-3">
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

        {error && (
          <div className="flex items-center justify-center py-20">
            <p className="text-sm text-red-500 dark:text-red-400">{error}</p>
          </div>
        )}

        {!loading && !error && filtrirani.length === 0 && (
          <div className="flex items-center justify-center py-20">
            <p className="text-sm text-gray-400 dark:text-[#5f5878]">
              Nema podataka za prikaz.
            </p>
          </div>
        )}

        {!loading && !error && filtrirani.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full table-auto text-sm">
              <thead>
                <tr>
                  <TH>{null}</TH>
                  <SortableTH
                    aktivno={sortPolje === "sifra"}
                    smjer={sortSmjer}
                    onClick={() => promijeniSortiranje("sifra")}
                  >
                    Šifra
                  </SortableTH>
                  <SortableTH
                    aktivno={sortPolje === "naziv"}
                    smjer={sortSmjer}
                    onClick={() => promijeniSortiranje("naziv")}
                  >
                    Naziv
                  </SortableTH>
                  <TH>Adresa</TH>
                  <TH>Grad</TH>
                  <TH right>Duguje</TH>
                  <TH right>Potražuje</TH>
                  <TH right>Saldo</TH>
                  <TH>Konto</TH>
                  <TH>Izuzetak</TH>
                </tr>
              </thead>
              <tbody>
                {filtrirani.map((r) => {
                  const kljuc = `${r.sifra_partnera}-${r.konto}`;
                  const otvoren = otvoreniRed === kljuc;
                  return (
                    <Fragment key={kljuc}>
                      <tr
                        className={`border-b border-gray-200 dark:border-[#3a3158] ${Number(r.saldo) === 0 ? "bg-green-100/70 dark:bg-green-900/30" : ""} ${Number(r.konto) === 2 ? "[&_*]:!text-red-500" : ""}`}
                      >
                        <TD>
                          <button
                            type="button"
                            onClick={() =>
                              setOtvoreniRed(otvoren ? null : kljuc)
                            }
                            title={otvoren ? "Zatvori" : "Prikaži dokumente"}
                            className="p-1 rounded-lg hover:bg-[#ede8f5] dark:hover:bg-[#312a50] transition-colors"
                            style={{ color: PRIMARY }}
                          >
                            {otvoren ? <Minus size={14} /> : <Plus size={14} />}
                          </button>
                        </TD>
                        <TD>
                          <span
                            className="font-mono font-semibold text-xs"
                            style={{ color: PRIMARY }}
                          >
                            {r.sifra_partnera}
                          </span>
                        </TD>
                        {/* Dugi tekstovi se skraćuju (pun tekst na hover)
                            da kolona Saldo stane u tabelu. */}
                        <TD bold>
                          <span
                            className="flex items-center gap-1.5 max-w-[240px]"
                            title={r.naziv_partnera ?? undefined}
                          >
                            {izuzeti.has(Number(r.sifra_partnera)) && (
                              <ListX
                                size={13}
                                className="flex-shrink-0 !text-orange-500"
                              />
                            )}
                            <span className="truncate">
                              {r.naziv_partnera || "—"}
                            </span>
                          </span>
                        </TD>
                        <TD>
                          <span
                            className="block max-w-[180px] truncate"
                            title={r.adresa_partnera ?? undefined}
                          >
                            {r.adresa_partnera || "—"}
                          </span>
                        </TD>
                        <TD>
                          <span
                            className="block max-w-[120px] truncate"
                            title={r.Naziv_grada ?? undefined}
                          >
                            {r.Naziv_grada || "—"}
                          </span>
                        </TD>
                        <TD right>{formatIznos(r.ukupno_rac)}</TD>
                        <TD right>{formatIznos(r.ukupno_uplata)}</TD>
                        <TD right bold>
                          <span
                            className={
                              Number(r.saldo) < 0 ? "text-red-500" : ""
                            }
                          >
                            {formatIznos(r.saldo)}
                          </span>
                        </TD>
                        <TD>
                          {Number(r.konto) === 1 ? (
                            <span title="Kupac">
                              <ShoppingCart
                                size={15}
                                style={{ color: PRIMARY }}
                              />
                            </span>
                          ) : (
                            <span title="Dobavljač">
                              <Truck size={15} className="text-amber-600" />
                            </span>
                          )}
                        </TD>
                        <TD>
                          {/* Stavi / skini partnera sa liste izuzetaka. */}
                          <button
                            type="button"
                            onClick={() => setIzuzetakPartner(r)}
                            title={
                              izuzeti.has(Number(r.sifra_partnera))
                                ? "Skini sa liste izuzetaka"
                                : "Stavi na listu izuzetaka"
                            }
                            className="p-1 rounded-lg hover:bg-[#ede8f5] dark:hover:bg-[#312a50] transition-colors"
                          >
                            <ListX
                              size={15}
                              className={
                                izuzeti.has(Number(r.sifra_partnera))
                                  ? "!text-orange-500"
                                  : "!text-gray-400"
                              }
                            />
                          </button>
                        </TD>
                      </tr>
                      {otvoren && (
                        <tr>
                          <td
                            colSpan={10}
                            className="px-4 py-3 bg-[#faf9fc] dark:bg-[#1e1a2d]"
                          >
                            <StavkePartnera
                              sifraPartnera={r.sifra_partnera}
                              konto={Number(r.konto)}
                              datum={datum}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {izuzetakPartner && (
        <IzuzetakModal
          partner={izuzetakPartner}
          izuzet={izuzeti.has(Number(izuzetakPartner.sifra_partnera))}
          onClose={() => setIzuzetakPartner(null)}
          onSacuvano={(sifra, izuzet) =>
            setIzuzeti((prev) => {
              const novi = new Set(prev);
              if (izuzet) novi.add(sifra);
              else novi.delete(sifra);
              return novi;
            })
          }
        />
      )}
    </div>
  );
}
