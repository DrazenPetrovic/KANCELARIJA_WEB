import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ClipboardList,
  FilePlus,
  X,
  Layers,
  ListTree,
  Loader2,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import type { UvozNaloga } from "./radniNalogTipovi";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const BOJA = "#0d9488"; // boja sekvence "Unos u Magacin 1"
const BOJA_UNOS = "#16a34a"; // dugme "Unos u magacin 1" i potvrda

interface Artikal {
  sifra_proizvoda: string;
  naziv_proizvoda: string;
  jm: string;
  kolicina_proizvoda: number | string;
  nabavna_cijena: number | string;
  grupa_proizvoda: string;
  naziv_grupe: string;
}

interface Proizvod extends Artikal {
  stanje_m1: number;
  ima_normativ: boolean;
}

interface NormativStavka {
  sifra_tabele: number;
  sifra_proizvoda: number;
  sifra_sirovine: number;
  naziv_sirovine: string;
  jm_sirovine: string;
  kolicina_sirovine: number | string;
}

// Sirovina u sastavu jedne stavke
interface SastavStavka {
  sifra_sirovine: string;
  naziv_sirovine: string;
  jm: string;
  kolicina_normativ: number | null; // null = dodato ručno
  kolicina: string; // količina koju operater unosi (može sa zarezom)
  izvor: "normativ" | "rucno";
  izmijenjena: boolean; // operater ručno promijenio količinu -> ne preračunava se više
}

// Podaci o radnom nalogu iz proizvodnje iz kojeg je stavka prebačena
interface NalogInfo {
  sifra_naloga: number;
  sirovina: string;
  tezina_utrosena: number;
  otpad: number;
  radnik: string;
  sifre_magacin: number[];
}

// Jedna stavka za unos u magacin 1: proizvod + količina + sastav sirovina
interface StavkaM1 {
  id: string;
  proizvod: Proizvod;
  kolicina: string;
  sastav: SastavStavka[];
  nalog?: NalogInfo;
}

// Pripremljen uvoz iz naloga (čeka potvrdu operatera ako ima problema)
interface UvozPaket {
  sifra_naloga: number;
  nove: StavkaM1[];
  nisuNadjeni: string[];
  bezNormativa: string[];
}

const uBroj = (v: string) => {
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

const uTekst = (n: number) => String(n).replace(".", ",");

const ocisti = (v: string) => v.replace(/[^\d.,]/g, "");

// Količina sirovine = normativ (za 1 JM proizvoda) × količina proizvoda
const izracunaj = (normativ: number | null, kolProizvoda: string) => {
  const q = uBroj(kolProizvoda);
  if (normativ === null || !(q > 0)) return "";
  return uTekst(Math.round(normativ * q * 1000) / 1000);
};

const noviId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const fmt = (v: number | string | null | undefined, dec = 2) => {
  if (v === null || v === undefined || v === "") return "–";
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  return n.toLocaleString("de-DE", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
};

const TH = ({ children, right }: { children?: React.ReactNode; right?: boolean }) => (
  <th
    className={`sticky top-0 z-10 px-1 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white ${right ? "text-right" : "text-left"}`}
    style={{ background: PRIMARY }}
  >
    {children}
  </th>
);

const Pretraga = ({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) => (
  <div className="relative flex-1 min-w-[160px]">
    <Search
      size={14}
      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878]"
    />
    <input
      type="text"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] transition-colors bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] placeholder:text-gray-400 dark:placeholder:text-[#5f5878]"
    />
  </div>
);

const Kartica = ({
  ikona,
  naslov,
  brojac,
  alati,
  children,
  istaknuta,
  boja = BOJA,
}: {
  ikona: React.ReactNode;
  naslov: React.ReactNode;
  brojac?: React.ReactNode;
  alati?: React.ReactNode;
  children: React.ReactNode;
  istaknuta?: boolean;
  boja?: string;
}) => (
  <div
    className={`bg-white dark:bg-[#261f38] rounded-2xl shadow-sm overflow-hidden ${istaknuta ? "border-2" : "border border-gray-100 dark:border-[#2d2648]"}`}
    style={istaknuta ? { borderColor: boja } : {}}
  >
    <div className="p-3 border-b border-gray-100 dark:border-[#2d2648] space-y-2">
      <div className="flex items-center gap-2" style={{ color: istaknuta ? boja : PRIMARY }}>
        {ikona}
        <span className="text-xs font-bold uppercase tracking-wider truncate">{naslov}</span>
        {brojac && (
          <span className="ml-auto text-xs font-normal text-gray-400 dark:text-[#5f5878]">
            {brojac}
          </span>
        )}
      </div>
      {alati && <div className="flex flex-wrap items-center gap-2">{alati}</div>}
    </div>
    {children}
  </div>
);

const Chip = ({
  aktivan,
  onClick,
  children,
}: {
  aktivan: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
      aktivan
        ? "text-white border-transparent"
        : "text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#1e1a2d] border-gray-200 dark:border-[#3a3158] hover:bg-gray-50 dark:hover:bg-[#2d2648]"
    }`}
    style={aktivan ? { background: BOJA } : {}}
  >
    {children}
  </button>
);

const filtriraj = <T extends Artikal>(lista: T[], q: string) => {
  const t = q.trim().toLowerCase();
  if (!t) return lista;
  return lista.filter(
    (a) =>
      String(a.sifra_proizvoda).toLowerCase().includes(t) ||
      a.naziv_proizvoda.toLowerCase().includes(t),
  );
};

const praznaCelija = (tekst: string, colSpan: number) => (
  <tr>
    <td colSpan={colSpan} className="px-3 py-8 text-center text-sm text-gray-400 dark:text-[#5f5878]">
      {tekst}
    </td>
  </tr>
);

const NalogOznaka = ({ nalog }: { nalog: NalogInfo }) => (
  <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold align-middle bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
    NALOG {nalog.sifra_naloga}
  </span>
);

export function RadniNalogUnos({
  uvoz,
  onUvozObradjen,
}: {
  uvoz?: UvozNaloga | null;
  onUvozObradjen?: () => void;
}) {
  const [sirovine, setSirovine] = useState<Artikal[]>([]);
  const [proizvodi, setProizvodi] = useState<Proizvod[]>([]);
  const [normativi, setNormativi] = useState<NormativStavka[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchS, setSearchS] = useState("");
  const [searchP, setSearchP] = useState("");
  const [grupaFilter, setGrupaFilter] = useState<string>("");
  const [samoSaNormativom, setSamoSaNormativom] = useState(false);

  // Editor — stavka koja se trenutno pravi ili mijenja
  const [proizvod, setProizvod] = useState<Proizvod | null>(null);
  const [sastav, setSastav] = useState<SastavStavka[]>([]);
  const [kolicinaProizvoda, setKolicinaProizvoda] = useState("");
  const [urediId, setUrediId] = useState<string | null>(null);
  const [editorNalog, setEditorNalog] = useState<NalogInfo | undefined>(undefined);
  const [fokus, setFokus] = useState<string | null>(null); // ručno dodata sirovina -> fokus na količinu

  // Lista stavki za unos u magacin 1
  const [stavke, setStavke] = useState<StavkaM1[]>([]);

  const [potvrda, setPotvrda] = useState(false);
  const [poruka, setPoruka] = useState<string | null>(null);
  const [uvozNaCekanju, setUvozNaCekanju] = useState<UvozPaket | null>(null);

  const [snimanje, setSnimanje] = useState(false);

  const ucitajPodatke = async () => {
    const res = await fetch(`${API_URL}/api/radni-nalog/unos-podaci`, {
      credentials: "include",
    });
    if (!res.ok) throw new Error("Greška pri učitavanju sirovina i proizvoda");
    const json = await res.json();
    setSirovine(json.sirovine || []);
    setProizvodi(json.proizvodi || []);
    setNormativi(json.normativi || []);
  };

  useEffect(() => {
    (async () => {
      try {
        await ucitajPodatke();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Nepoznata greška");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sirovineMapa = useMemo(() => {
    const m = new Map<string, Artikal>();
    for (const s of sirovine) m.set(String(s.sifra_proizvoda), s);
    return m;
  }, [sirovine]);

  const proizvodiMapa = useMemo(() => {
    const m = new Map<string, Proizvod>();
    for (const p of proizvodi) m.set(String(p.sifra_proizvoda), p);
    return m;
  }, [proizvodi]);

  const stanjeSirovine = (sifra: string) =>
    Number(sirovineMapa.get(sifra)?.kolicina_proizvoda) || 0;

  // Cijena sirovine = erp.artikli.cijena_bez (nabavna_cijena) — ista kao u proceduri unosa
  const cijenaSirovine = (sifra: string) =>
    Number(sirovineMapa.get(sifra)?.nabavna_cijena) || 0;

  // Finansijska vrijednost stavke = Σ količina sirovine × cijena sirovine
  const vrijednostStavke = (s: StavkaM1) =>
    s.sastav.reduce((sum, x) => {
      const k = uBroj(x.kolicina);
      return sum + (k > 0 ? k * cijenaSirovine(x.sifra_sirovine) : 0);
    }, 0);

  const normativZa = (sifraProizvoda: string, kolProizvoda: string): SastavStavka[] =>
    normativi
      .filter((n) => String(n.sifra_proizvoda) === String(sifraProizvoda))
      .map((n) => ({
        sifra_sirovine: String(n.sifra_sirovine),
        naziv_sirovine: n.naziv_sirovine,
        jm: n.jm_sirovine,
        kolicina_normativ: Number(n.kolicina_sirovine),
        kolicina: izracunaj(Number(n.kolicina_sirovine), kolProizvoda),
        izvor: "normativ" as const,
        izmijenjena: false,
      }));

  // ── Uvoz iz zatvorenog radnog naloga ──
  const prihvatiUvoz = (p: UvozPaket) => {
    setUvozNaCekanju(null);
    if (p.nove.length) setStavke((prev) => [...prev, ...p.nove]);
    const dijelovi = [
      p.nove.length
        ? `Iz naloga ${p.sifra_naloga} dodano stavki: ${p.nove.length}.`
        : `Iz naloga ${p.sifra_naloga} nije dodana nijedna stavka.`,
    ];
    if (p.bezNormativa.length)
      dijelovi.push(
        `Stavke bez normativa su označene crveno — izvršite zamjenu proizvoda (olovka na stavci, pa izaberite proizvod sa normativom).`,
      );
    setPoruka(dijelovi.join("\n\n"));
  };

  useEffect(() => {
    if (!uvoz || loading) return;

    if (stavke.some((s) => s.nalog?.sifra_naloga === uvoz.sifra_naloga)) {
      setPoruka(`Nalog ${uvoz.sifra_naloga} je već prebačen u listu za unos.`);
      onUvozObradjen?.();
      return;
    }

    const nalogInfo = (sifre: number[]): NalogInfo => ({
      sifra_naloga: uvoz.sifra_naloga,
      sirovina: uvoz.sirovina,
      tezina_utrosena: uvoz.tezina_utrosena,
      otpad: uvoz.otpad,
      radnik: uvoz.radnik,
      sifre_magacin: sifre,
    });

    const nove: StavkaM1[] = [];
    const nisuNadjeni: string[] = [];
    const bezNormativa: string[] = [];
    for (const u of uvoz.stavke) {
      const p = proizvodiMapa.get(String(u.sifra_proizvoda));
      if (!p) {
        nisuNadjeni.push(`${u.sifra_proizvoda} — ${u.naziv_proizvoda}`);
        continue;
      }
      if (!p.ima_normativ) bezNormativa.push(`${p.sifra_proizvoda} — ${p.naziv_proizvoda}`);
      const kol = uTekst(u.kolicina);
      nove.push({
        id: noviId(),
        proizvod: p,
        kolicina: kol,
        sastav: normativZa(p.sifra_proizvoda, kol),
        nalog: nalogInfo(u.sifre_magacin),
      });
    }

    const paket = { sifra_naloga: uvoz.sifra_naloga, nove, nisuNadjeni, bezNormativa };
    if (nisuNadjeni.length || bezNormativa.length) {
      // Prvo pitaj operatera da li želi nastaviti
      setUvozNaCekanju(paket);
    } else {
      prihvatiUvoz(paket);
    }
    onUvozObradjen?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uvoz, loading]);

  // ── Editor ──
  const ocistiEditor = () => {
    setProizvod(null);
    setSastav([]);
    setKolicinaProizvoda("");
    setUrediId(null);
    setEditorNalog(undefined);
  };

  // Promjena proizvoda = novi sastav (iz normativa novog proizvoda), količina ispočetka
  // Kod izmjene stavke (zamjena proizvoda) količina ostaje, sastav se puni iz normativa novog proizvoda.
  const izaberiProizvod = (p: Proizvod) => {
    if (proizvod?.sifra_proizvoda === p.sifra_proizvoda) return;
    const kol = urediId ? kolicinaProizvoda : "";
    setProizvod(p);
    setKolicinaProizvoda(kol);
    setSastav(normativZa(p.sifra_proizvoda, kol));
  };

  // Promjena količine proizvoda preračunava sirovine iz normativa (osim ručno izmijenjenih)
  const promijeniKolicinuProizvoda = (v: string) => {
    const cist = ocisti(v);
    setKolicinaProizvoda(cist);
    setSastav((prev) =>
      prev.map((x) =>
        x.izvor === "normativ" && !x.izmijenjena
          ? { ...x, kolicina: izracunaj(x.kolicina_normativ, cist) }
          : x,
      ),
    );
  };

  const uSastavu = useMemo(() => new Set(sastav.map((x) => x.sifra_sirovine)), [sastav]);

  const dodajSirovinu = (s: Artikal) => {
    if (!proizvod) return;
    if (!uSastavu.has(String(s.sifra_proizvoda))) setFokus(String(s.sifra_proizvoda));
    setSastav((prev) =>
      prev.some((x) => x.sifra_sirovine === String(s.sifra_proizvoda))
        ? prev
        : [
            ...prev,
            {
              sifra_sirovine: String(s.sifra_proizvoda),
              naziv_sirovine: s.naziv_proizvoda,
              jm: s.jm,
              kolicina_normativ: null,
              kolicina: "",
              izvor: "rucno",
              izmijenjena: true,
            },
          ],
    );
  };

  const ukloniSirovinu = (sifra: string) =>
    setSastav((prev) => prev.filter((x) => x.sifra_sirovine !== sifra));

  const promijeniKolicinu = (sifra: string, v: string) =>
    setSastav((prev) =>
      prev.map((x) =>
        x.sifra_sirovine === sifra ? { ...x, kolicina: ocisti(v), izmijenjena: true } : x,
      ),
    );

  const vratiNormativ = () =>
    proizvod && setSastav(normativZa(proizvod.sifra_proizvoda, kolicinaProizvoda));

  // Potrošnja sirovina po ostalim stavkama u listi (bez one koja se uređuje)
  const zauzetoOstalim = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of stavke) {
      if (s.id === urediId) continue;
      for (const x of s.sastav) {
        const k = uBroj(x.kolicina);
        if (k > 0) m.set(x.sifra_sirovine, (m.get(x.sifra_sirovine) || 0) + k);
      }
    }
    return m;
  }, [stavke, urediId]);

  // Provjera količine sirovine prema raspoloživom stanju (stanje - ostale stavke)
  const provjeraZa = (x: SastavStavka) => {
    const stanje = stanjeSirovine(x.sifra_sirovine);
    const zauzeto = zauzetoOstalim.get(x.sifra_sirovine) || 0;
    const raspolozivo = stanje - zauzeto;
    const kol = x.kolicina.trim() === "" ? NaN : uBroj(x.kolicina);
    const unesena = Number.isFinite(kol) && kol > 0;
    const nedostaje = unesena && kol > raspolozivo ? kol - raspolozivo : 0;
    return { stanje, zauzeto, raspolozivo, kol, unesena, nedostaje };
  };

  const dodajIliSacuvaj = () => {
    if (!proizvod) return;
    const stavka: StavkaM1 = {
      id: urediId ?? noviId(),
      proizvod,
      kolicina: kolicinaProizvoda,
      sastav,
      nalog: editorNalog,
    };
    setStavke((prev) =>
      urediId ? prev.map((s) => (s.id === urediId ? stavka : s)) : [...prev, stavka],
    );
    ocistiEditor();
  };

  const urediStavku = (s: StavkaM1) => {
    setProizvod(s.proizvod);
    setKolicinaProizvoda(s.kolicina);
    setSastav(s.sastav);
    setEditorNalog(s.nalog);
    setUrediId(s.id);
  };

  const obrisiStavku = (id: string) => {
    setStavke((prev) => prev.filter((s) => s.id !== id));
    if (urediId === id) ocistiEditor();
  };

  // ── Validacija svih stavki (zbirno po sirovini) ──
  const ukupnoPoSirovini = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of stavke)
      for (const x of s.sastav) {
        const k = uBroj(x.kolicina);
        if (k > 0) m.set(x.sifra_sirovine, (m.get(x.sifra_sirovine) || 0) + k);
      }
    return m;
  }, [stavke]);

  const greskaStavke = (s: StavkaM1): string => {
    if (!s.proizvod.ima_normativ) return "Proizvod nema normativ — izvršite zamjenu proizvoda";
    if (!(uBroj(s.kolicina) > 0)) return "Nema količine proizvoda";
    if (s.sastav.length === 0) return "Sastav je prazan";
    if (s.sastav.some((x) => !(uBroj(x.kolicina) > 0))) return "Sirovina bez količine";
    const fali = s.sastav.filter(
      (x) => (ukupnoPoSirovini.get(x.sifra_sirovine) || 0) > stanjeSirovine(x.sifra_sirovine),
    );
    if (fali.length) return `Nema dovoljno: ${fali.map((x) => x.naziv_sirovine).join(", ")}`;
    return "";
  };

  const grupe = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of proizvodi) m.set(String(p.grupa_proizvoda), p.naziv_grupe);
    return Array.from(m, ([sifra, naziv]) => ({ sifra, naziv })).sort(
      (a, b) => Number(a.sifra) - Number(b.sifra),
    );
  }, [proizvodi]);

  const filtriraneS = useMemo(() => filtriraj(sirovine, searchS), [sirovine, searchS]);

  const filtriraniP = useMemo(
    () =>
      filtriraj(proizvodi, searchP).filter(
        (p) =>
          (!grupaFilter || String(p.grupa_proizvoda) === grupaFilter) &&
          (!samoSaNormativom || p.ima_normativ),
      ),
    [proizvodi, searchP, grupaFilter, samoSaNormativom],
  );

  if (loading)
    return (
      <div className="flex items-center justify-center py-20 gap-3">
        <Loader2 size={22} className="animate-spin" style={{ color: PRIMARY }} />
        <span className="text-sm text-gray-500 dark:text-[#7d7498]">Učitavanje...</span>
      </div>
    );

  if (error)
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-sm text-red-500 dark:text-red-400">{error}</p>
      </div>
    );

  // ── Stanje editora ──
  const izmijenjenSastav =
    !!proizvod &&
    (sastav.some((x) => x.izmijenjena) ||
      sastav.length !== normativZa(proizvod.sifra_proizvoda, "").length);

  const provjere = sastav.map(provjeraZa);
  const brojNedostaje = provjere.filter((p) => p.nedostaje > 0).length;
  const brojBezKolicine = provjere.filter((p) => !p.unesena).length;

  const kolProizvodaOk = uBroj(kolicinaProizvoda) > 0;

  const razlogBlokade = !proizvod?.ima_normativ
    ? "Proizvod nema normativ — nije moguće unijeti. Izaberite proizvod sa normativom (zamjena)."
    : !kolProizvodaOk
      ? "Unesite količinu proizvoda."
      : sastav.length === 0
        ? "Sastav je prazan — dodajte sirovine."
        : brojBezKolicine > 0
          ? "Unesite količinu za sve sirovine."
          : brojNedostaje > 0
            ? `Nema dovoljno na stanju za ${brojNedostaje} ${brojNedostaje === 1 ? "sirovinu" : "sirovine"} — smanjite količinu ili uklonite sirovinu.`
            : "";
  const mozeDodati = !!proizvod && razlogBlokade === "";

  // ── Stanje liste ──
  const greske = stavke.map(greskaStavke);
  const brojNeispravnih = greske.filter(Boolean).length;
  const mozeUnos = stavke.length > 0 && brojNeispravnih === 0 && !urediId;

  // Procedura za snimanje još nije data — za sada samo poruka.
  const potvrdiUnos = async () => {
    if (snimanje) return;
    const nalozi = Array.from(
      new Set(stavke.map((s) => s.nalog?.sifra_naloga).filter((n): n is number => !!n)),
    );
    const payload = {
      nalozi_proizvodnje: nalozi,
      stavke: stavke.map((s) => ({
        sifra_proizvoda: Number(s.proizvod.sifra_proizvoda),
        kolicina: uBroj(s.kolicina),
        sirovine: s.sastav.map((x) => ({
          sifra_sirovine: Number(x.sifra_sirovine),
          kolicina: uBroj(x.kolicina),
        })),
      })),
    };

    setSnimanje(true);
    try {
      const res = await fetch(`${API_URL}/api/radni-nalog/unos-magacin-1`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Greška pri unosu u magacin 1");
      }
      const broj = json.data?.sifra_naloga;
      setPotvrda(false);
      setStavke([]);
      ocistiEditor();
      setPoruka(
        `Unos u magacin 1 je uspješno sačuvan.${broj ? `\nBroj radnog naloga: ${broj}` : ""}` +
          (nalozi.length ? `\nPreneseni nalozi proizvodnje: ${nalozi.join(", ")}` : ""),
      );
      try {
        await ucitajPodatke();
      } catch {
        /* stanje će se osvježiti pri sljedećem učitavanju */
      }
    } catch (err) {
      setPotvrda(false);
      setPoruka(
        `Unos nije sačuvan.\n${err instanceof Error ? err.message : "Nepoznata greška"}`,
      );
    } finally {
      setSnimanje(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.75fr)_minmax(0,1.5fr)_minmax(0,0.75fr)] gap-3 items-start">
      {/* ── SIROVINE ── */}
      <Kartica
        ikona={<Layers size={16} />}
        naslov="Sirovine"
        brojac={`${filtriraneS.length} / ${sirovine.length}`}
        alati={
          <Pretraga value={searchS} onChange={setSearchS} placeholder="Šifra, naziv sirovine..." />
        }
      >
        <div className="overflow-auto max-h-[70vh]">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <TH>Šifra</TH>
                <TH>Sirovina</TH>
                <TH>JM</TH>
                <TH right>Stanje</TH>
                <TH />
              </tr>
            </thead>
            <tbody>
              {filtriraneS.map((s, i) => {
                const vecU = uSastavu.has(String(s.sifra_proizvoda));
                return (
                  <tr
                    key={s.sifra_proizvoda}
                    onClick={() => dodajSirovinu(s)}
                    title={
                      !proizvod
                        ? "Prvo izaberite proizvod"
                        : vecU
                          ? "Sirovina je već u sastavu"
                          : "Klik — dodaj u sastav"
                    }
                    className={`border-b border-gray-200 dark:border-[#3a3158] transition-colors [&>td]:px-1 [&>td]:py-1 [&>td]:whitespace-nowrap ${
                      vecU
                        ? "bg-teal-50 dark:bg-teal-950/30"
                        : `${i % 2 === 1 ? "bg-[#fcfbfe] dark:bg-[#2a2240]" : ""} ${proizvod ? "cursor-pointer hover:bg-purple-50/60 dark:hover:bg-[#2d2648]" : ""}`
                    }`}
                  >
                    <td className="text-[10px] text-gray-400 dark:text-[#5f5878]">{s.sifra_proizvoda}</td>
                    <td className="w-full font-semibold text-gray-800 dark:text-[#ede9f6] !whitespace-normal">
                      {s.naziv_proizvoda}
                    </td>
                    <td className="text-gray-600 dark:text-[#c5bfd8]">{s.jm}</td>
                    <td className="text-right font-bold text-gray-800 dark:text-[#ede9f6]">
                      {fmt(s.kolicina_proizvoda, 3)}
                    </td>
                    <td className="w-6 text-center">
                      {proizvod && !vecU && <Plus size={14} style={{ color: BOJA }} />}
                    </td>
                  </tr>
                );
              })}
              {filtriraneS.length === 0 && praznaCelija("Nema sirovina za prikaz.", 5)}
            </tbody>
          </table>
        </div>
      </Kartica>

      {/* ── SREDINA: editor stavke + lista stavki ── */}
      <div className="space-y-3">
        <Kartica
          istaknuta
          ikona={<ListTree size={16} />}
          naslov={
            proizvod
              ? `${urediId ? "Izmjena stavke" : "Nova stavka"} — ${proizvod.naziv_proizvoda}`
              : "Nova stavka"
          }
          brojac={proizvod ? `${sastav.length} sir.` : undefined}
          alati={
            proizvod ? (
              <>
                <span className="text-[11px] text-gray-500 dark:text-[#9a92b4]">
                  Šifra {proizvod.sifra_proizvoda} · {proizvod.jm} · Stanje M1{" "}
                  <b>{fmt(proizvod.stanje_m1, 3)}</b>
                </span>
                {editorNalog && <NalogOznaka nalog={editorNalog} />}
                <div className="ml-auto flex items-center gap-2">
                  {izmijenjenSastav && (
                    <button
                      type="button"
                      onClick={vratiNormativ}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:bg-gray-50 dark:hover:bg-[#2d2648]"
                      title="Vrati sastav na normativ proizvoda"
                    >
                      <RotateCcw size={12} />
                      Vrati normativ
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={ocistiEditor}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:bg-gray-50 dark:hover:bg-[#2d2648]"
                    title={urediId ? "Odustani od izmjene" : "Očisti stavku"}
                  >
                    <X size={12} />
                    {urediId ? "Odustani" : "Očisti"}
                  </button>
                </div>
              </>
            ) : undefined
          }
        >
          {!proizvod ? (
            <div className="px-4 py-12 text-center text-sm text-gray-400 dark:text-[#5f5878]">
              Izaberite proizvod (desno).
              <br />
              Sastav se puni iz normativa, a sirovine se dodaju klikom lijevo.
            </div>
          ) : (
            <>
              <div className="overflow-auto max-h-[50vh]">
                {editorNalog && (
                  <div className="px-3 py-2 text-[11px] bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300">
                    Iz naloga <b>{editorNalog.sifra_naloga}</b> · rolna{" "}
                    <b>{editorNalog.sirovina}</b> · utrošeno{" "}
                    <b>{fmt(editorNalog.tezina_utrosena)} kg</b> · otpad{" "}
                    <b>{fmt(editorNalog.otpad)} kg</b> · {editorNalog.radnik}
                  </div>
                )}

                {!proizvod.ima_normativ && (
                  <div className="flex items-start gap-2 px-3 py-2 text-xs font-semibold bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    Proizvod nema normativ i ne može se unijeti. Izvršite zamjenu — izaberite
                    proizvod sa normativom u listi desno
                    {urediId ? " (količina ostaje ista)." : "."}
                  </div>
                )}

                {/* Količina proizvoda */}
                <div className="px-3 py-3 flex flex-wrap items-center gap-3 bg-teal-50/60 dark:bg-teal-950/20 border-b border-gray-100 dark:border-[#2d2648]">
                  <label className="text-xs font-bold uppercase tracking-wide" style={{ color: BOJA }}>
                    Količina proizvoda
                  </label>
                  <div className="relative">
                    <input
                      key={`${proizvod.sifra_proizvoda}-${urediId ?? "novo"}`}
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={kolicinaProizvoda}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => promijeniKolicinuProizvoda(e.target.value)}
                      placeholder="0"
                      className={`w-40 pl-3 pr-12 py-2 text-right text-lg font-bold rounded-xl border-2 bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] focus:outline-none focus:ring-4 transition-all ${
                        kolProizvodaOk
                          ? "border-teal-400 focus:border-teal-500 focus:ring-teal-200 dark:border-teal-700 dark:focus:ring-teal-900/50"
                          : "border-amber-400 focus:ring-amber-200 dark:focus:ring-amber-900/50"
                      }`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400 dark:text-[#7d7498]">
                      {proizvod.jm}
                    </span>
                  </div>
                  <span className="text-[11px] text-gray-500 dark:text-[#9a92b4]">
                    Sirovine iz normativa = normativ (za 1 {proizvod.jm}) × količina
                  </span>
                </div>

                {sastav.length > 0 && (brojNedostaje > 0 || brojBezKolicine > 0) && (
                  <div className="px-3 py-2 space-y-1 text-xs font-semibold border-b border-gray-100 dark:border-[#2d2648]">
                    {brojNedostaje > 0 && (
                      <p className="text-red-600 dark:text-red-400">
                        ⚠ Nema dovoljno na stanju: {brojNedostaje}{" "}
                        {brojNedostaje === 1 ? "sirovina" : "sirovine"}
                      </p>
                    )}
                    {brojBezKolicine > 0 && (
                      <p className="text-amber-600 dark:text-amber-400">
                        Bez unesene količine: {brojBezKolicine}
                      </p>
                    )}
                  </div>
                )}
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <TH>Šifra</TH>
                      <TH>Sirovina</TH>
                      <TH>JM</TH>
                      <TH right>Norm. / 1 {proizvod.jm}</TH>
                      <TH right>Količina</TH>
                      <TH right>Raspoloživo</TH>
                      <TH />
                    </tr>
                  </thead>
                  <tbody>
                    {sastav.map((x, idx) => {
                      const { stanje, zauzeto, raspolozivo, unesena, nedostaje } = provjere[idx];
                      return (
                        <tr
                          key={x.sifra_sirovine}
                          className={`border-b border-gray-200 dark:border-[#3a3158] [&>td]:px-1 [&>td]:py-1 [&>td]:whitespace-nowrap ${
                            nedostaje > 0 ? "bg-red-50 dark:bg-red-950/30" : ""
                          }`}
                        >
                          <td className="text-[10px] text-gray-400 dark:text-[#5f5878]">{x.sifra_sirovine}</td>
                          <td className="font-semibold text-gray-800 dark:text-[#ede9f6] !whitespace-normal">
                            {x.naziv_sirovine}
                            <span
                              className={`ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold align-middle ${
                                x.izvor === "normativ"
                                  ? "text-white"
                                  : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400"
                              }`}
                              style={x.izvor === "normativ" ? { background: BOJA } : {}}
                            >
                              {x.izvor === "normativ" ? "NORMATIV" : "RUČNO"}
                            </span>
                          </td>
                          <td className="text-gray-600 dark:text-[#c5bfd8]">{x.jm}</td>
                          <td className="text-right text-gray-500 dark:text-[#9a92b4]">
                            {x.kolicina_normativ === null ? "–" : fmt(x.kolicina_normativ, 3)}
                          </td>
                          <td className="text-right">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={x.kolicina}
                              autoFocus={fokus === x.sifra_sirovine}
                              onFocus={(e) => {
                                e.target.select();
                                if (fokus === x.sifra_sirovine) setFokus(null);
                              }}
                              onChange={(e) => promijeniKolicinu(x.sifra_sirovine, e.target.value)}
                              placeholder="0"
                              className={`w-24 px-2 py-1 text-right text-sm font-bold rounded-lg border-2 bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] focus:outline-none focus:ring-4 transition-all ${
                                nedostaje > 0
                                  ? "border-red-400 focus:ring-red-200 dark:focus:ring-red-900/50"
                                  : !unesena
                                    ? "border-amber-300 focus:ring-amber-200 dark:focus:ring-amber-900/50"
                                    : "border-teal-300 focus:border-teal-500 focus:ring-teal-200 dark:border-teal-800 dark:focus:ring-teal-900/50"
                              }`}
                            />
                            {nedostaje > 0 && (
                              <div className="text-[10px] font-semibold text-red-600 dark:text-red-400 mt-0.5">
                                nedostaje {fmt(nedostaje, 3)}
                              </div>
                            )}
                          </td>
                          <td
                            className={`text-right font-semibold ${
                              nedostaje > 0 ? "text-red-600 dark:text-red-400" : "text-gray-600 dark:text-[#c5bfd8]"
                            }`}
                            title={
                              zauzeto > 0
                                ? `Stanje ${fmt(stanje, 3)} − u ostalim stavkama ${fmt(zauzeto, 3)}`
                                : `Stanje ${fmt(stanje, 3)}`
                            }
                          >
                            {fmt(raspolozivo, 3)}
                            {zauzeto > 0 && (
                              <div className="text-[9px] font-normal text-gray-400 dark:text-[#7d7498]">
                                stanje {fmt(stanje, 3)}
                              </div>
                            )}
                          </td>
                          <td className="w-8 text-center">
                            <button
                              type="button"
                              onClick={() => ukloniSirovinu(x.sifra_sirovine)}
                              className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                              title="Ukloni iz sastava"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {sastav.length === 0 &&
                      praznaCelija(
                        proizvod.ima_normativ
                          ? "Sastav je prazan — dodajte sirovine klikom lijevo."
                          : "Proizvod nema normativ — dodajte sirovine klikom lijevo.",
                        7,
                      )}
                  </tbody>
                </table>
              </div>
              <div className="p-3 border-t border-gray-100 dark:border-[#2d2648] space-y-2">
                {!mozeDodati && (
                  <p
                    className={`text-[11px] text-center ${!proizvod.ima_normativ || (brojNedostaje > 0 && brojBezKolicine === 0 && kolProizvodaOk) ? "font-semibold text-red-600 dark:text-red-400" : "text-gray-500 dark:text-[#9a92b4]"}`}
                  >
                    {razlogBlokade}
                  </p>
                )}
                <button
                  type="button"
                  disabled={!mozeDodati}
                  onClick={dodajIliSacuvaj}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white shadow-sm transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ background: BOJA }}
                >
                  {urediId ? <Check size={16} /> : <Plus size={16} />}
                  {urediId ? "Sačuvaj izmjene stavke" : "Dodaj stavku u listu"}
                </button>
              </div>
            </>
          )}
        </Kartica>

        {/* ── LISTA STAVKI ── */}
        <Kartica
          istaknuta
          boja={BOJA_UNOS}
          ikona={<ClipboardList size={16} />}
          naslov="Stavke za unos u magacin 1"
          brojac={`${stavke.length} stavki`}
        >
          {stavke.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-gray-400 dark:text-[#5f5878]">
              Lista je prazna. Dodajte stavku iznad ili prebacite nalog iz „Zatvoreni radni nalozi“.
            </div>
          ) : (
            <div className="overflow-auto max-h-[50vh] divide-y-2 divide-gray-200 dark:divide-[#3a3158]">
              {stavke.map((s, i) => {
                const greska = greske[i];
                const uIzmjeni = s.id === urediId;
                const vrijednost = vrijednostStavke(s);
                const kolProizvoda = uBroj(s.kolicina);
                const kostanje = kolProizvoda > 0 ? vrijednost / kolProizvoda : 0;
                return (
                  <div
                    key={s.id}
                    className={
                      uIzmjeni
                        ? "bg-teal-50 dark:bg-teal-950/30"
                        : greska
                          ? "bg-red-50 dark:bg-red-950/30"
                          : ""
                    }
                  >
                    {/* Glavni red — proizvod */}
                    <div className="flex items-center gap-2 px-2 py-1.5 bg-gray-50 dark:bg-[#2d2648]/60">
                      <span className="text-xs font-bold text-gray-400 dark:text-[#5f5878] w-5 text-right">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-gray-800 dark:text-[#ede9f6] truncate">
                          <span className="text-[11px] font-semibold text-gray-400 dark:text-[#7d7498] mr-1.5">
                            {s.proizvod.sifra_proizvoda}
                          </span>
                          {s.proizvod.naziv_proizvoda}
                          <span className="ml-1.5 text-[11px] font-semibold text-gray-500 dark:text-[#a39cbf]">
                            ({s.proizvod.jm})
                          </span>
                          {uIzmjeni && (
                            <span className="ml-2 text-[10px] font-bold" style={{ color: BOJA }}>
                              u izmjeni
                            </span>
                          )}
                        </div>
                        {greska && !uIzmjeni && (
                          <div className="text-[10px] font-semibold text-red-600 dark:text-red-400">
                            {greska}
                          </div>
                        )}
                      </div>
                      <div className="text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {s.nalog && (
                            <span className="[&>*]:ml-0">
                              <NalogOznaka nalog={s.nalog} />
                            </span>
                          )}
                          <span className="text-sm font-bold text-gray-800 dark:text-[#ede9f6]">
                            {fmt(kolProizvoda, 3)}
                          </span>
                        </div>
                        <div
                          className="text-[10px] text-gray-500 dark:text-[#9a92b4]"
                          title="Ukupna vrijednost sirovina / količina proizvoda"
                        >
                          Cij. koštanja{" "}
                          <b className="text-gray-800 dark:text-[#ede9f6]">{fmt(kostanje, 5)}</b>
                        </div>
                      </div>
                      <div className="whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => urediStavku(s)}
                          disabled={uIzmjeni}
                          className="p-1 rounded text-gray-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/30 disabled:opacity-30"
                          title="Izmijeni stavku"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => obrisiStavku(s.id)}
                          className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                          title="Obriši stavku"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Sirovine — centrirano ispod */}
                    <div className="py-1.5">
                      {s.sastav.length === 0 ? (
                        <p className="text-center text-[11px] text-gray-400 dark:text-[#5f5878]">
                          Nema sirovina
                        </p>
                      ) : (
                        <table className="mx-auto w-[85%] text-xs">
                          <thead>
                            <tr className="text-[10px] uppercase text-gray-400 dark:text-[#7d7498]">
                              <th className="text-left font-semibold px-1">Sirovina</th>
                              <th className="text-right font-semibold px-1">Količina</th>
                              <th className="text-right font-semibold px-1">Cijena</th>
                              <th className="text-right font-semibold px-1">Iznos</th>
                              <th className="text-right font-semibold px-1">Stanje</th>
                              <th className="text-right font-semibold px-1">Nedostaje</th>
                            </tr>
                          </thead>
                          <tbody>
                            {s.sastav.map((x) => {
                              const kol = uBroj(x.kolicina);
                              const stanje = stanjeSirovine(x.sifra_sirovine);
                              const ukupno = ukupnoPoSirovini.get(x.sifra_sirovine) || 0;
                              const nedostaje = Math.max(0, ukupno - stanje);
                              const zbirno = ukupno > (kol > 0 ? kol : 0) + 1e-9;
                              const bezKol = !(kol > 0);
                              return (
                                <tr
                                  key={x.sifra_sirovine}
                                  className={`[&>td]:px-1 [&>td]:py-0.5 border-t border-gray-100 dark:border-[#2d2648] ${
                                    nedostaje > 0 || bezKol ? "text-red-600 dark:text-red-400 font-semibold" : "text-gray-700 dark:text-[#c5bfd8]"
                                  }`}
                                >
                                  <td>{x.naziv_sirovine}</td>
                                  <td className="text-right whitespace-nowrap">
                                    {bezKol ? "–" : `${fmt(kol, 3)} ${x.jm}`}
                                  </td>
                                  <td className="text-right whitespace-nowrap">
                                    {fmt(cijenaSirovine(x.sifra_sirovine), 5)}
                                  </td>
                                  <td className="text-right whitespace-nowrap">
                                    {bezKol ? "–" : fmt(kol * cijenaSirovine(x.sifra_sirovine), 2)}
                                  </td>
                                  <td className="text-right whitespace-nowrap">{fmt(stanje, 3)}</td>
                                  <td className="text-right whitespace-nowrap">
                                    {nedostaje > 0 ? (
                                      <span title={zbirno ? `Zbirno sve stavke: ${fmt(ukupno, 3)} ${x.jm}` : undefined}>
                                        {fmt(nedostaje, 3)}
                                        {zbirno && <span className="ml-0.5 text-[9px]">(zbirno)</span>}
                                      </span>
                                    ) : (
                                      <span className="text-green-600 dark:text-green-400">✓</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="border-t-2 border-gray-200 dark:border-[#3a3158] [&>td]:px-1 [&>td]:py-0.5 font-bold text-gray-800 dark:text-[#ede9f6]">
                              <td colSpan={3}>Ukupno sirovine</td>
                              <td className="text-right whitespace-nowrap">{fmt(vrijednost, 2)}</td>
                              <td colSpan={2} />
                            </tr>
                          </tfoot>
                        </table>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="p-3 border-t border-gray-100 dark:border-[#2d2648] space-y-2">
            {stavke.length > 0 && !mozeUnos && (
              <p className="text-[11px] text-center font-semibold text-red-600 dark:text-red-400">
                {urediId
                  ? "Završite ili odustanite od izmjene stavke."
                  : `Neispravnih stavki: ${brojNeispravnih} — ispravite ih prije unosa.`}
              </p>
            )}
            <button
              type="button"
              disabled={!mozeUnos}
              onClick={() => setPotvrda(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white shadow-sm transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: BOJA_UNOS }}
            >
              <FilePlus size={16} />
              Unos u magacin 1{stavke.length > 0 ? ` (${stavke.length})` : ""}
            </button>
          </div>
        </Kartica>
      </div>

      {/* ── MODAL POTVRDE ── */}
      {potvrda && mozeUnos && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-[#261f38] shadow-2xl border-2 border-gray-200 dark:border-[#2d2648] overflow-hidden">
            <div
              className="flex items-center justify-between px-5 py-3 text-white font-bold"
              style={{ background: BOJA_UNOS }}
            >
              <span className="flex items-center gap-2">
                <FilePlus size={18} />
                Potvrda unosa u magacin 1 — {stavke.length}{" "}
                {stavke.length === 1 ? "stavka" : "stavki"}
              </span>
              <button onClick={() => setPotvrda(false)} className="opacity-80 hover:opacity-100">
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-sm max-h-[65vh] overflow-auto">
              {stavke.map((s, i) => (
                <div
                  key={s.id}
                  className="rounded-lg border border-gray-200 dark:border-[#3a3158] overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 bg-gray-50 dark:bg-[#1e1a2d]">
                    <span className="text-xs text-gray-400">{i + 1}.</span>
                    <span className="font-bold text-gray-800 dark:text-[#ede9f6]">
                      {s.proizvod.sifra_proizvoda} — {s.proizvod.naziv_proizvoda}
                      {s.nalog && <NalogOznaka nalog={s.nalog} />}
                    </span>
                    <span className="ml-auto text-gray-600 dark:text-[#c5bfd8]">
                      Količina: <b className="text-base">{fmt(uBroj(s.kolicina), 3)}</b>{" "}
                      {s.proizvod.jm}
                    </span>
                  </div>
                  <table className="w-full text-sm">
                    <tbody>
                      {s.sastav.map((x) => (
                        <tr
                          key={x.sifra_sirovine}
                          className="border-t border-gray-100 dark:border-[#3a3158] [&>td]:px-3 [&>td]:py-1"
                        >
                          <td className="text-gray-800 dark:text-[#ede9f6]">{x.naziv_sirovine}</td>
                          <td className="text-gray-600 dark:text-[#c5bfd8]">{x.jm}</td>
                          <td className="text-right font-bold text-gray-800 dark:text-[#ede9f6] whitespace-nowrap">
                            {fmt(uBroj(x.kolicina), 3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}

              {/* Zbirno po sirovinama */}
              <div className="rounded-lg border-2 border-gray-200 dark:border-[#3a3158] overflow-hidden">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white" style={{ background: PRIMARY }}>
                  Ukupno sirovina
                </div>
                <table className="w-full text-sm">
                  <tbody>
                    {Array.from(ukupnoPoSirovini, ([sifra, kol]) => {
                      const s = sirovineMapa.get(sifra);
                      return (
                        <tr
                          key={sifra}
                          className="border-t border-gray-100 dark:border-[#3a3158] [&>td]:px-3 [&>td]:py-1"
                        >
                          <td className="text-gray-800 dark:text-[#ede9f6]">
                            {s?.naziv_proizvoda ?? sifra}
                          </td>
                          <td className="text-gray-600 dark:text-[#c5bfd8]">{s?.jm}</td>
                          <td className="text-right font-bold text-gray-800 dark:text-[#ede9f6] whitespace-nowrap">
                            {fmt(kol, 3)}
                          </td>
                          <td className="text-right text-gray-500 dark:text-[#9a92b4] whitespace-nowrap">
                            stanje {fmt(stanjeSirovine(sifra), 3)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="text-gray-600 dark:text-[#c5bfd8]">
                Da li želite izvršiti unos ovih stavki u magacin 1?
              </p>
            </div>

            <div className="flex justify-end gap-2 px-5 py-3 bg-gray-50 dark:bg-[#1e1a2d] border-t border-gray-200 dark:border-[#2d2648]">
              <button
                onClick={() => setPotvrda(false)}
                disabled={snimanje}
                className="px-4 py-2 rounded-lg text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:bg-gray-50 dark:hover:bg-[#2d2648] disabled:opacity-40"
              >
                Otkaži
              </button>
              <button
                onClick={potvrdiUnos}
                disabled={snimanje}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-white hover:brightness-110 disabled:opacity-60 disabled:cursor-wait"
                style={{ background: BOJA_UNOS }}
              >
                {snimanje ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                {snimanje ? "Snimanje..." : "Potvrdi unos"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── UVOZ IZ NALOGA: proizvodi bez normativa / nepoznati — pitaj operatera ── */}
      {uvozNaCekanju && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#261f38] shadow-2xl border-2 border-red-300 dark:border-red-800 overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-3 text-white font-bold bg-red-600">
              <AlertTriangle size={18} />
              Nalog {uvozNaCekanju.sifra_naloga} — problem sa normativom
            </div>
            <div className="p-5 space-y-3 text-sm text-gray-700 dark:text-[#ede9f6]">
              {uvozNaCekanju.bezNormativa.length > 0 && (
                <div>
                  <p className="font-semibold text-red-700 dark:text-red-400">
                    Proizvodi bez normativa:
                  </p>
                  <ul className="mt-1 list-disc pl-5 space-y-0.5">
                    {uvozNaCekanju.bezNormativa.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-gray-600 dark:text-[#c5bfd8]">
                    Nije moguće unijeti podatke bez normativa. Ako nastavite, ove stavke će biti
                    označene crveno i morate izvršiti zamjenu proizvoda prije unosa u magacin 1.
                  </p>
                </div>
              )}
              {uvozNaCekanju.nisuNadjeni.length > 0 && (
                <div>
                  <p className="font-semibold text-red-700 dark:text-red-400">
                    Proizvodi kojih nema u listi proizvoda (neće biti dodani):
                  </p>
                  <ul className="mt-1 list-disc pl-5 space-y-0.5">
                    {uvozNaCekanju.nisuNadjeni.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="font-semibold">Da li želite nastaviti?</p>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 bg-gray-50 dark:bg-[#1e1a2d] border-t border-gray-200 dark:border-[#2d2648]">
              <button
                onClick={() => setUvozNaCekanju(null)}
                className="px-4 py-2 rounded-lg text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:bg-gray-50 dark:hover:bg-[#2d2648]"
              >
                Otkaži
              </button>
              <button
                onClick={() => prihvatiUvoz(uvozNaCekanju)}
                disabled={uvozNaCekanju.nove.length === 0}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-white hover:brightness-110 disabled:opacity-40"
                style={{ background: BOJA }}
              >
                Nastavi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PORUKA ── */}
      {poruka && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#261f38] shadow-2xl border-2 border-amber-300 p-6 space-y-4">
            <div className="flex items-start gap-2">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-500" />
              <p className="text-sm text-gray-700 dark:text-[#ede9f6] whitespace-pre-line">{poruka}</p>
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setPoruka(null)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
                style={{ background: BOJA }}
              >
                U redu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PROIZVODI ── */}
      <Kartica
        ikona={<Package size={16} />}
        naslov="Proizvodi"
        brojac={`${filtriraniP.length} / ${proizvodi.length}`}
        alati={
          <>
            <Pretraga value={searchP} onChange={setSearchP} placeholder="Šifra, naziv proizvoda..." />
            <div className="flex flex-wrap items-center gap-1.5 w-full">
              <Chip aktivan={grupaFilter === ""} onClick={() => setGrupaFilter("")}>
                Sve grupe
              </Chip>
              {grupe.map((g) => (
                <Chip
                  key={g.sifra}
                  aktivan={grupaFilter === g.sifra}
                  onClick={() => setGrupaFilter(g.sifra)}
                >
                  {g.naziv}
                </Chip>
              ))}
              <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-[#c5bfd8] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={samoSaNormativom}
                  onChange={(e) => setSamoSaNormativom(e.target.checked)}
                  className="accent-[#0d9488]"
                />
                Samo sa normativom
              </label>
            </div>
          </>
        }
      >
        <div className="overflow-auto max-h-[70vh]">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <TH>Šifra</TH>
                <TH>Proizvod</TH>
                <TH>JM</TH>
                <TH right>Stanje M1</TH>
              </tr>
            </thead>
            <tbody>
              {filtriraniP.map((p) => {
                const aktivan = proizvod?.sifra_proizvoda === p.sifra_proizvoda;
                return (
                  <tr
                    key={p.sifra_proizvoda}
                    onClick={() => izaberiProizvod(p)}
                    title={p.ima_normativ ? "Proizvod ima normativ" : "Proizvod nema normativ"}
                    className={`cursor-pointer border-b border-gray-200 dark:border-[#3a3158] transition-colors [&>td]:px-1 [&>td]:py-1 [&>td]:whitespace-nowrap ${
                      aktivan
                        ? "bg-teal-100 dark:bg-teal-900/40"
                        : p.ima_normativ
                          ? "bg-emerald-50 dark:bg-emerald-950/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/30"
                          : "hover:bg-purple-50/60 dark:hover:bg-[#2d2648]"
                    }`}
                    style={aktivan ? { boxShadow: `inset 3px 0 0 ${BOJA}` } : {}}
                  >
                    <td className="text-[10px] text-gray-400 dark:text-[#5f5878]">{p.sifra_proizvoda}</td>
                    <td className="w-full font-semibold text-gray-800 dark:text-[#ede9f6] !whitespace-normal">
                      {p.naziv_proizvoda}
                    </td>
                    <td className="text-gray-600 dark:text-[#c5bfd8]">{p.jm}</td>
                    <td
                      className={`text-right font-bold ${p.stanje_m1 > 0 ? "text-gray-800 dark:text-[#ede9f6]" : "text-gray-300 dark:text-[#5f5878]"}`}
                    >
                      {fmt(p.stanje_m1, 3)}
                    </td>
                  </tr>
                );
              })}
              {filtriraniP.length === 0 && praznaCelija("Nema proizvoda za prikaz.", 4)}
            </tbody>
          </table>
        </div>
      </Kartica>
    </div>
  );
}
