import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSearch,
  Loader2,
  Lock,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  formatDatum,
  formatKM,
  stavkaInfo,
  type IzvodRed,
  type UplataRed,
} from "./IzvodiPregled";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";

// Šifarnik vrsta_uplate za unos na izvod (1–12).
// tip: "uplata" = novac ulazi na račun, "isplata" = izlazi.
// partner: koga operater bira — kupac, dobavljač ili bilo koji partner
// (pozajmice). veza: za koje vrste se kasnije bira dokument čija se
// šifra upisuje u sifra_veze (račun kupca, kalkulacija, KUF).
interface VrstaUplate {
  kod: number;
  naziv: string;
  tip: "uplata" | "isplata";
  partner: "kupac" | "dobavljac" | "partner";
  veza?: "racun" | "kalkulacija" | "kuf";
}

const VRSTE_UPLATE_UNOS: VrstaUplate[] = [
  { kod: 1, naziv: "Uplate kupaca", tip: "uplata", partner: "kupac", veza: "racun" },
  { kod: 2, naziv: "Uplata dobavljačima (kalk)", tip: "isplata", partner: "dobavljac", veza: "kalkulacija" },
  { kod: 3, naziv: "Uplata (KUF)", tip: "isplata", partner: "dobavljac", veza: "kuf" },
  { kod: 4, naziv: "Dugovanja (dobavljaču)", tip: "isplata", partner: "dobavljac" },
  { kod: 5, naziv: "Davanje pozajmice", tip: "isplata", partner: "partner" },
  { kod: 6, naziv: "Vraćanje date pozajmice", tip: "uplata", partner: "partner" },
  { kod: 7, naziv: "Primanje pozajmice", tip: "uplata", partner: "partner" },
  { kod: 8, naziv: "Vraćanje primljene pozajmice", tip: "isplata", partner: "partner" },
  { kod: 9, naziv: "Povrat pretplate (dobavljaču pogrešna uplata)", tip: "isplata", partner: "dobavljac" },
  { kod: 10, naziv: "Prijem pretplate (kupac vraća pogrešnu uplatu)", tip: "uplata", partner: "kupac" },
  { kod: 11, naziv: "Prijem pretplate dobavljača", tip: "uplata", partner: "dobavljac" },
  { kod: 12, naziv: "Povrat pretplate kupcu (pogrešna uplata)", tip: "isplata", partner: "kupac" },
  // Transfer: banka je otvorena kao partner, pa se bira iz liste partnera.
  { kod: 13, naziv: "Transfer ka banci", tip: "uplata", partner: "partner" },
  { kod: 14, naziv: "Transfer od banke", tip: "isplata", partner: "partner" },
];

const vrstaPoKodu = (kod: number) =>
  VRSTE_UPLATE_UNOS.find((v) => v.kod === kod) ?? VRSTE_UPLATE_UNOS[0];

const NAZIV_VEZE: Record<NonNullable<VrstaUplate["veza"]>, string> = {
  racun: "račun kupca",
  kalkulacija: "kalkulaciju",
  kuf: "ulazni račun (KUF)",
};

const OZNAKA_PARTNERA: Record<VrstaUplate["partner"], string> = {
  kupac: "Kupac",
  dobavljac: "Dobavljač",
  partner: "Partner",
};

interface Partner {
  partner_id: number;
  naziv: string;
  skraceni_naziv: string | null;
}

// Uplata/isplata bez poznatog partnera — u bazu ide sifra_partnera = -1.
const NEPOZNAT_PARTNER: Partner = {
  partner_id: -1,
  naziv: "NEPOZNAT PARTNER",
  skraceni_naziv: null,
};

// Red iz erp.racuni_gl_istorija_pojedinacni_pregled (GET /api/racuni/istorija).
export interface RacunKupca {
  sifra_tabele: number;
  broj_racuna: number | string;
  vrsta_racuna: string | null;
  datum_racuna: string | null;
  vrsta_racuna_novi: string | number | null;
  vrsta_racuna_pod: string | number | null;
  ukupno?: number | string | null;
  racun_placen?: number | string | null;
}

// Neplaćen račun: u ziralni.q_racun_gl racun_placen je "Da"/"Ne" (u
// tabeli 0/1), pa se prihvataju i "Ne" i 0.
const racunNeplacen = (r: RacunKupca) => {
  const v = String(r.racun_placen ?? "").trim().toLowerCase();
  return v === "ne" || v === "0";
};

// Oznaka računa kao u unosu računa (racuniZiralni/racuniGotovinski):
// MP/VP/Drugo-podvrsta-broj / GG (godina iz datuma računa).
export const oznakaRacuna = (r: RacunKupca) => {
  const vrsta = Number(r.vrsta_racuna_novi);
  const prefiks = vrsta === 1 ? "MP" : vrsta === 2 ? "VP" : "Drugo";
  const godina = String(r.datum_racuna ?? "").slice(2, 4);
  return `${prefiks}-${r.vrsta_racuna_pod ?? 0}-${r.broj_racuna} / ${godina}`;
};

// "YYYY-MM-DD ..." -> "dd.MM.yyyy"
const prikazDatumaRacuna = (v: string | null) => {
  const m = String(v ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : (v ?? "–");
};

// Red iz erp.kalkulacija_gl_pregled (GET /api/kalkulacije/glavni).
export interface KalkulacijaDobavljaca {
  sifra_kalkulacije: number;
  datum_kalkulacije: string | null;
  sifra_dobavljaca: number | string | null;
  naziv_dobavljaca?: string | null;
  broj_racuna: string | number | null;
  duzi_se_za_iznos: number | string | null;
  racun_placen: number | string | null;
  vrsta_kalkulacije: string | null;
  kalkulacija_stornirana: number | string | null;
}

// Za uplatu se nude neplaćene kalkulacije. Stornirana kalkulacija se smatra
// plaćenom (ne duži se za iznos), a KO je sam storno dokument.
export const kalkulacijaZaUplatu = (k: KalkulacijaDobavljaca) =>
  Number(k.racun_placen) === 0 &&
  Number(k.kalkulacija_stornirana) === 0 &&
  (k.vrsta_kalkulacije ?? "").trim().toUpperCase() !== "KO";

export const oznakaKalkulacije = (k: KalkulacijaDobavljaca) =>
  `${(k.vrsta_kalkulacije ?? "").trim().toUpperCase()} ${k.sifra_kalkulacije}`.trim();

// Red iz erp.kalkulacija_troskovi_pregled (GET /api/troskovi/pregled) —
// račun troška iz ziralni.kuf. sifra_kuf (= kuf.sifra_tabele) ide u sifra_veze.
export interface TrosakKuf {
  sifra_kuf: number;
  datum_racuna: string | null;
  sifra_dobavljaca: number | string | null;
  broj_racuna: string | number | null;
  opis: string | null;
  dodatni_opis_troska: string | null;
  ukupno: number | string | null;
  racun_placen: number | string | null;
}

export const oznakaKufa = (t: TrosakKuf) =>
  `KUF ${t.sifra_kuf} (rač. ${String(t.broj_racuna ?? "–").trim()})`;

// Iznos izabranog dokumenta za polje "Iznos" — djelimična uplata nije
// dozvoljena, pa se uplaćuje uvijek cijeli iznos.
const iznosDokumenta = (v: number | string | null | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n.toFixed(2) : "";
};

// Stavka pripremljena za slanje — polja kao u JSON-u za
// erp.izvodi_uplate_unos. sifra_radnika i vreme_uplate dodaje server;
// naziv_partnera je samo za prikaz.
interface NovaStavka {
  kljuc: number;
  vrsta_uplate: number;
  sifra_partnera: number;
  naziv_partnera: string;
  datum_uplate: string;
  uplaceno: number;
  sifra_veze: number;
  // Samo za prikaz — izabrani račun ili kalkulacija (ne šalje se).
  veza_prikaz: string | null;
  opis: string;
  napomena: string;
  sifra_blagajne: number;
  dozvoli_storniranje: number;
  konto_knjizenja: number;
}

// Dokument koji se nakon unosa uplate označava plaćenim
// (erp.izvodi_uplate_azuriranje_placenosti).
interface DokumentPlacenost {
  tip_dokumenta: "RACUN" | "KALKULACIJA" | "KUF";
  sifra_dokumenta: number;
  // Samo za prikaz u modalu (ne šalje se).
  oznaka: string;
}

const TIP_DOKUMENTA_PO_VEZI: Partial<
  Record<NonNullable<VrstaUplate["veza"]>, DokumentPlacenost["tip_dokumenta"]>
> = {
  racun: "RACUN",
  kalkulacija: "KALKULACIJA",
  kuf: "KUF",
};

const dokumentiZaPlacenost = (stavke: NovaStavka[]): DokumentPlacenost[] =>
  stavke.flatMap((s) => {
    const veza = vrstaPoKodu(s.vrsta_uplate).veza;
    const tip = veza ? TIP_DOKUMENTA_PO_VEZI[veza] : undefined;
    if (!tip || s.sifra_veze <= 0) return [];
    return [
      {
        tip_dokumenta: tip,
        sifra_dokumenta: s.sifra_veze,
        oznaka: s.veza_prikaz ?? `${tip} ${s.sifra_veze}`,
      },
    ];
  });

// Modal čuvanja: 1. unos uplata, 2. ažuriranje plaćenosti dokumenata.
type StatusKoraka = "ceka" | "radi" | "ok" | "greska" | "nema";

interface ObradaCuvanja {
  unos: StatusKoraka;
  unosPoruka: string | null;
  placenost: StatusKoraka;
  placenostPoruka: string | null;
  dokumenti: DokumentPlacenost[];
}

function KorakObrade({
  status,
  naslov,
  poruka,
}: {
  status: StatusKoraka;
  naslov: string;
  poruka: string | null;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-5 h-5 flex items-center justify-center flex-shrink-0 mt-0.5">
        {status === "radi" ? (
          <Loader2 size={17} className="animate-spin" style={{ color: PRIMARY }} />
        ) : status === "ok" ? (
          <CheckCircle2 size={17} style={{ color: ACCENT }} />
        ) : status === "greska" ? (
          <AlertCircle size={17} className="text-red-500" />
        ) : status === "nema" ? (
          <CheckCircle2 size={17} className="text-gray-300 dark:text-[#5f5878]" />
        ) : (
          <span className="w-3 h-3 rounded-full border-2 border-gray-300 dark:border-[#5f5878]" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p
          className={`text-sm font-semibold ${
            status === "ceka" || status === "nema"
              ? "text-gray-400 dark:text-[#5f5878]"
              : "text-gray-800 dark:text-[#ede9f6]"
          }`}
        >
          {naslov}
        </p>
        {poruka && (
          <p
            className={`text-xs mt-0.5 ${
              status === "greska"
                ? "text-red-600 dark:text-red-400"
                : "text-gray-500 dark:text-[#7d7498]"
            }`}
          >
            {poruka}
          </p>
        )}
      </div>
    </div>
  );
}

// Datum izvoda iz baze ("yyyy-MM-dd" ili "yyyy-MM-dd HH:mm:ss") ->
// "yyyy-MM-dd"; null ako ga nema. Svaka stavka dobija datum izvoda.
const datumIzvodaIso = (v: string | null) => {
  const m = String(v ?? "").match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
};

const prikazDatuma = (iso: string) => {
  const [g, m, d] = iso.split("-");
  return g && m && d ? `${d}.${m}.${g}.` : iso;
};

const inputCls =
  "w-full px-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] bg-white dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6]";
const labelCls = "block text-xs text-gray-500 dark:text-[#7d7498] mb-1";

export function IzvodiUnosForma({
  izvod,
  sacuvaneStavke,
  onSpremljeno,
}: {
  izvod: IzvodRed;
  // Stavke koje su već u bazi (erp.izvodi_uplate_pregled) — prikaz desno,
  // ispod nesačuvanih.
  sacuvaneStavke: UplataRed[];
  onSpremljeno: () => void;
}) {
  const [partneri, setPartneri] = useState<Partner[]>([]);
  const [partneriLoading, setPartneriLoading] = useState(true);

  // Polja forme
  const [vrsta, setVrsta] = useState(1);
  const [partner, setPartner] = useState<Partner | null>(null);
  const [pretraga, setPretraga] = useState("");
  const [pokaziListu, setPokaziListu] = useState(false);
  // Datum uplate se definiše na nivou izvoda — sve stavke dobijaju datum
  // izvoda i ne mijenja se po stavci.
  const datumUplate = datumIzvodaIso(izvod.datum_izvoda);
  const [iznos, setIznos] = useState("");
  const [sifraVeze, setSifraVeze] = useState("");
  const [opis, setOpis] = useState("");
  const [napomena, setNapomena] = useState("");
  const [dozvoliStorniranje, setDozvoliStorniranje] = useState(true);
  const [greskaForme, setGreskaForme] = useState<string | null>(null);

  // Stavke spremne za slanje
  const [stavke, setStavke] = useState<NovaStavka[]>([]);
  const [slanje, setSlanje] = useState(false);
  const [obrada, setObrada] = useState<ObradaCuvanja | null>(null);

  // Izbor računa kupca (vrsta 1) — sifra_tabele računa ide u sifra_veze.
  // Isti modal (otvoren, loading, greška, pretraga) služi i za kalkulacije
  // dobavljača (vrsta 2) — tada sifra_kalkulacije ide u sifra_veze.
  const [izborRacunaOtvoren, setIzborRacunaOtvoren] = useState(false);
  const [racuni, setRacuni] = useState<RacunKupca[]>([]);
  const [racuniLoading, setRacuniLoading] = useState(false);
  const [racuniGreska, setRacuniGreska] = useState<string | null>(null);
  const [pretragaRacuna, setPretragaRacuna] = useState("");
  const [izabraniRacun, setIzabraniRacun] = useState<RacunKupca | null>(null);
  const [kalkulacije, setKalkulacije] = useState<KalkulacijaDobavljaca[]>([]);
  const [izabranaKalkulacija, setIzabranaKalkulacija] =
    useState<KalkulacijaDobavljaca | null>(null);
  // Računi troškova iz KUF-a (vrsta 3) — sifra_kuf ide u sifra_veze.
  const [troskovi, setTroskovi] = useState<TrosakKuf[]>([]);
  const [izabraniTrosak, setIzabraniTrosak] = useState<TrosakKuf | null>(null);

  const pretragaRef = useRef<HTMLDivElement>(null);
  const kljucRef = useRef(1);

  const izabranaVrsta = vrstaPoKodu(vrsta);
  const izborKalkulacije = izabranaVrsta.veza === "kalkulacija";
  const izborKufa = izabranaVrsta.veza === "kuf";
  // Šifra veze > 0: iznos dolazi iz dokumenta i ne može se ručno mijenjati.
  const iznosZakljucan = parseInt(sifraVeze, 10) > 0;

  const otvoriIzborRacuna = async () => {
    if (!partner) return;
    setIzborRacunaOtvoren(true);
    setPretragaRacuna("");
    setRacuniLoading(true);
    setRacuniGreska(null);
    try {
      const res = await fetch(
        `${API_URL}/api/racuni/istorija?sifraPartnera=${partner.partner_id}&sve=1`,
        { credentials: "include" },
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok || d.success === false) {
        throw new Error(d.error || d.message || "Greška pri učitavanju računa");
      }
      // Za uplatu se nude samo neplaćeni računi. Filtrira se ovdje, a ne u
      // ruti — /api/racuni/istorija koristi i unos računa (svi računi).
      setRacuni(((d.data ?? []) as RacunKupca[]).filter(racunNeplacen));
    } catch (e: unknown) {
      setRacuni([]);
      setRacuniGreska(
        e instanceof Error ? e.message : "Greška pri učitavanju računa",
      );
    } finally {
      setRacuniLoading(false);
    }
  };

  const izaberiRacun = (r: RacunKupca) => {
    setIzabraniRacun(r);
    setSifraVeze(String(r.sifra_tabele));
    setIzabranaKalkulacija(null);
    setIzabraniTrosak(null);
    if (!opis.trim() || opis.startsWith("Uplata po ")) {
      setOpis(`Uplata po računu ${oznakaRacuna(r)}`);
    }
    setIznos(iznosDokumenta(r.ukupno));
    setIzborRacunaOtvoren(false);
  };

  const otvoriIzborKalkulacije = async () => {
    if (!partner) return;
    setIzborRacunaOtvoren(true);
    setPretragaRacuna("");
    setRacuniLoading(true);
    setRacuniGreska(null);
    try {
      const res = await fetch(`${API_URL}/api/kalkulacije/glavni`, {
        credentials: "include",
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || d.success === false) {
        throw new Error(
          d.error || d.message || "Greška pri učitavanju kalkulacija",
        );
      }
      setKalkulacije(
        ((d.data ?? []) as KalkulacijaDobavljaca[])
          .filter(
            (k) =>
              String(k.sifra_dobavljaca) === String(partner.partner_id) &&
              kalkulacijaZaUplatu(k),
          )
          .sort((a, b) =>
            String(a.datum_kalkulacije ?? "").localeCompare(
              String(b.datum_kalkulacije ?? ""),
            ),
          ),
      );
    } catch (e: unknown) {
      setKalkulacije([]);
      setRacuniGreska(
        e instanceof Error ? e.message : "Greška pri učitavanju kalkulacija",
      );
    } finally {
      setRacuniLoading(false);
    }
  };

  const izaberiKalkulaciju = (k: KalkulacijaDobavljaca) => {
    setIzabranaKalkulacija(k);
    setSifraVeze(String(k.sifra_kalkulacije));
    setIzabraniRacun(null);
    setIzabraniTrosak(null);
    if (!opis.trim() || opis.startsWith("Uplata po ")) {
      setOpis(`Uplata po kalkulaciji ${oznakaKalkulacije(k)}`);
    }
    setIznos(iznosDokumenta(k.duzi_se_za_iznos));
    setIzborRacunaOtvoren(false);
  };

  const otvoriIzborKufa = async () => {
    if (!partner) return;
    setIzborRacunaOtvoren(true);
    setPretragaRacuna("");
    setRacuniLoading(true);
    setRacuniGreska(null);
    try {
      const res = await fetch(`${API_URL}/api/troskovi/pregled`, {
        credentials: "include",
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || d.success === false) {
        throw new Error(d.error || d.message || "Greška pri učitavanju KUF-a");
      }
      // Samo neplaćeni računi troškova izabranog dobavljača.
      setTroskovi(
        ((d.data ?? []) as TrosakKuf[])
          .filter(
            (t) =>
              String(t.sifra_dobavljaca) === String(partner.partner_id) &&
              Number(t.racun_placen) === 0,
          )
          .sort((a, b) =>
            String(a.datum_racuna ?? "").localeCompare(
              String(b.datum_racuna ?? ""),
            ),
          ),
      );
    } catch (e: unknown) {
      setTroskovi([]);
      setRacuniGreska(
        e instanceof Error ? e.message : "Greška pri učitavanju KUF-a",
      );
    } finally {
      setRacuniLoading(false);
    }
  };

  const izaberiTrosak = (t: TrosakKuf) => {
    setIzabraniTrosak(t);
    setSifraVeze(String(t.sifra_kuf));
    setIzabraniRacun(null);
    setIzabranaKalkulacija(null);
    if (!opis.trim() || opis.startsWith("Uplata po ")) {
      setOpis(
        `Uplata po računu ${String(t.broj_racuna ?? "").trim()}${
          t.opis ? ` — ${String(t.opis).trim()}` : ""
        }`.slice(0, 254),
      );
    }
    setIznos(iznosDokumenta(t.ukupno));
    setIzborRacunaOtvoren(false);
  };

  const filtriraniTroskovi = useMemo(() => {
    const q = pretragaRacuna.trim().toLowerCase();
    if (!q) return troskovi;
    return troskovi.filter(
      (t) =>
        String(t.broj_racuna ?? "").toLowerCase().includes(q) ||
        String(t.opis ?? "").toLowerCase().includes(q) ||
        String(t.dodatni_opis_troska ?? "").toLowerCase().includes(q) ||
        String(t.sifra_kuf) === q,
    );
  }, [troskovi, pretragaRacuna]);

  const filtriraneKalkulacije = useMemo(() => {
    const q = pretragaRacuna.trim().toLowerCase();
    if (!q) return kalkulacije;
    return kalkulacije.filter(
      (k) =>
        oznakaKalkulacije(k).toLowerCase().includes(q) ||
        String(k.broj_racuna ?? "").toLowerCase().includes(q),
    );
  }, [kalkulacije, pretragaRacuna]);

  const filtriraniRacuni = useMemo(() => {
    const q = pretragaRacuna.trim().toLowerCase();
    if (!q) return racuni;
    return racuni.filter(
      (r) => oznakaRacuna(r).toLowerCase().includes(q),
    );
  }, [racuni, pretragaRacuna]);

  useEffect(() => {
    fetch(`${API_URL}/api/partneri/lista-sve`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((json) => setPartneri(json.data ?? json ?? []))
      .catch(() => setPartneri([]))
      .finally(() => setPartneriLoading(false));
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        pretragaRef.current &&
        !pretragaRef.current.contains(e.target as Node)
      ) {
        setPokaziListu(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtriraniPartneri = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    if (!q) return partneri.slice(0, 50);
    return partneri
      .filter(
        (p) =>
          p.naziv.toLowerCase().includes(q) ||
          (p.skraceni_naziv ?? "").toLowerCase().includes(q) ||
          String(p.partner_id) === q,
      )
      .slice(0, 50);
  }, [partneri, pretraga]);

  const izaberiPartnera = (p: Partner) => {
    setPartner(p);
    setPretraga("");
    setPokaziListu(false);
  };

  // Promjena partnera poništava vezu — dokument pripada prethodnom partneru.
  const ponistiVezu = () => {
    if (iznosZakljucan) setIznos("");
    setSifraVeze("");
    setIzabraniRacun(null);
    setIzabranaKalkulacija(null);
    setIzabraniTrosak(null);
  };

  // Ručna izmjena šifre veze odvaja izabrani dokument. Na 0 iznos ostaje i
  // može se mijenjati; druga šifra briše iznos jer on pripada starom dokumentu.
  const promijeniSifruVeze = (vrijednost: string) => {
    setSifraVeze(vrijednost);
    if (izabraniRacun || izabranaKalkulacija || izabraniTrosak) {
      setIzabraniRacun(null);
      setIzabranaKalkulacija(null);
      setIzabraniTrosak(null);
      if (parseInt(vrijednost, 10) > 0) setIznos("");
    }
  };

  const ocistiFormu = () => {
    setPartner(null);
    setPretraga("");
    setIznos("");
    setSifraVeze("");
    setIzabraniRacun(null);
    setIzabranaKalkulacija(null);
    setIzabraniTrosak(null);
    setOpis("");
    setNapomena("");
    setDozvoliStorniranje(true);
    setGreskaForme(null);
  };

  const dodajStavku = () => {
    const iznosBroj = parseFloat(iznos.replace(",", "."));
    if (!partner) {
      setGreskaForme(
        `Izaberite ${{ kupac: "kupca", dobavljac: "dobavljača", partner: "partnera" }[izabranaVrsta.partner]}`,
      );
      return;
    }
    const veza = sifraVeze.trim() === "" ? 0 : parseInt(sifraVeze, 10);
    if (!Number.isInteger(veza) || veza < 0) {
      setGreskaForme("Šifra veze mora biti cijeli broj");
      return;
    }
    if (veza > 0) {
      const dokumentIzabran =
        String(izabraniRacun?.sifra_tabele) === String(veza) ||
        String(izabranaKalkulacija?.sifra_kalkulacije) === String(veza) ||
        String(izabraniTrosak?.sifra_kuf) === String(veza);
      if (!dokumentIzabran) {
        setGreskaForme(
          "Izaberite dokument iz liste ili stavite šifru veze na 0",
        );
        return;
      }
      if (stavke.some((s) => s.vrsta_uplate === vrsta && s.sifra_veze === veza)) {
        setGreskaForme("Ovaj dokument je već dodat u stavke");
        return;
      }
    }
    if (!Number.isFinite(iznosBroj) || iznosBroj <= 0) {
      setGreskaForme(
        veza > 0
          ? "Izabrani dokument nema iznos za uplatu"
          : "Unesite iznos veći od 0",
      );
      return;
    }
    if (!datumUplate) {
      setGreskaForme("Izvod nema upisan datum — provjerite izvod");
      return;
    }
    setStavke((prev) => [
      ...prev,
      {
        kljuc: kljucRef.current++,
        vrsta_uplate: vrsta,
        sifra_partnera: partner.partner_id,
        naziv_partnera: partner.naziv,
        datum_uplate: datumUplate,
        uplaceno: Math.round(iznosBroj * 100) / 100,
        sifra_veze: veza,
        veza_prikaz:
          izabraniRacun && String(izabraniRacun.sifra_tabele) === String(veza)
            ? `Račun ${oznakaRacuna(izabraniRacun)}`
            : izabranaKalkulacija &&
                String(izabranaKalkulacija.sifra_kalkulacije) === String(veza)
              ? `Kalkulacija ${oznakaKalkulacije(izabranaKalkulacija)}`
              : izabraniTrosak &&
                  String(izabraniTrosak.sifra_kuf) === String(veza)
                ? oznakaKufa(izabraniTrosak)
                : null,
        opis: opis.trim(),
        napomena: napomena.trim(),
        sifra_blagajne: izvod.redni_broj,
        dozvoli_storniranje: dozvoliStorniranje ? 1 : 0,
        konto_knjizenja: 0,
      },
    ]);
    ocistiFormu();
  };

  const ukloniStavku = (kljuc: number) =>
    setStavke((prev) => prev.filter((s) => s.kljuc !== kljuc));

  const sumaUplata = stavke
    .filter((s) => vrstaPoKodu(s.vrsta_uplate).tip === "uplata")
    .reduce((a, s) => a + s.uplaceno, 0);
  const sumaIsplata = stavke
    .filter((s) => vrstaPoKodu(s.vrsta_uplate).tip === "isplata")
    .reduce((a, s) => a + s.uplaceno, 0);

  // Šalju se samo stavke koje još nisu sačuvane (lista `stavke`); sačuvane
  // su već u bazi i dolaze kroz sacuvaneStavke. Nakon uspjeha iz liste se
  // uklanjaju tačno poslane stavke — ako operater doda novu dok čuvanje
  // traje, ona ostaje nesačuvana i ide tek sa sljedećim "Sačuvaj unos".
  const spremi = async () => {
    if (stavke.length === 0 || slanje) return;
    const zaSlanje = stavke;
    const poslaniKljucevi = new Set(zaSlanje.map((s) => s.kljuc));
    const dokumenti = dokumentiZaPlacenost(zaSlanje);
    setSlanje(true);
    setObrada({
      unos: "radi",
      unosPoruka: null,
      placenost: "ceka",
      placenostPoruka: null,
      dokumenti,
    });
    let unosUspio = false;
    try {
      const res = await fetch(`${API_URL}/api/izvodi/uplate-unos`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stavke: zaSlanje.map((s) => ({
            vrsta_uplate: s.vrsta_uplate,
            sifra_partnera: s.sifra_partnera,
            datum_uplate: s.datum_uplate,
            uplaceno: s.uplaceno,
            sifra_veze: s.sifra_veze,
            opis: s.opis,
            napomena: s.napomena,
            sifra_blagajne: s.sifra_blagajne,
            dozvoli_storniranje: s.dozvoli_storniranje,
            konto_knjizenja: s.konto_knjizenja,
          })),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) {
        throw new Error(d.message || d.error || "Greška pri unosu stavki");
      }
      const broj = Number(d.broj ?? zaSlanje.length);
      setObrada((o) =>
        o && {
          ...o,
          unos: "ok",
          unosPoruka:
            d.prvaSifra != null
              ? broj === 1
                ? `Sačuvana 1 stavka (šifra uplate ${d.prvaSifra})`
                : `Sačuvano stavki: ${broj} (šifre uplata ${d.prvaSifra}–${d.posljednjaSifra})`
              : `Sačuvano stavki: ${broj}`,
        },
      );
      setStavke((prev) => prev.filter((s) => !poslaniKljucevi.has(s.kljuc)));
      onSpremljeno();
      unosUspio = true;
    } catch (e: unknown) {
      setObrada((o) =>
        o && {
          ...o,
          unos: "greska",
          unosPoruka:
            e instanceof Error ? e.message : "Greška pri unosu stavki",
        },
      );
    }
    if (unosUspio) await azurirajPlacenost(dokumenti);
    setSlanje(false);
  };

  // Drugi korak. Uplate su tada već sačuvane, pa ponovni pokušaj nakon greške
  // pokreće samo ovaj korak — nikad ponovo unos uplata.
  const azurirajPlacenost = async (dokumenti: DokumentPlacenost[]) => {
    if (dokumenti.length === 0) {
      setObrada((o) =>
        o && {
          ...o,
          placenost: "nema",
          placenostPoruka: "Nema računa, kalkulacija ni KUF-a za označavanje.",
        },
      );
      return;
    }
    setObrada((o) => o && { ...o, placenost: "radi", placenostPoruka: null });
    try {
      const res = await fetch(`${API_URL}/api/izvodi/azuriranje-placenosti`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dokumenti: dokumenti.map((x) => ({
            tip_dokumenta: x.tip_dokumenta,
            sifra_dokumenta: x.sifra_dokumenta,
            placen: 1,
          })),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) {
        throw new Error(
          d.message || d.error || "Greška pri ažuriranju plaćenosti",
        );
      }
      setObrada((o) =>
        o && {
          ...o,
          placenost: "ok",
          placenostPoruka: `Označeno plaćenim — računa: ${d.brojRacuna ?? 0}, kalkulacija: ${d.brojKalkulacija ?? 0}, KUF: ${d.brojKuf ?? 0}`,
        },
      );
    } catch (e: unknown) {
      setObrada((o) =>
        o && {
          ...o,
          placenost: "greska",
          placenostPoruka:
            e instanceof Error
              ? e.message
              : "Greška pri ažuriranju plaćenosti",
        },
      );
    }
  };

  const ponoviPlacenost = async () => {
    if (!obrada || slanje) return;
    setSlanje(true);
    await azurirajPlacenost(obrada.dokumenti);
    setSlanje(false);
  };

  return (
    <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(340px,440px)_1fr] items-start">
      {/* LIJEVO — unos nove stavke */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden lg:sticky lg:top-4">
        <div
          className="px-4 py-2.5 text-[10px] font-bold tracking-widest uppercase"
          style={{ background: `${PRIMARY}0a`, color: PRIMARY }}
        >
          Nova stavka — izvod #{izvod.sifra_izvoda}
        </div>

        <div className="p-4 grid gap-3 grid-cols-2">
          {/* Vrsta uplate */}
          <div className="col-span-2">
            <label className={labelCls}>Vrsta uplate</label>
            <select
              value={vrsta}
              onChange={(e) => {
                // Promjena vrste odmah čisti sva popunjena polja (partner,
                // iznos, veza, opis, napomena); datum ostaje.
                ocistiFormu();
                setVrsta(Number(e.target.value));
              }}
              className={inputCls}
            >
              {VRSTE_UPLATE_UNOS.map((v) => (
                <option key={v.kod} value={v.kod}>
                  {v.kod} — {v.naziv}
                </option>
              ))}
            </select>
            <span
              className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
              style={
                izabranaVrsta.tip === "uplata"
                  ? { background: `${ACCENT}26`, color: ACCENT }
                  : { background: "#ef444420", color: "#ef4444" }
              }
            >
              {izabranaVrsta.tip === "uplata"
                ? "UPLATA — novac ulazi"
                : "ISPLATA — novac izlazi"}
            </span>
          </div>

          {/* Partner */}
          <div className="col-span-2" ref={pretragaRef}>
            <div className="flex items-center justify-between">
              <label className={labelCls}>
                {OZNAKA_PARTNERA[izabranaVrsta.partner]}
              </label>
              {partner?.partner_id !== NEPOZNAT_PARTNER.partner_id && (
                <button
                  type="button"
                  onClick={() => {
                    izaberiPartnera(NEPOZNAT_PARTNER);
                    ponistiVezu();
                  }}
                  className="mb-1 text-[11px] font-semibold hover:underline"
                  style={{ color: PRIMARY }}
                >
                  Nepoznat partner
                </button>
              )}
            </div>
            {partner ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#785E9E] bg-[#785E9E0a]">
                <span className="flex-1 min-w-0 text-sm font-semibold text-gray-800 dark:text-[#ede9f6] truncate">
                  {partner.naziv}
                </span>
                <span className="text-[11px] text-gray-400 dark:text-[#5f5878]">
                  #{partner.partner_id}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPartner(null);
                    ponistiVezu();
                  }}
                  title="Promijeni partnera"
                  className="text-gray-400 hover:text-red-500"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878]"
                />
                <input
                  type="text"
                  value={pretraga}
                  onChange={(e) => {
                    setPretraga(e.target.value);
                    setPokaziListu(true);
                  }}
                  onFocus={() => setPokaziListu(true)}
                  placeholder={
                    partneriLoading
                      ? "Učitavanje partnera..."
                      : "Pretraga po nazivu ili šifri..."
                  }
                  disabled={partneriLoading}
                  className={`${inputCls} pl-8`}
                />
                {pokaziListu && !partneriLoading && (
                  <div className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto rounded-xl border border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#1e1a2d] shadow-lg">
                    <button
                      type="button"
                      onClick={() => izaberiPartnera(NEPOZNAT_PARTNER)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm font-semibold border-b border-gray-100 dark:border-[#2d2648] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                      style={{ color: PRIMARY }}
                    >
                      <span className="flex-1">{NEPOZNAT_PARTNER.naziv}</span>
                      <span className="text-[11px] opacity-70">#-1</span>
                    </button>
                    {filtriraniPartneri.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-gray-400 dark:text-[#5f5878]">
                        Nema rezultata
                      </div>
                    ) : (
                      filtriraniPartneri.map((p) => (
                        <button
                          key={p.partner_id}
                          type="button"
                          onClick={() => izaberiPartnera(p)}
                          className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                        >
                          <span className="flex-1 min-w-0 truncate text-gray-700 dark:text-[#c5bfd8]">
                            {p.naziv}
                          </span>
                          <span className="text-[11px] text-gray-400 dark:text-[#5f5878]">
                            #{p.partner_id}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Veza (račun / kalkulacija / KUF) */}
          <div className="col-span-2">
            <label className={labelCls}>
              Šifra veze
              {izabranaVrsta.veza && ` (${NAZIV_VEZE[izabranaVrsta.veza]})`}
            </label>
            <div className="flex gap-2">
              <div className="flex-1 min-w-0">
                <input
                  type="number"
                  min={0}
                  value={sifraVeze}
                  onChange={(e) => promijeniSifruVeze(e.target.value)}
                  placeholder="0"
                  className={`${inputCls} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`}
                />
              </div>
              {iznosZakljucan && (
                <button
                  type="button"
                  onClick={() => promijeniSifruVeze("0")}
                  title="Vrati šifru veze na 0 i otključaj ručni unos iznosa"
                  className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold border border-red-200 dark:border-red-900 text-red-500 whitespace-nowrap transition-all hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <X size={13} />
                  Na 0
                </button>
              )}
              {izabranaVrsta.veza === "racun" && (
                // Računi izabranog kupca — sifra_tabele računa ide u sifra_veze.
                <button
                  type="button"
                  onClick={() => void otvoriIzborRacuna()}
                  disabled={!partner || partner.partner_id < 0}
                  title={
                    !partner
                      ? "Prvo izaberite kupca"
                      : partner.partner_id < 0
                        ? "Nepoznat partner nema račune"
                        : "Pregled računa izabranog kupca"
                  }
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-400 dark:disabled:border-[#3a3158] dark:disabled:text-[#5f5878] enabled:hover:bg-purple-50 dark:enabled:hover:bg-[#2d2648]"
                  style={
                    partner && partner.partner_id > 0
                      ? { borderColor: PRIMARY, color: PRIMARY }
                      : undefined
                  }
                >
                  <FileSearch size={13} />
                  Izaberi {NAZIV_VEZE.racun}
                </button>
              )}
              {izborKalkulacije && (
                // Kalkulacije izabranog dobavljača — sifra_kalkulacije ide u sifra_veze.
                <button
                  type="button"
                  onClick={() => void otvoriIzborKalkulacije()}
                  disabled={!partner || partner.partner_id < 0}
                  title={
                    !partner
                      ? "Prvo izaberite dobavljača"
                      : partner.partner_id < 0
                        ? "Nepoznat partner nema kalkulacije"
                        : "Pregled neplaćenih kalkulacija dobavljača"
                  }
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-400 dark:disabled:border-[#3a3158] dark:disabled:text-[#5f5878] enabled:hover:bg-purple-50 dark:enabled:hover:bg-[#2d2648]"
                  style={
                    partner && partner.partner_id > 0
                      ? { borderColor: PRIMARY, color: PRIMARY }
                      : undefined
                  }
                >
                  <FileSearch size={13} />
                  Izaberi {NAZIV_VEZE.kalkulacija}
                </button>
              )}
              {izborKufa && (
                // Neplaćeni računi troškova dobavljača — sifra_kuf ide u sifra_veze.
                <button
                  type="button"
                  onClick={() => void otvoriIzborKufa()}
                  disabled={!partner || partner.partner_id < 0}
                  title={
                    !partner
                      ? "Prvo izaberite dobavljača"
                      : partner.partner_id < 0
                        ? "Nepoznat partner nema KUF račune"
                        : "Pregled neplaćenih računa troškova (KUF) dobavljača"
                  }
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-400 dark:disabled:border-[#3a3158] dark:disabled:text-[#5f5878] enabled:hover:bg-purple-50 dark:enabled:hover:bg-[#2d2648]"
                  style={
                    partner && partner.partner_id > 0
                      ? { borderColor: PRIMARY, color: PRIMARY }
                      : undefined
                  }
                >
                  <FileSearch size={13} />
                  Izaberi KUF
                </button>
              )}
            </div>
            {izabraniRacun &&
              String(izabraniRacun.sifra_tabele) === sifraVeze && (
                <div className="mt-1 text-[11px]" style={{ color: PRIMARY }}>
                  Račun {oznakaRacuna(izabraniRacun)} od{" "}
                  {prikazDatumaRacuna(izabraniRacun.datum_racuna)}
                </div>
              )}
            {izabranaKalkulacija &&
              String(izabranaKalkulacija.sifra_kalkulacije) === sifraVeze && (
                <div className="mt-1 text-[11px]" style={{ color: PRIMARY }}>
                  Kalkulacija {oznakaKalkulacije(izabranaKalkulacija)} od{" "}
                  {prikazDatumaRacuna(izabranaKalkulacija.datum_kalkulacije)}
                </div>
              )}
            {izabraniTrosak &&
              String(izabraniTrosak.sifra_kuf) === sifraVeze && (
                <div className="mt-1 text-[11px]" style={{ color: PRIMARY }}>
                  {oznakaKufa(izabraniTrosak)} od{" "}
                  {prikazDatumaRacuna(izabraniTrosak.datum_racuna)}
                  {izabraniTrosak.opis && ` · ${izabraniTrosak.opis}`}
                </div>
              )}
          </div>

          {/* Datum — uvijek datum izvoda, ne može se mijenjati */}
          <div>
            <label className={labelCls}>Datum uplate</label>
            <div className="relative">
              <input
                type="text"
                readOnly
                disabled
                value={datumUplate ? prikazDatuma(datumUplate).replace(/\.$/, "") : "–"}
                title="Datum uplate je datum izvoda i ne mijenja se po stavci"
                className={`${inputCls} pr-8 bg-gray-100 dark:bg-[#1a1626] cursor-not-allowed`}
              />
              <Lock
                size={13}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878] pointer-events-none"
              />
            </div>
          </div>

          {/* Iznos */}
          <div>
            <label className={labelCls}>Iznos (KM)</label>
            <input
              type="text"
              inputMode="decimal"
              value={iznos}
              onChange={(e) => setIznos(e.target.value)}
              readOnly={iznosZakljucan}
              title={
                iznosZakljucan
                  ? "Iznos je preuzet iz dokumenta. Za ručni unos vratite šifru veze na 0."
                  : undefined
              }
              placeholder="0,00"
              className={`${inputCls} text-right font-bold ${
                iznosZakljucan
                  ? "!bg-gray-100 dark:!bg-[#1a1626] cursor-not-allowed"
                  : ""
              }`}
            />
          </div>

          {/* Opis */}
          <div className="col-span-2">
            <label className={labelCls}>Opis</label>
            <input
              type="text"
              value={opis}
              onChange={(e) => setOpis(e.target.value)}
              maxLength={254}
              placeholder="npr. Uplata po računu"
              className={inputCls}
            />
          </div>

          {/* Napomena */}
          <div className="col-span-2">
            <label className={labelCls}>Napomena</label>
            <input
              type="text"
              value={napomena}
              onChange={(e) => setNapomena(e.target.value)}
              maxLength={254}
              className={inputCls}
            />
          </div>

          <div className="col-span-2 flex flex-wrap items-center gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-[#9e96b8] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dozvoliStorniranje}
                onChange={(e) => setDozvoliStorniranje(e.target.checked)}
                className="accent-[#785E9E]"
              />
              Dozvoli storniranje
            </label>

            {greskaForme && (
              <span className="flex items-center gap-1.5 text-xs text-red-500">
                <AlertCircle size={13} />
                {greskaForme}
              </span>
            )}

            <button
              type="button"
              onClick={dodajStavku}
              className="ml-auto flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white transition-all hover:brightness-110"
              style={{ background: PRIMARY }}
            >
              <Plus size={15} />
              Dodaj stavku
            </button>
          </div>
        </div>
      </div>

      {/* Tok čuvanja: unos uplata, pa ažuriranje plaćenosti dokumenata */}
      {obrada && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-md rounded-2xl border border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#261f38] shadow-2xl p-5">
            <p className="text-sm font-bold text-gray-800 dark:text-[#ede9f6] mb-4">
              Čuvanje unosa
            </p>
            <div className="space-y-4">
              <KorakObrade
                status={obrada.unos}
                naslov="Unos uplata"
                poruka={obrada.unosPoruka}
              />
              <KorakObrade
                status={obrada.placenost}
                naslov="Ažuriranje plaćenosti (računi, kalkulacije, KUF)"
                poruka={obrada.placenostPoruka}
              />
            </div>

            {obrada.unos === "greska" && (
              <p className="mt-4 text-xs text-gray-500 dark:text-[#7d7498]">
                Ništa nije sačuvano. Stavke su ostale u listi.
              </p>
            )}
            {obrada.placenost === "greska" && (
              <div className="mt-4 px-3 py-2 rounded-xl text-xs bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400">
                Uplate JESU sačuvane, ali ovi dokumenti NISU označeni plaćenim:{" "}
                {obrada.dokumenti.map((x) => x.oznaka).join(", ")}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              {obrada.placenost === "greska" && (
                <button
                  type="button"
                  onClick={() => void ponoviPlacenost()}
                  disabled={slanje}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white transition-all hover:brightness-110 disabled:opacity-50"
                  style={{ background: PRIMARY }}
                >
                  Pokušaj ponovo
                </button>
              )}
              <button
                type="button"
                onClick={() => setObrada(null)}
                disabled={slanje}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all disabled:opacity-50"
              >
                Zatvori
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Izbor računa kupca / kalkulacije dobavljača */}
      {izborRacunaOtvoren && partner && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 px-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIzborRacunaOtvoren(false);
          }}
        >
          <div className="w-full max-w-2xl max-h-[80vh] flex flex-col rounded-2xl border border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#261f38] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 flex items-start gap-3 border-b border-gray-100 dark:border-[#2d2648]">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: `${PRIMARY}14` }}
              >
                <FileSearch size={18} style={{ color: PRIMARY }} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-gray-800 dark:text-[#ede9f6]">
                  {izborKalkulacije
                    ? "Neplaćene kalkulacije dobavljača"
                    : izborKufa
                      ? "Neplaćeni računi troškova (KUF)"
                      : "Neplaćeni računi kupca"}
                </p>
                <p className="text-xs text-gray-500 dark:text-[#7d7498] truncate">
                  {partner.naziv} · #{partner.partner_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIzborRacunaOtvoren(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-[#c5bfd8]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-gray-100 dark:border-[#2d2648]">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878]"
                />
                <input
                  type="text"
                  value={pretragaRacuna}
                  onChange={(e) => setPretragaRacuna(e.target.value)}
                  placeholder={
                    izborKalkulacije
                      ? "Pretraga po kalkulaciji ili broju računa..."
                      : izborKufa
                        ? "Pretraga po broju računa ili opisu..."
                        : "Pretraga po broju računa..."
                  }
                  autoFocus
                  className={`${inputCls} pl-8`}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {racuniLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-gray-400 dark:text-[#5f5878]">
                  <Loader2
                    size={18}
                    className="animate-spin"
                    style={{ color: PRIMARY }}
                  />
                  {izborKalkulacije
                    ? "Učitavanje kalkulacija..."
                    : izborKufa
                      ? "Učitavanje KUF-a..."
                      : "Učitavanje računa..."}
                </div>
              ) : racuniGreska ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-red-500">
                  <AlertCircle size={15} />
                  {racuniGreska}
                </div>
              ) : izborKalkulacije ? (
                filtriraneKalkulacije.length === 0 ? (
                  <div className="py-12 text-center text-sm text-gray-400 dark:text-[#5f5878]">
                    {kalkulacije.length === 0
                      ? "Dobavljač nema neplaćenih kalkulacija."
                      : "Nema kalkulacija za tu pretragu."}
                  </div>
                ) : (
                  <table className="w-full">
                    <thead className="sticky top-0 bg-white dark:bg-[#261f38]">
                      <tr className="text-[11px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878]">
                        <th className="text-left px-5 py-2">Kalkulacija</th>
                        <th className="text-left px-3 py-2">Broj računa</th>
                        <th className="text-left px-3 py-2">Datum</th>
                        <th className="text-right px-5 py-2">Duži se za</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtriraneKalkulacije.map((k) => {
                        const izabrana =
                          String(k.sifra_kalkulacije) === sifraVeze;
                        return (
                          <tr
                            key={k.sifra_kalkulacije}
                            onClick={() => izaberiKalkulaciju(k)}
                            className={`border-t border-gray-50 dark:border-[#2d2648] text-sm cursor-pointer transition-colors ${
                              izabrana
                                ? "bg-[#e3d9f7] dark:bg-[#3d3163]"
                                : "hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                            }`}
                          >
                            <td className="px-5 py-2 font-semibold text-gray-800 dark:text-[#ede9f6] whitespace-nowrap">
                              {oznakaKalkulacije(k)}
                            </td>
                            <td className="px-3 py-2 text-gray-500 dark:text-[#a99fc2] whitespace-nowrap">
                              {k.broj_racuna ?? "–"}
                            </td>
                            <td className="px-3 py-2 text-gray-500 dark:text-[#a99fc2] whitespace-nowrap">
                              {prikazDatumaRacuna(k.datum_kalkulacije)}
                            </td>
                            <td
                              className="px-5 py-2 text-right font-bold whitespace-nowrap"
                              style={{ color: PRIMARY }}
                            >
                              {k.duzi_se_za_iznos == null
                                ? "–"
                                : formatKM(k.duzi_se_za_iznos)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              ) : izborKufa ? (
                filtriraniTroskovi.length === 0 ? (
                  <div className="py-12 text-center text-sm text-gray-400 dark:text-[#5f5878]">
                    {troskovi.length === 0
                      ? "Dobavljač nema neplaćenih računa troškova."
                      : "Nema računa za tu pretragu."}
                  </div>
                ) : (
                  <table className="w-full">
                    <thead className="sticky top-0 bg-white dark:bg-[#261f38]">
                      <tr className="text-[11px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878]">
                        <th className="text-left px-5 py-2">Broj računa</th>
                        <th className="text-left px-3 py-2">Datum</th>
                        <th className="text-left px-3 py-2">Opis</th>
                        <th className="text-right px-5 py-2">Ukupno</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtriraniTroskovi.map((t) => {
                        const izabran = String(t.sifra_kuf) === sifraVeze;
                        return (
                          <tr
                            key={t.sifra_kuf}
                            onClick={() => izaberiTrosak(t)}
                            className={`border-t border-gray-50 dark:border-[#2d2648] text-sm cursor-pointer transition-colors ${
                              izabran
                                ? "bg-[#e3d9f7] dark:bg-[#3d3163]"
                                : "hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                            }`}
                          >
                            <td className="px-5 py-2 whitespace-nowrap">
                              <div className="font-semibold text-gray-800 dark:text-[#ede9f6]">
                                {String(t.broj_racuna ?? "–").trim()}
                              </div>
                              <div className="text-[11px] text-gray-400 dark:text-[#5f5878]">
                                KUF {t.sifra_kuf}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-gray-500 dark:text-[#a99fc2] whitespace-nowrap">
                              {prikazDatumaRacuna(t.datum_racuna)}
                            </td>
                            <td className="px-3 py-2 text-gray-600 dark:text-[#c5bfd8]">
                              {t.opis ?? "–"}
                              {t.dodatni_opis_troska &&
                                t.dodatni_opis_troska.trim() !== "-" && (
                                  <div className="text-[11px] text-gray-400 dark:text-[#5f5878]">
                                    {t.dodatni_opis_troska}
                                  </div>
                                )}
                            </td>
                            <td
                              className="px-5 py-2 text-right font-bold whitespace-nowrap"
                              style={{ color: PRIMARY }}
                            >
                              {t.ukupno == null ? "–" : formatKM(t.ukupno)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              ) : filtriraniRacuni.length === 0 ? (
                <div className="py-12 text-center text-sm text-gray-400 dark:text-[#5f5878]">
                  {racuni.length === 0
                    ? "Kupac nema neplaćenih računa."
                    : "Nema računa za tu pretragu."}
                </div>
              ) : (
                <table className="w-full">
                  <thead className="sticky top-0 bg-white dark:bg-[#261f38]">
                    <tr className="text-[11px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878]">
                      <th className="text-left px-5 py-2">Broj računa</th>
                      <th className="text-left px-3 py-2">Datum</th>
                      <th className="text-right px-5 py-2">Ukupno</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtriraniRacuni.map((r) => {
                      const izabran =
                        String(r.sifra_tabele) === sifraVeze;
                      return (
                        <tr
                          key={r.sifra_tabele}
                          onClick={() => izaberiRacun(r)}
                          className={`border-t border-gray-50 dark:border-[#2d2648] text-sm cursor-pointer transition-colors ${
                            izabran
                              ? "bg-[#e3d9f7] dark:bg-[#3d3163]"
                              : "hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                          }`}
                        >
                          <td className="px-5 py-2 font-semibold text-gray-800 dark:text-[#ede9f6] whitespace-nowrap">
                            {oznakaRacuna(r)}
                          </td>
                          <td className="px-3 py-2 text-gray-500 dark:text-[#a99fc2] whitespace-nowrap">
                            {prikazDatumaRacuna(r.datum_racuna)}
                          </td>
                          {/* sifra_tabele se ne prikazuje — koristi se samo
                              za sifra_veze pri izboru računa. */}
                          <td
                            className="px-5 py-2 text-right font-bold whitespace-nowrap"
                            style={{ color: PRIMARY }}
                          >
                            {r.ukupno == null ? "–" : formatKM(r.ukupno)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-5 py-2.5 text-[11px] text-gray-400 dark:text-[#5f5878] border-t border-gray-100 dark:border-[#2d2648]">
              Klik na {izborKalkulacije ? "kalkulaciju" : "račun"} veže dokument
              za uplatu i upisuje njegov iznos. Za ručni unos iznosa stavite
              šifru veze na 0.
            </div>
          </div>
        </div>
      )}

      {/* DESNO — stavke izvoda: nesačuvane (nove) na vrhu, pa sačuvane */}
      <div className="bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
        <div
          className="px-4 py-2.5 flex items-center gap-3 text-[10px] font-bold tracking-widest uppercase"
          style={{ background: `${PRIMARY}0a`, color: PRIMARY }}
        >
          <span className="flex-1">
            Stavke izvoda ({sacuvaneStavke.length + stavke.length})
          </span>
          {stavke.length > 0 && (
            <>
              <span style={{ color: ACCENT }}>+ {formatKM(sumaUplata)}</span>
              <span className="text-red-500">− {formatKM(sumaIsplata)}</span>
            </>
          )}
        </div>

        {/* Akcije iznad spiska — čuva se samo ono što još nije sačuvano */}
        <div className="px-4 py-3 flex flex-wrap items-center gap-3 border-b border-gray-100 dark:border-[#2d2648]">
          <button
            type="button"
            onClick={spremi}
            disabled={slanje || stavke.length === 0}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: ACCENT }}
          >
            {slanje ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Save size={14} />
            )}
            Sačuvaj unos
            {stavke.length > 0 && ` (${stavke.length})`}
          </button>
          {stavke.length > 0 && (
            <button
              type="button"
              onClick={() => setStavke([])}
              disabled={slanje}
              className="px-4 py-2 rounded-xl text-xs font-bold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all disabled:opacity-50"
            >
              Odbaci nesačuvane
            </button>
          )}
          <span className="text-[11px] text-gray-400 dark:text-[#5f5878]">
            {stavke.length === 0
              ? "Nema nesačuvanih stavki."
              : `Nesačuvanih stavki: ${stavke.length}`}
          </span>
        </div>

        {stavke.length === 0 && sacuvaneStavke.length === 0 ? (
          <div className="flex items-center justify-center gap-1.5 py-12 text-gray-400 dark:text-[#5f5878]">
            <span className="text-xs">Na izvodu još nema stavki</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878]">
                  <th className="text-left px-3 py-2">Partner</th>
                  <th className="text-left px-3 py-2">Vrsta</th>
                  <th className="text-left px-3 py-2">Datum</th>
                  <th className="text-right px-3 py-2">Iznos</th>
                  <th className="text-left px-3 py-2">Opis</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {/* Nove — još nisu u bazi */}
                {stavke.map((s) => {
                  const v = vrstaPoKodu(s.vrsta_uplate);
                  const boja = v.tip === "uplata" ? ACCENT : "#ef4444";
                  return (
                    <tr
                      key={`N-${s.kljuc}`}
                      className="border-t border-gray-50 dark:border-[#2d2648] text-sm bg-amber-50/70 dark:bg-amber-900/15"
                    >
                      <td className="px-3 py-2 text-gray-700 dark:text-[#c5bfd8]">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-200 text-amber-800 dark:bg-amber-800/60 dark:text-amber-200">
                            NOVO
                          </span>
                          <span className="truncate">{s.naziv_partnera}</span>
                        </div>
                        {s.veza_prikaz && (
                          <div className="text-[11px] text-gray-400 dark:text-[#5f5878]">
                            {s.veza_prikaz}
                          </div>
                        )}
                      </td>
                      <td
                        className="px-3 py-2 whitespace-nowrap text-xs font-medium"
                        style={{ color: boja }}
                      >
                        {v.naziv}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-gray-500 dark:text-[#a99fc2]">
                        {prikazDatuma(s.datum_uplate)}
                      </td>
                      <td
                        className="px-3 py-2 text-right font-bold whitespace-nowrap"
                        style={{ color: boja }}
                      >
                        {v.tip === "isplata" ? "− " : ""}
                        {formatKM(s.uplaceno)}
                      </td>
                      <td className="px-3 py-2 text-gray-600 dark:text-[#c5bfd8]">
                        {s.opis || "–"}
                        {s.napomena && (
                          <div className="text-[11px] text-gray-400 dark:text-[#5f5878]">
                            {s.napomena}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => ukloniStavku(s.kljuc)}
                          disabled={slanje}
                          title="Ukloni stavku"
                          className="text-gray-400 hover:text-red-500 disabled:opacity-40"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {/* Sačuvane — iz erp.izvodi_uplate_pregled */}
                {sacuvaneStavke.map((u) => {
                  const v = stavkaInfo(u);
                  const boja = v.transfer
                    ? "#2563eb"
                    : v.tip === "isplata"
                      ? "#ef4444"
                      : ACCENT;
                  return (
                    <tr
                      key={
                        v.transfer
                          ? `T-${u.sifra_transfera}-${u.smjer}`
                          : `U-${u.sifra_uplate}`
                      }
                      className="border-t border-[#e6def2] dark:border-[#3a3158] text-sm bg-[#f3eefa] hover:bg-[#e9e1f6] dark:bg-[#2c2444] dark:hover:bg-[#342a52]"
                    >
                      <td className="px-3 py-2 text-gray-700 dark:text-[#c5bfd8]">
                        {Number(u.sifra_partnera) === -1
                          ? NEPOZNAT_PARTNER.naziv
                          : (u.naziv_partnera ?? `Partner #${u.sifra_partnera}`)}
                      </td>
                      <td
                        className="px-3 py-2 whitespace-nowrap text-xs font-medium"
                        style={{ color: boja }}
                      >
                        {v.naziv}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-gray-500 dark:text-[#a99fc2]">
                        {formatDatum(u.datum_uplate ?? izvod.datum_izvoda)}
                      </td>
                      <td
                        className="px-3 py-2 text-right font-semibold whitespace-nowrap"
                        style={{ color: boja }}
                      >
                        {v.tip === "isplata" ? "− " : ""}
                        {formatKM(u.uplaceno)}
                      </td>
                      <td className="px-3 py-2 text-gray-600 dark:text-[#c5bfd8]">
                        {u.opis || "–"}
                      </td>
                      <td className="px-3 py-2" />
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
