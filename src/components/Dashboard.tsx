import ReactDOM from "react-dom";
import { KlisePregled } from "./KlisePregled";
import { KliseNaplataOdKupca } from "./KliseNaplataOdKupca";
import { KliseUnosNovog } from "./KliseUnosNovog";
import { KliseUnosZaDobavljaca } from "./KliseUnosZaDobavljaca";
import { RadniNalog } from "./RadniNalog";
import { PregledM1M2 } from "./ProizvodnjaPregledi";
import { OrdersList } from "./OrdersList.tsx";
import { NarudzbeUnosTeren } from "./NarudzbeUnosTeren";
import { NarudzbeUnosLokalno } from "./NarudzbeUnosLokalno";
import { NarudzbeZavrseneLokalno } from "./NarudzbeZavrseneLokalno";
import { GotovinskiRacuni } from "./racuniGotovinski.tsx";
import { ZiralniRacuni } from "./racuniZiralni.tsx";
import { RacuniPregled } from "./racuniPregled.tsx";
import { KnjiznaVirmanski } from "./racuniKnjiznaVirmanski.tsx";
import { KnjiznaGotovinski } from "./racuniKnjiznaGotovinski.tsx";
import { IzvjestajTeren } from "./IzvjestajTeren.tsx";
import { PartneriUnos } from "./PartneriUnos";
import { PartneriPregled } from "./PartneriPregled";
import { PartneriRazniPregled } from "./PartneriRazniPregled";
import { DrzaveGradoviUnos } from "./DrzaveGradoviUnos";
import { RadniciUnos } from "./RadniciUnos";
import { RadniciPregled } from "./RadniciPregled";
import { RadniciPrisutnostUnos } from "./RadniciPrisutnostUnos";
import { RadniciPrisutnostPregled } from "./RadniciPrisutnostPregled";
import { ArtikliPregled } from "./ArtikliPregled";
import { ArtikliUnos } from "./ArtikliUnos";
import { NivelacijaUnos } from "./NivelacijaUnos";
import { LagerListe } from "./LagerListe";
import { PrenosiMagacin23 } from "./PrenosiMagacin23";
import { NivelacijePregled } from "./NivelacijePregled";
import { UgovoreneCijenePregled } from "./UgovoreneCijenePregled";
import { KarticaPartnera } from "./KarticaPartnera";
import { SintetikaPartnera } from "./SintetikaPartnera";
import { PartneriDugovanja } from "./PartneriDugovanja";
import { KarticaProizvoda } from "./KarticaProizvoda";
import { TrgovackaKnjigaVeleprodaja } from "./TrgovackaKnjigaVeleprodaja";
import { MjesecniPrihodi } from "./MjesecniPrihodi";
import { Kif } from "./Kif";
import { IzborGodine } from "./IzborGodine";
import { TEKUCA_GODINA } from "../utils/godina";
import { PoslovanjeDnevno } from "./PoslovanjeDnevno";
import { PoslovanjeMjesecno } from "./PoslovanjeMjesecno";
import { Kuf } from "./Kuf";
import { IosPartnera } from "./IosPartnera";
import { IosPregled } from "./IosPregled";
import { RucPoRacunima } from "./RucPoRacunima";
import { RucPoProizvodima } from "./RucPoProizvodima";
import { KretanjeProizvoda } from "./KretanjeProizvoda";
import { KalkulacijePregled } from "./KalkulacijePregled";
import { KalkulacijaUnos } from "./KalkulacijaUnos";
import { TroskoviUnos } from "./TroskoviUnos";
import { FinancijskoOdobrenjeUnos } from "./FinancijskoOdobrenjeUnos";
import { TroskoviPregled } from "./TroskoviPregled";
import { KalkulacijaStorno } from "./KalkulacijaStorno";
import { IzvodiPregled } from "./IzvodiPregled";
import { IzvodiStatus } from "./IzvodiStatus";
import { IzvodiUnos } from "./IzvodiUnos";
import { PlacenostRacuna } from "./PlacenostRacuna";
import { BlagajnaPregled } from "./BlagajnaPregled";
import { BlagajnaStatus } from "./BlagajnaStatus";
import { BlagajnaUnos } from "./BlagajnaUnos";
import { BackupStatus } from "./BackupStatus";
import { useBlagajna } from "../context/BlagajnaContext";
import { useEffect, useRef, useState } from "react";
import { BazaContext } from "../context/BazaContext";
import { useTheme } from "../context/ThemeContext";
import { usePrint } from "../context/PrintContext";
import {
  getPrintServiceStatus,
  getPrintServiceVersion,
} from "../utils/printService";
import {
  proveriDostupnostEsira,
  jePotrebanPin,
  unesiPinEsira,
  jeEsirZakljucanZbogPina,
  type EsirUredjaj,
  type EsirStatus,
} from "./fiskalniRacuni";
import {
  Banknote,
  BarChart2,
  BookMarked,
  BookOpen,
  Calculator,
  Calendar,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Database,
  DatabaseBackup,
  Eye,
  Factory,
  FilePlus,
  FileText,
  FolderArchive,
  Landmark,
  Layers,
  ArrowLeftRight,
  ClipboardList,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Package,
  PackagePlus,
  PenLine,
  Receipt,
  RotateCcw,
  Settings,
  ShoppingCart,
  Sun,
  Tags,
  TrendingUp,
  Truck,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  ExternalLink,
} from "lucide-react";

const PRIMARY = "#785E9E";
const PRIMARY_DARK = "#604880";
const ACCENT = "#8FC74A";

type ServisStatus = "checking" | "online" | "offline";

const statusBoja = (status: ServisStatus) =>
  status === "online" ? "#22c55e" : status === "offline" ? "#ef4444" : "#f59e0b";

const statusTekst = (status: ServisStatus) =>
  status === "online" ? "online" : status === "offline" ? "offline" : "provjera";

function StatusIndikator({
  label,
  status,
  dodatak,
  tekst,
  boja,
  onClick,
}: {
  label: string;
  status: ServisStatus;
  dodatak?: string;
  tekst?: string;
  boja?: string;
  onClick?: () => void;
}) {
  const bojaKonacna = boja ?? statusBoja(status);
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      className={`flex items-center gap-1.5 ${onClick ? "cursor-pointer hover:opacity-80" : ""}`}
      onClick={onClick}
    >
      <span
        className={`inline-block w-2 h-2 rounded-full ${status === "online" && !boja ? "animate-blink" : ""}`}
        style={{ background: bojaKonacna }}
      />
      <p className="text-[10px] uppercase tracking-wide text-white/70 font-medium">
        {label}: {tekst ?? statusTekst(status)}
        {dodatak ? ` (v${dodatak})` : ""}
      </p>
    </Tag>
  );
}

// Naziv za tab: "Grupa – Stavka" (npr. "Partneri – Pregled"). Grupa je
// zaglavlje padajućeg menija (prvi div u .shadow-2xl kontejneru).
function nazivStavkeMenija(btn: HTMLElement | null): string {
  const stavka = (btn?.textContent ?? "").trim();
  const grupa = (
    btn?.closest(".shadow-2xl")?.firstElementChild?.textContent ?? ""
  ).trim();
  if (!stavka) return "";
  if (!grupa || stavka.toLowerCase().startsWith(grupa.toLowerCase()))
    return stavka;
  return `${grupa} – ${stavka}`;
}

// Ikonica u stavci menija: otvara isti ekran u novom tabu (?section=...).
function OpenInNewTabIcon({ section }: { section: string | null }) {
  if (!section) return null;
  return (
    <span
      role="button"
      title="Otvori u novom tabu"
      data-tab-section={section}
      onClick={(e) => {
        e.stopPropagation();
        const naziv = nazivStavkeMenija(e.currentTarget.closest("button"));
        window.open(
          `${window.location.pathname}?section=${encodeURIComponent(section)}` +
            (naziv ? `&naziv=${encodeURIComponent(naziv)}` : ""),
          "_blank",
        );
      }}
      className="ml-auto flex items-center justify-center w-6 h-6 rounded-md flex-shrink-0 opacity-40 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-opacity"
    >
      <ExternalLink size={13} />
    </span>
  );
}

interface DashboardProps {
  username: string;
  vrstaRadnika: number;
  onLogout: () => void;
}

type MenuSection =
  | "file-opcije"
  | "file-backup"
  | "file-arhiva-2025"
  | "file-arhiva-2024"
  | "file-arhiva-2023"
  | "file-arhiva-2022"
  | "file-arhiva-2021"
  | "radnici-unos"
  | "radnici-pregled"
  | "radnici-prisutnost-unos"
  | "radnici-prisutnost-pregled"
  | "partneri-unos"
  | "partneri-pregled"
  | "partneri-razni"
  | "partneri-kartica"
  | "partneri-sintetika"
  | "partneri-dugovanja"
  | "partneri-drzave-gradovi"
  | "artikli-unos"
  | "artikli-pregled"
  | "artikli-kartica"
  | "artikli-lager-liste"
  | "artikli-prenosi-m2-m3"
  | "artikli-nivelacija-unos"
  | "artikli-nivelacija-pregled"
  | "ulazi-kalkulacija-unos"
  | "ulazi-kalkulacija-storno"
  | "ulazi-kalkulacija-storno-stavke"
  | "ulazi-troskovi-unos"
  | "ulazi-financijsko-odobrenje"
  | "pregledi-racuna"
  | "pregled-kalkulacija"
  | "pregled-troskova"
  | "ugovorene-cijene"
  | "trgovacke-knjige-veleprodaja"
  | "trgovacke-knjige-maloprodaja"
  | "narudzbe-pregled"
  | "narudzbe-teren"
  | "narudzbe-lokalno"
  | "narudzbe-zavrsene-lokalno"
  | "finansije-izvodi-pregled"
  | "finansije-izvodi-status"
  | "finansije-izvodi-unos"
  | "finansije-blagajna-pregled"
  | "finansije-blagajna-status"
  | "finansije-blagajna-unos"
  | "finansije-placenost"
  | "klise-unos"
  | "klise-naplata"
  | "klise-dobavljac"
  | "klise-pregled"
  | "proizvodnja-radni-nalog"
  | "proizvodnja-pregled-m1-m2"
  | "racuni-gotovinski"
  | "racuni-virmanski"
  | "racuni-izvjestaj-teren"
  | "racuni-knjizna-gotovinski"
  | "racuni-knjizna-virmanski"
  | "analitika-mjesecni-prihodi"
  | "analitika-kif"
  | "analitika-kuf"
  | "analitika-poslovanje-dnevno"
  | "analitika-poslovanje-mjesecno"
  | "analitika-ios"
  | "analitika-ios-pregled"
  | "analitika-ruc-po-racunima"
  | "analitika-ruc-po-proizvodima"
  | "analitika-kretanje-proizvoda"
  | null;

const SECTION_LABELS: Partial<Record<Exclude<MenuSection, null>, string>> = {
  "file-opcije": "Opcije",
  "file-backup": "Backup baze",
  "radnici-unos": "Radnici – unos",
  "radnici-pregled": "Radnici – pregled",
  "radnici-prisutnost-unos": "Radnici – unos prisutnosti",
  "radnici-prisutnost-pregled": "Radnici – pregled prisutnosti",
  "partneri-unos": "Partneri – unos",
  "partneri-pregled": "Partneri – pregled",
  "partneri-razni": "Partneri – razni",
  "artikli-unos": "Unos artikla",
  "artikli-pregled": "Artikli – pregled",
  "artikli-nivelacija-unos": "Unos nivelacije",
  "artikli-nivelacija-pregled": "Pregled nivelacija",
  "ulazi-kalkulacija-unos": "Unos kalkulacija",
  "ulazi-kalkulacija-storno": "Storniranje kalkulacija",
  "ulazi-kalkulacija-storno-stavke": "Storno stavki kalkulacije",
  "ulazi-troskovi-unos": "Unos troškova",
  "ulazi-financijsko-odobrenje": "Financijsko odobrenje",
  "pregledi-racuna": "Pregledi računa",
  "pregled-kalkulacija": "Pregled kalkulacija",
  "pregled-troskova": "Pregled troškova",
  "ugovorene-cijene": "Ugovorene cijene",
  "partneri-kartica": "Kartica partnera",
  "partneri-sintetika": "Sintetika partnera",
  "partneri-dugovanja": "Dugovanja sva",
  "partneri-drzave-gradovi": "Unos država - gradova",
  "artikli-kartica": "Kartica artikla",
  "artikli-lager-liste": "Lager liste",
  "artikli-prenosi-m2-m3": "Prenosi M2 → M3",
  "trgovacke-knjige-veleprodaja": "Trgovačka knjiga – veleprodaja",
  "trgovacke-knjige-maloprodaja": "Trgovačka knjiga – maloprodaja",
  "narudzbe-pregled": "Pregled narudžbi",
  "narudzbe-teren": "Unos narudžbe teren",
  "narudzbe-lokalno": "Unos narudžbe lokalno",
  "narudzbe-zavrsene-lokalno": "Završene lokalne narudžbe",
  "finansije-izvodi-pregled": "Pregled izvoda",
  "finansije-izvodi-status": "Status izvoda",
  "finansije-izvodi-unos": "Unos uplata / isplata",
  "finansije-blagajna-pregled": "Pregled blagajne",
  "finansije-blagajna-status": "Status blagajne",
  "finansije-blagajna-unos": "Unos uplata/isplata",
  "finansije-placenost": "Plaćenost računa",
  "klise-unos": "Unos kliše",
  "klise-naplata": "Unos naplate klišea",
  "klise-dobavljac": "Unos podataka od dobavljača",
  "klise-pregled": "Kliše – pregled",
  "proizvodnja-radni-nalog": "Radni nalog",
  "proizvodnja-pregled-m1-m2": "Pregled – prenos M1 → M2",
  "racuni-gotovinski": "Gotovinski račun",
  "racuni-virmanski": "Virmanski račun",
  "racuni-izvjestaj-teren": "Izvještaj teren",
  "racuni-knjizna-gotovinski": "Knjižna gotovinski",
  "racuni-knjizna-virmanski": "Knjižna virmanski",
  "analitika-mjesecni-prihodi": "Mjesečni prihodi",
  "analitika-kif": "Knjiga izlaznih faktura",
  "analitika-kuf": "Knjiga ulaznih faktura",
  "analitika-poslovanje-dnevno": "Poslovanje – dnevno",
  "analitika-poslovanje-mjesecno": "Poslovanje – mjesečno",
  "analitika-ios": "Izvod otvorenih stavki (IOS)",
  "analitika-ios-pregled": "IOS – pregled",
  "analitika-ruc-po-racunima": "RUC – po računima",
  "analitika-ruc-po-proizvodima": "RUC – po proizvodima",
  "analitika-kretanje-proizvoda": "Kretanje proizvoda",
};

// Izvještaji na kojima se bira godina.
const SEKCIJE_SA_GODINOM: NonNullable<MenuSection>[] = [
  "trgovacke-knjige-veleprodaja",
  "analitika-mjesecni-prihodi",
  "analitika-kif",
  "analitika-kuf",
];

export function Dashboard({
  username,
  vrstaRadnika,
  onLogout,
}: DashboardProps) {
  const { theme, toggleTheme } = useTheme();
  const { otvorena: blagajnaOtvorena } = useBlagajna();
  const {
    printers,
    loadingPrinters,
    loadPrinters,
    selectedPrinter,
    setSelectedPrinter,
    savePrinter,
  } = usePrint();
  const [printServiceStatus, setPrintServiceStatus] =
    useState<ServisStatus>("checking");
  const [printServiceVersion, setPrintServiceVersion] = useState("");
  const [esirGotovinskiStatus, setEsirGotovinskiStatus] =
    useState<ServisStatus>("checking");
  const [esirZiralniStatus, setEsirZiralniStatus] =
    useState<ServisStatus>("checking");
  // Pretpostavlja se "ok" dok se ekran gotovinski/žiralni računi stvarno ne
  // otvori i /api/status ne kaže drugačije (vidi javiStatusPina) — bez ovoga
  // bi indikator trajno prikazivao upozorenje i prije nego što je uopšte
  // provjereno da li je PIN zaista potreban.
  const [esirGotovinskiPin, setEsirGotovinskiPin] = useState<{
    ok: boolean;
    poruka?: string;
  }>({ ok: true });
  const [esirZiralniPin, setEsirZiralniPin] = useState<{
    ok: boolean;
    poruka?: string;
  }>({ ok: true });
  const [rucniPinUnos, setRucniPinUnos] = useState<{
    uredjaj: EsirUredjaj;
    // "potvrda" — pita korisnika za dozvolu da program automatski pošalje PIN
    // iz .env.production; "rucno" — korisnik sam kuca PIN (poslije odbijenog
    // automatskog pokušaja, ili direktno klikom na status indikator).
    faza: "potvrda" | "rucno";
    vrijednost: string;
    greska?: string;
    ucitavanje: boolean;
  } | null>(null);
  const [showPrinterSavedModal, setShowPrinterSavedModal] = useState(false);
  // Nema URL rutiranja u aplikaciji — ovo je jedini izuzetak: dugme "otvori u
  // novom tabu" (npr. kod pregleda artikala/partnera) šalje ?section=...&sifra=...
  // da novi tab odmah otvori taj ekran sa unaprijed odabranim proizvodom/partnerom.
  // Query string se čita samo jednom pri pokretanju i odmah briše iz adresne trake.
  const [initSifraKartica] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get("sifra"),
  );
  // Dodatni parametri za Kretanje proizvoda (otvara se iz RUC po proizvodima).
  const [initKretanje] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    return {
      proizvod: p.get("proizvod"),
      od: p.get("od"),
      do: p.get("do"),
      magacin: p.get("magacin"),
    };
  });
  const [activeSection, setActiveSection] = useState<MenuSection>(() => {
    const section = new URLSearchParams(window.location.search).get(
      "section",
    );
    return section ? (section as MenuSection) : null;
  });

  // Naziv taba = naziv otvorenog ekrana. Naziv se uzima iz teksta stavke menija
  // na koju je kliknuto (stavke su označene sa data-tab-section u
  // OpenInNewTabIcon); tab otvoren preko ikonice dobija naziv kroz ?naziv=...
  const [defaultTitle] = useState(() => document.title);
  const naziviSekcija = useRef<Record<string, string>>({});
  const [, setNazivVerzija] = useState(0);
  useState(() => {
    const p = new URLSearchParams(window.location.search);
    const s = p.get("section");
    const n = p.get("naziv");
    if (s && n) naziviSekcija.current[s] = n;
  });
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest("button");
      const marker = btn?.querySelector<HTMLElement>("[data-tab-section]");
      const s = marker?.dataset.tabSection;
      const n = btn ? nazivStavkeMenija(btn) : "";
      if (s && n && naziviSekcija.current[s] !== n) {
        naziviSekcija.current[s] = n;
        setNazivVerzija((v) => v + 1);
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    document.title =
      (activeSection && naziviSekcija.current[activeSection]) || defaultTitle;
  });

  useEffect(() => {
    if (window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);
  const [openMenu, setOpenMenu] = useState<
    | "file"
    | "radnici"
    | "partneri"
    | "artikli"
    | "ulazi"
    | "pregledi"
    | "narudzbe"
    | "finansije"
    | "proizvodnja"
    | "racuni"
    | "analitika"
    | null
  >(null);
  const [archiveExpanded, setArchiveExpanded] = useState(false);
  const [kliseExpanded, setKliseExpanded] = useState(false);
  const [proizvodnjaPreglediExpanded, setProizvodnjaPreglediExpanded] =
    useState(false);
  const [trgovackeKnjigeExpanded, setTrgovackeKnjigeExpanded] =
    useState(false);
  const [izvodiExpanded, setIzvodiExpanded] = useState(false);
  const [nivelacijaExpanded, setNivelacijaExpanded] = useState(false);
  const [blagajnaExpanded, setBlagajnaExpanded] = useState(false);
  const [poslovanjeExpanded, setPoslovanjeExpanded] = useState(false);
  const [rucExpanded, setRucExpanded] = useState(false);
  const [dropPos, setDropPos] = useState({ top: 0, left: 0 });
  const [hoveredBtn, setHoveredBtn] = useState<
    | "file"
    | "radnici"
    | "partneri"
    | "artikli"
    | "ulazi"
    | "pregledi"
    | "narudzbe"
    | "finansije"
    | "proizvodnja"
    | "racuni"
    | "analitika"
    | null
  >(null);

  const pinUnesenRef = useRef<Record<EsirUredjaj, boolean>>({
    gotovinski: false,
    ziralni: false,
  });
  // Sprječava da se modal za ručni unos PIN-a automatski ponovo otvara na
  // svakih 15s (interval provjere) dok korisnik ne uđe u modal — otvara se
  // samo jednom, čim prvi automatski pokušaj ne uspije.
  const pinModalAutoPrikazanRef = useRef<Record<EsirUredjaj, boolean>>({
    gotovinski: false,
    ziralni: false,
  });

  const fileBtnRef = useRef<HTMLButtonElement>(null);
  const radniciBtnRef = useRef<HTMLButtonElement>(null);
  const partneriBtnRef = useRef<HTMLButtonElement>(null);
  const artikliBtnRef = useRef<HTMLButtonElement>(null);
  const ulaziBtnRef = useRef<HTMLButtonElement>(null);
  const preglediBtnRef = useRef<HTMLButtonElement>(null);
  const narudzbeBtnRef = useRef<HTMLButtonElement>(null);
  const finansijeBtnRef = useRef<HTMLButtonElement>(null);
  const proizvodnjaBtnRef = useRef<HTMLButtonElement>(null);
  const racuniBtnRef = useRef<HTMLButtonElement>(null);
  const analitikaBtnRef = useRef<HTMLButtonElement>(null);
  const fileDropRef = useRef<HTMLDivElement>(null);
  const radniciDropRef = useRef<HTMLDivElement>(null);
  const partneriDropRef = useRef<HTMLDivElement>(null);
  const artikliDropRef = useRef<HTMLDivElement>(null);
  const ulaziDropRef = useRef<HTMLDivElement>(null);
  const preglediDropRef = useRef<HTMLDivElement>(null);
  const narudzbeDropRef = useRef<HTMLDivElement>(null);
  const finansijeDropRef = useRef<HTMLDivElement>(null);
  const proizvodnjaDrop = useRef<HTMLDivElement>(null);
  const racuniDropRef = useRef<HTMLDivElement>(null);
  const analitikaDropRef = useRef<HTMLDivElement>(null);

  const isAdministrator = vrstaRadnika === 1;
  const isStandardUser = vrstaRadnika === 3;
  const roleLabel = isAdministrator ? "Administrator" : "Korisnik";

  // Godina za izvještaje koji imaju arhivu (KIF, KUF, prihodi, trgovačka VP).
  const [godinaIzvjestaja, setGodinaIzvjestaja] = useState(TEKUCA_GODINA);
  const isArhiva = activeSection?.startsWith("file-arhiva-") ?? false;
  const aktivnaGodina = isArhiva
    ? activeSection!.replace("file-arhiva-", "")
    : null;
  const aktivniProzor = activeSection
    ? (SECTION_LABELS[activeSection] ?? null)
    : null;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      const inFile =
        fileBtnRef.current?.contains(t) || fileDropRef.current?.contains(t);
      const inRadnici =
        radniciBtnRef.current?.contains(t) ||
        radniciDropRef.current?.contains(t);
      const inPartneri =
        partneriBtnRef.current?.contains(t) ||
        partneriDropRef.current?.contains(t);
      const inArtikli =
        artikliBtnRef.current?.contains(t) ||
        artikliDropRef.current?.contains(t);
      const inUlazi =
        ulaziBtnRef.current?.contains(t) || ulaziDropRef.current?.contains(t);
      const inPregledi =
        preglediBtnRef.current?.contains(t) ||
        preglediDropRef.current?.contains(t);
      const inNarudzbe =
        narudzbeBtnRef.current?.contains(t) ||
        narudzbeDropRef.current?.contains(t);
      const inFinansije =
        finansijeBtnRef.current?.contains(t) ||
        finansijeDropRef.current?.contains(t);
      const inProizvodnja =
        proizvodnjaBtnRef.current?.contains(t) ||
        proizvodnjaDrop.current?.contains(t);
      const inRacuni =
        racuniBtnRef.current?.contains(t) || racuniDropRef.current?.contains(t);
      const inAnalitika =
        analitikaBtnRef.current?.contains(t) ||
        analitikaDropRef.current?.contains(t);
      if (
        !inFile &&
        !inRadnici &&
        !inPartneri &&
        !inArtikli &&
        !inUlazi &&
        !inPregledi &&
        !inNarudzbe &&
        !inFinansije &&
        !inProizvodnja &&
        !inRacuni &&
        !inAnalitika
      )
        setOpenMenu(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    let mounted = true;

    const checkPrintService = async () => {
      try {
        const status = await getPrintServiceStatus();
        if (mounted) {
          setPrintServiceStatus(
            status.serviceActive && status.pdfRendererActive
              ? "online"
              : "offline",
          );
        }
      } catch {
        if (mounted) setPrintServiceStatus("offline");
      }

      try {
        const version = await getPrintServiceVersion();
        if (mounted) setPrintServiceVersion(version);
      } catch {
        if (mounted) setPrintServiceVersion("");
      }
    };

    void checkPrintService();
    const intervalId = setInterval(checkPrintService, 15000);
    return () => {
      mounted = false;
      clearInterval(intervalId);
    };
  }, []);

  // Ovaj efekat SAMO provjerava da li su uređaji na mreži (/api/attention) —
  // ne dira PIN. Ako bi ovdje pozivao /api/status na svakih 15s, kasa bi se
  // ispitivala za PIN cijelo vrijeme dok je program uključen (npr. cio
  // vikend), iako niko ne izdaje račune i PIN u stvarnosti nije potreban.
  // Stvarna potreba za PIN-om (gsc kod 1500) se provjerava tek kad se
  // operater stvarno uđe na ekran gotovinski/žiralni računi — vidi
  // javiStatusPina i provjeriKasu u racuniGotovinski.tsx / racuniZiralni.tsx.
  useEffect(() => {
    let mounted = true;

    const checkEsirUredjaji = async () => {
      const [gotovinski, ziralni] = await Promise.all([
        proveriDostupnostEsira("gotovinski"),
        proveriDostupnostEsira("ziralni"),
      ]);
      if (!mounted) return;
      setEsirGotovinskiStatus(gotovinski ? "online" : "offline");
      setEsirZiralniStatus(ziralni ? "online" : "offline");
    };

    void checkEsirUredjaji();
    const intervalId = setInterval(checkEsirUredjaji, 15000);
    return () => {
      mounted = false;
      clearInterval(intervalId);
    };
  }, []);

  // Poziva se iz racuniGotovinski.tsx / racuniZiralni.tsx čim operater uđe na
  // taj ekran i uređaj vrati /api/status — jedino tu se stvarno provjerava
  // da li je PIN potreban (gsc kod 1500) i po potrebi traži odobrenje.
  const javiStatusPina = (uredjaj: EsirUredjaj, status: EsirStatus) => {
    const setPinStanje =
      uredjaj === "gotovinski" ? setEsirGotovinskiPin : setEsirZiralniPin;

    if (!jePotrebanPin(status)) {
      pinUnesenRef.current[uredjaj] = true;
      pinModalAutoPrikazanRef.current[uredjaj] = false;
      setPinStanje({ ok: true });
      return;
    }

    pinUnesenRef.current[uredjaj] = false;
    setPinStanje({
      ok: false,
      poruka: jeEsirZakljucanZbogPina(uredjaj)
        ? "Zaključan — potreban ručni unos"
        : "PIN nije unesen",
    });
    if (!pinModalAutoPrikazanRef.current[uredjaj]) {
      pinModalAutoPrikazanRef.current[uredjaj] = true;
      setRucniPinUnos({ uredjaj, faza: "potvrda", vrijednost: "", ucitavanje: false });
    }
  };

  // Korisnik je dozvolio da program pošalje PIN iz .env.production (faza "potvrda").
  const posaljiAutoPin = async () => {
    if (!rucniPinUnos || rucniPinUnos.faza !== "potvrda") return;
    const { uredjaj } = rucniPinUnos;
    const pin =
      uredjaj === "gotovinski"
        ? import.meta.env.VITE_ESIR_PIN_GOTOVINSKI
        : import.meta.env.VITE_ESIR_PIN_ZIRALNI;
    if (!pin) {
      setRucniPinUnos((s) =>
        s ? { ...s, faza: "rucno", greska: "PIN nije podešen u konfiguraciji." } : s,
      );
      return;
    }
    setRucniPinUnos((s) => (s ? { ...s, ucitavanje: true, greska: undefined } : s));
    try {
      const rezultat = await unesiPinEsira(uredjaj, pin);
      if (rezultat.uspjesno) {
        pinUnesenRef.current[uredjaj] = true;
        pinModalAutoPrikazanRef.current[uredjaj] = false;
        const setPinStanje =
          uredjaj === "gotovinski" ? setEsirGotovinskiPin : setEsirZiralniPin;
        setPinStanje({ ok: true });
        setRucniPinUnos(null);
      } else {
        setRucniPinUnos((s) =>
          s
            ? {
                ...s,
                faza: "rucno",
                ucitavanje: false,
                greska: `Automatski unos nije uspio: ${rezultat.poruka}. Dalje automatsko slanje je onemogućeno — unesite PIN ručno.`,
              }
            : s,
        );
      }
    } catch {
      setRucniPinUnos((s) =>
        s
          ? {
              ...s,
              faza: "rucno",
              ucitavanje: false,
              greska: "Greška pri automatskom unosu PIN-a — unesite PIN ručno.",
            }
          : s,
      );
    }
  };

  const posaljiRucniPin = async () => {
    if (!rucniPinUnos || !rucniPinUnos.vrijednost.trim()) return;
    const { uredjaj, vrijednost } = rucniPinUnos;
    setRucniPinUnos((s) => (s ? { ...s, ucitavanje: true, greska: undefined } : s));
    try {
      const rezultat = await unesiPinEsira(uredjaj, vrijednost.trim(), {
        rucniUnos: true,
      });
      if (rezultat.uspjesno) {
        pinUnesenRef.current[uredjaj] = true;
        pinModalAutoPrikazanRef.current[uredjaj] = false;
        const setPinStanje =
          uredjaj === "gotovinski" ? setEsirGotovinskiPin : setEsirZiralniPin;
        setPinStanje({ ok: true });
        setRucniPinUnos(null);
      } else {
        setRucniPinUnos((s) =>
          s ? { ...s, ucitavanje: false, greska: rezultat.poruka } : s,
        );
      }
    } catch {
      setRucniPinUnos((s) =>
        s ? { ...s, ucitavanje: false, greska: "Greška pri unosu PIN-a" } : s,
      );
    }
  };

  useEffect(() => {
    if (!showPrinterSavedModal) return;
    const timeoutId = setTimeout(() => setShowPrinterSavedModal(false), 2500);
    return () => clearTimeout(timeoutId);
  }, [showPrinterSavedModal]);

  const toggleMenu = (
    menu:
      | "file"
      | "radnici"
      | "partneri"
      | "artikli"
      | "ulazi"
      | "pregledi"
      | "narudzbe"
      | "finansije"
      | "proizvodnja"
      | "racuni"
      | "analitika",
  ) => {
    const ref =
      menu === "file"
        ? fileBtnRef
        : menu === "radnici"
          ? radniciBtnRef
        : menu === "partneri"
          ? partneriBtnRef
          : menu === "artikli"
            ? artikliBtnRef
            : menu === "ulazi"
            ? ulaziBtnRef
            : menu === "pregledi"
            ? preglediBtnRef
            : menu === "narudzbe"
              ? narudzbeBtnRef
              : menu === "finansije"
                ? finansijeBtnRef
                : menu === "racuni"
                  ? racuniBtnRef
                  : menu === "analitika"
                    ? analitikaBtnRef
                    : proizvodnjaBtnRef;
    if (ref.current) {
      const r = ref.current.getBoundingClientRect();
      setDropPos({ top: r.bottom + 6, left: r.left });
    }
    setOpenMenu((prev) => (prev === menu ? null : menu));
    if (menu !== "file") setArchiveExpanded(false);
    if (menu !== "proizvodnja") setKliseExpanded(false);
    if (menu !== "artikli") setNivelacijaExpanded(false);
    if (menu !== "finansije") {
      setIzvodiExpanded(false);
      setBlagajnaExpanded(false);
      setTrgovackeKnjigeExpanded(false);
    }
    if (menu !== "analitika") {
      setPoslovanjeExpanded(false);
      setRucExpanded(false);
    }
  };

  const handleSectionChange = (section: MenuSection) => {
    setActiveSection(section);
    setOpenMenu(null);
    setArchiveExpanded(false);
    setKliseExpanded(false);
    setNivelacijaExpanded(false);
    setIzvodiExpanded(false);
    setBlagajnaExpanded(false);
    setTrgovackeKnjigeExpanded(false);
    setPoslovanjeExpanded(false);
    setRucExpanded(false);
  };

  const navBtnStyle = (
    menu:
      | "file"
      | "radnici"
      | "partneri"
      | "artikli"
      | "ulazi"
      | "pregledi"
      | "narudzbe"
      | "finansije"
      | "proizvodnja"
      | "racuni"
      | "analitika",
    isActive: boolean,
  ): React.CSSProperties => ({
    background: isActive || hoveredBtn === menu ? ACCENT : PRIMARY,
    borderColor: ACCENT,
    color: "#fff",
  });

  const navBtnBase =
    "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all duration-150 whitespace-nowrap";

  const dropdownItemClass = (active: boolean) =>
    `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-all ${
      active
        ? "text-white"
        : "text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
    }`;

  const dropBg =
    "bg-white dark:bg-[#261f38] border-gray-100 dark:border-[#2d2648]";
  const dropStripeBg = "bg-[#f4f1f9] dark:bg-[#2a2340]";

  return (
    <div className="min-h-screen bg-[#f4f1f9] dark:bg-[#1c1828]">
      {/* Header */}
      <header style={{ background: PRIMARY }} className="text-white shadow-lg">
        <div className="mx-[15px] px-[5px] py-3 flex items-center justify-between relative">
          <div className="flex items-center gap-4">
            <button
              onClick={() => handleSectionChange(null)}
              className="flex flex-col leading-tight hover:opacity-80 transition-opacity"
              title="Početna strana"
            >
              <p className="text-[10px] text-white/50 uppercase tracking-widest font-medium">
                Rad u bazi podataka:{" "}
                <span className="text-white/80">
                  {import.meta.env.VITE_DB_HOST ?? "—"}
                </span>
              </p>
              <p
                className="text-sm font-bold uppercase tracking-wide"
                style={{ color: ACCENT }}
              >
                {isArhiva ? `Arhiva ${aktivnaGodina}` : "Za godinu 2026"}
              </p>
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-4 border-l border-white/20">
              <div className="flex flex-col leading-tight">
                <p className="text-xs text-white/50 font-medium uppercase tracking-wider">
                  {roleLabel}:
                </p>
                <p
                  className="text-sm font-semibold uppercase"
                  style={{ color: ACCENT }}
                >
                  {username}
                </p>
              </div>
            </div>
          </div>

          {aktivniProzor && (
            <div className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 items-center pointer-events-none px-2">
              <p className="text-[30px] font-extrabold uppercase tracking-wide text-white text-center whitespace-nowrap">
                {aktivniProzor}
              </p>
            </div>
          )}

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex flex-col gap-0.5">
              <StatusIndikator
                label="Print servis"
                status={printServiceStatus}
                dodatak={printServiceVersion || undefined}
              />
              <StatusIndikator
                label="ESIR gotovinski"
                status={esirGotovinskiStatus}
                tekst={
                  esirGotovinskiStatus === "online" && !esirGotovinskiPin.ok
                    ? `PIN — ${esirGotovinskiPin.poruka ?? "nije unesen"}`
                    : undefined
                }
                boja={
                  esirGotovinskiStatus === "online" && !esirGotovinskiPin.ok
                    ? jeEsirZakljucanZbogPina("gotovinski")
                      ? "#ef4444"
                      : "#f59e0b"
                    : undefined
                }
                onClick={
                  esirGotovinskiStatus === "online" && !esirGotovinskiPin.ok
                    ? () =>
                        setRucniPinUnos({
                          uredjaj: "gotovinski",
                          faza: "rucno",
                          vrijednost: "",
                          ucitavanje: false,
                        })
                    : undefined
                }
              />
              <StatusIndikator
                label="ESIR žiralni"
                status={esirZiralniStatus}
                tekst={
                  esirZiralniStatus === "online" && !esirZiralniPin.ok
                    ? `PIN — ${esirZiralniPin.poruka ?? "nije unesen"}`
                    : undefined
                }
                boja={
                  esirZiralniStatus === "online" && !esirZiralniPin.ok
                    ? jeEsirZakljucanZbogPina("ziralni")
                      ? "#ef4444"
                      : "#f59e0b"
                    : undefined
                }
                onClick={
                  esirZiralniStatus === "online" && !esirZiralniPin.ok
                    ? () =>
                        setRucniPinUnos({
                          uredjaj: "ziralni",
                          faza: "rucno",
                          vrijednost: "",
                          ucitavanje: false,
                        })
                    : undefined
                }
              />
            </div>
            <button
              onClick={onLogout}
              style={{ background: PRIMARY_DARK }}
              className="flex items-center gap-2 hover:brightness-110 px-3 py-2 rounded-xl text-sm font-semibold transition-all shadow"
            >
              <LogOut size={15} />
              Odjava
            </button>
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-all"
              title={theme === "dark" ? "Svjetla tema" : "Tamna tema"}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>

        {/* Accent stripe */}
        <div className="h-1" style={{ background: ACCENT }} />
      </header>

      {/* Navigation */}
      <nav className="bg-white dark:bg-[#1e1730] shadow-sm border-b border-gray-100 dark:border-[#2d2648]">
        <div className="mx-[5px] px-[5px] flex gap-2 py-3 items-center justify-center">
          {isStandardUser && (
            <>
              {/* FILE */}
              <div>
                <button
                  ref={fileBtnRef}
                  onClick={() => toggleMenu("file")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "file",
                    !!(
                      openMenu === "file" || activeSection?.startsWith("file-")
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("file")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <FileText size={13} style={{ color: "#111" }} />
                  </span>
                  File
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "file" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "file" &&
                  ReactDOM.createPortal(
                    <div
                      ref={fileDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-52 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <FileText size={12} />
                        File
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() => handleSectionChange("file-opcije")}
                          className={dropdownItemClass(
                            activeSection === "file-opcije",
                          )}
                          style={
                            activeSection === "file-opcije"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "file-opcije"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "file-opcije"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Settings
                              size={13}
                              style={{
                                color:
                                  activeSection === "file-opcije"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Opcije
                          <OpenInNewTabIcon section={"file-opcije"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("file-backup")}
                          className={dropdownItemClass(
                            activeSection === "file-backup",
                          )}
                          style={
                            activeSection === "file-backup"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "file-backup"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "file-backup"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <DatabaseBackup
                              size={13}
                              style={{
                                color:
                                  activeSection === "file-backup"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Backup baze
                          <OpenInNewTabIcon section={"file-backup"} />
                        </button>

                        {/* Arhiva toggle */}
                        <button
                          onClick={() => setArchiveExpanded((p) => !p)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#edf7e0] dark:bg-[#1a2c12]">
                              <FolderArchive
                                size={13}
                                style={{ color: ACCENT }}
                              />
                            </span>
                            Arhiva
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${archiveExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {archiveExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: ACCENT }}
                          >
                            <button
                              onClick={() => handleSectionChange(null)}
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                !activeSection?.startsWith("file-arhiva-")
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                !activeSection?.startsWith("file-arhiva-")
                                  ? { color: ACCENT }
                                  : {}
                              }
                            >
                              <Database
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color: !activeSection?.startsWith(
                                    "file-arhiva-",
                                  )
                                    ? ACCENT
                                    : "#9ca3af",
                                }}
                              />
                              Žiralni
                            </button>
                            <div className="my-1 border-t border-dashed border-gray-200 dark:border-[#3a3158]" />
                            {["2025", "2024", "2023", "2022", "2021"].map(
                              (year) => {
                                const val =
                                  `file-arhiva-${year}` as MenuSection;
                                const isActive = activeSection === val;
                                return (
                                  <button
                                    key={year}
                                    onClick={() => handleSectionChange(val)}
                                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                      isActive
                                        ? "font-bold"
                                        : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                                    }`}
                                    style={isActive ? { color: PRIMARY } : {}}
                                  >
                                    <Calendar
                                      size={12}
                                      className="text-gray-400 dark:text-[#5f5878] flex-shrink-0"
                                    />
                                    {year}
                                    <OpenInNewTabIcon section={val} />
                                  </button>
                                );
                              },
                            )}
                          </div>
                        )}
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>

              {/* RADNICI */}
              <div>
                <button
                  ref={radniciBtnRef}
                  onClick={() => toggleMenu("radnici")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "radnici",
                    !!(
                      openMenu === "radnici" ||
                      activeSection?.startsWith("radnici-")
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("radnici")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <UserCog size={13} style={{ color: "#111" }} />
                  </span>
                  Radnici
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "radnici" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "radnici" &&
                  ReactDOM.createPortal(
                    <div
                      ref={radniciDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-52 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <UserCog size={12} />
                        Radnici
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() => handleSectionChange("radnici-unos")}
                          className={dropdownItemClass(
                            activeSection === "radnici-unos",
                          )}
                          style={
                            activeSection === "radnici-unos"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "radnici-unos"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "radnici-unos"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <UserPlus
                              size={13}
                              style={{
                                color:
                                  activeSection === "radnici-unos"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos radnika
                          <OpenInNewTabIcon section={"radnici-unos"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("radnici-pregled")
                          }
                          className={dropdownItemClass(
                            activeSection === "radnici-pregled",
                          )}
                          style={
                            activeSection === "radnici-pregled"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "radnici-pregled"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "radnici-pregled"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Eye
                              size={13}
                              style={{
                                color:
                                  activeSection === "radnici-pregled"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Pregled radnika
                          <OpenInNewTabIcon section={"radnici-pregled"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("radnici-prisutnost-unos")
                          }
                          className={dropdownItemClass(
                            activeSection === "radnici-prisutnost-unos",
                          )}
                          style={
                            activeSection === "radnici-prisutnost-unos"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "radnici-prisutnost-unos"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "radnici-prisutnost-unos"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <UserPlus
                              size={13}
                              style={{
                                color:
                                  activeSection === "radnici-prisutnost-unos"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos prisutnosti
                          <OpenInNewTabIcon section={"radnici-prisutnost-unos"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("radnici-prisutnost-pregled")
                          }
                          className={dropdownItemClass(
                            activeSection === "radnici-prisutnost-pregled",
                          )}
                          style={
                            activeSection === "radnici-prisutnost-pregled"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "radnici-prisutnost-pregled"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "radnici-prisutnost-pregled"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Eye
                              size={13}
                              style={{
                                color:
                                  activeSection ===
                                  "radnici-prisutnost-pregled"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Pregled prisutnosti
                          <OpenInNewTabIcon section={"radnici-prisutnost-pregled"} />
                        </button>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>

              {/* PARTNERI */}
              <div>
                <button
                  ref={partneriBtnRef}
                  onClick={() => toggleMenu("partneri")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "partneri",
                    !!(
                      openMenu === "partneri" ||
                      activeSection?.startsWith("partneri-")
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("partneri")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <Users size={13} style={{ color: "#111" }} />
                  </span>
                  Partneri
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "partneri" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "partneri" &&
                  ReactDOM.createPortal(
                    <div
                      ref={partneriDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-52 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <Users size={12} />
                        Partneri
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() => handleSectionChange("partneri-unos")}
                          className={dropdownItemClass(
                            activeSection === "partneri-unos",
                          )}
                          style={
                            activeSection === "partneri-unos"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "partneri-unos"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "partneri-unos"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <UserPlus
                              size={13}
                              style={{
                                color:
                                  activeSection === "partneri-unos"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos
                          <OpenInNewTabIcon section={"partneri-unos"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("partneri-pregled")
                          }
                          className={dropdownItemClass(
                            activeSection === "partneri-pregled",
                          )}
                          style={
                            activeSection === "partneri-pregled"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "partneri-pregled"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "partneri-pregled"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Eye
                              size={13}
                              style={{
                                color:
                                  activeSection === "partneri-pregled"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Pregled
                          <OpenInNewTabIcon section={"partneri-pregled"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("partneri-razni")}
                          className={dropdownItemClass(
                            activeSection === "partneri-razni",
                          )}
                          style={
                            activeSection === "partneri-razni"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "partneri-razni"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "partneri-razni"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Users
                              size={13}
                              style={{
                                color:
                                  activeSection === "partneri-razni"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Razni
                          <OpenInNewTabIcon section={"partneri-razni"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("partneri-kartica")
                          }
                          className={dropdownItemClass(
                            activeSection === "partneri-kartica",
                          )}
                          style={
                            activeSection === "partneri-kartica"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "partneri-kartica"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "partneri-kartica"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <CreditCard
                              size={13}
                              style={{
                                color:
                                  activeSection === "partneri-kartica"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Kartica partnera
                          <OpenInNewTabIcon section={"partneri-kartica"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("partneri-sintetika")
                          }
                          className={dropdownItemClass(
                            activeSection === "partneri-sintetika",
                          )}
                          style={
                            activeSection === "partneri-sintetika"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "partneri-sintetika"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "partneri-sintetika"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <CreditCard
                              size={13}
                              style={{
                                color:
                                  activeSection === "partneri-sintetika"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Sintetika partnera
                          <OpenInNewTabIcon section={"partneri-sintetika"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("partneri-dugovanja")
                          }
                          className={dropdownItemClass(
                            activeSection === "partneri-dugovanja",
                          )}
                          style={
                            activeSection === "partneri-dugovanja"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "partneri-dugovanja"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "partneri-dugovanja"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <CreditCard
                              size={13}
                              style={{
                                color:
                                  activeSection === "partneri-dugovanja"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Dugovanja sva
                          <OpenInNewTabIcon section={"partneri-dugovanja"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("partneri-drzave-gradovi")
                          }
                          className={dropdownItemClass(
                            activeSection === "partneri-drzave-gradovi",
                          )}
                          style={
                            activeSection === "partneri-drzave-gradovi"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "partneri-drzave-gradovi"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "partneri-drzave-gradovi"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <MapPin
                              size={13}
                              style={{
                                color:
                                  activeSection === "partneri-drzave-gradovi"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos država - gradova
                          <OpenInNewTabIcon section={"partneri-drzave-gradovi"} />
                        </button>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>

              {/* ARTIKLI */}
              <div>
                <button
                  ref={artikliBtnRef}
                  onClick={() => toggleMenu("artikli")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "artikli",
                    !!(
                      openMenu === "artikli" ||
                      activeSection?.startsWith("artikli-")
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("artikli")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <Package size={13} style={{ color: "#111" }} />
                  </span>
                  Artikli
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "artikli" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "artikli" &&
                  ReactDOM.createPortal(
                    <div
                      ref={artikliDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-52 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <Package size={12} />
                        Artikli
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() => handleSectionChange("artikli-unos")}
                          className={dropdownItemClass(
                            activeSection === "artikli-unos",
                          )}
                          style={
                            activeSection === "artikli-unos"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "artikli-unos"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "artikli-unos"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <PackagePlus
                              size={13}
                              style={{
                                color:
                                  activeSection === "artikli-unos"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos
                          <OpenInNewTabIcon section={"artikli-unos"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("artikli-pregled")}
                          className={dropdownItemClass(
                            activeSection === "artikli-pregled",
                          )}
                          style={
                            activeSection === "artikli-pregled"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "artikli-pregled"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "artikli-pregled"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Eye
                              size={13}
                              style={{
                                color:
                                  activeSection === "artikli-pregled"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Pregled
                          <OpenInNewTabIcon section={"artikli-pregled"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("artikli-kartica")}
                          className={dropdownItemClass(
                            activeSection === "artikli-kartica",
                          )}
                          style={
                            activeSection === "artikli-kartica"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "artikli-kartica"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "artikli-kartica"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <CreditCard
                              size={13}
                              style={{
                                color:
                                  activeSection === "artikli-kartica"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Kartica artikla
                          <OpenInNewTabIcon section={"artikli-kartica"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("artikli-lager-liste")
                          }
                          className={dropdownItemClass(
                            activeSection === "artikli-lager-liste",
                          )}
                          style={
                            activeSection === "artikli-lager-liste"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "artikli-lager-liste"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "artikli-lager-liste"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Layers
                              size={13}
                              style={{
                                color:
                                  activeSection === "artikli-lager-liste"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Lager liste
                          <OpenInNewTabIcon section={"artikli-lager-liste"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("artikli-prenosi-m2-m3")
                          }
                          className={dropdownItemClass(
                            activeSection === "artikli-prenosi-m2-m3",
                          )}
                          style={
                            activeSection === "artikli-prenosi-m2-m3"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "artikli-prenosi-m2-m3"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "artikli-prenosi-m2-m3"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <ArrowLeftRight
                              size={13}
                              style={{
                                color:
                                  activeSection === "artikli-prenosi-m2-m3"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Prenosi M2 → M3
                          <OpenInNewTabIcon section={"artikli-prenosi-m2-m3"} />
                        </button>

                        {/* Nivelacija toggle */}
                        <button
                          onClick={() => setNivelacijaExpanded((p) => !p)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                              <Tags size={13} style={{ color: PRIMARY }} />
                            </span>
                            Nivelacija
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${nivelacijaExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {nivelacijaExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: PRIMARY }}
                          >
                            <button
                              onClick={() =>
                                handleSectionChange("artikli-nivelacija-unos")
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "artikli-nivelacija-unos"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "artikli-nivelacija-unos"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <FilePlus
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection ===
                                    "artikli-nivelacija-unos"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              />
                              Unos nivelacije
                              <OpenInNewTabIcon section={"artikli-nivelacija-unos"} />
                            </button>

                            <button
                              onClick={() =>
                                handleSectionChange("artikli-nivelacija-pregled")
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "artikli-nivelacija-pregled"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "artikli-nivelacija-pregled"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <Eye
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection ===
                                    "artikli-nivelacija-pregled"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              />
                              Pregled nivelacije
                              <OpenInNewTabIcon section={"artikli-nivelacija-pregled"} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>

              {/* PREGLEDI */}
              <div>
                <button
                  ref={preglediBtnRef}
                  onClick={() => toggleMenu("pregledi")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "pregledi",
                    !!(
                      openMenu === "pregledi" ||
                      activeSection === "pregledi-racuna" ||
                      activeSection === "pregled-kalkulacija" ||
                      activeSection === "pregled-troskova" ||
                      activeSection === "ugovorene-cijene"
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("pregledi")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <BarChart2 size={13} style={{ color: "#111" }} />
                  </span>
                  Pregledi
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "pregledi" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "pregledi" &&
                  ReactDOM.createPortal(
                    <div
                      ref={preglediDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-56 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <BarChart2 size={12} />
                        Pregledi
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() => handleSectionChange("pregledi-racuna")}
                          className={dropdownItemClass(
                            activeSection === "pregledi-racuna",
                          )}
                          style={
                            activeSection === "pregledi-racuna"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "pregledi-racuna"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "pregledi-racuna"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Receipt
                              size={13}
                              style={{
                                color:
                                  activeSection === "pregledi-racuna"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Pregledi računa
                          <OpenInNewTabIcon section={"pregledi-racuna"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("pregled-kalkulacija")
                          }
                          className={dropdownItemClass(
                            activeSection === "pregled-kalkulacija",
                          )}
                          style={
                            activeSection === "pregled-kalkulacija"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "pregled-kalkulacija"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "pregled-kalkulacija"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Calculator
                              size={13}
                              style={{
                                color:
                                  activeSection === "pregled-kalkulacija"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Pregled kalkulacija
                          <OpenInNewTabIcon section={"pregled-kalkulacija"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("pregled-troskova")}
                          className={dropdownItemClass(
                            activeSection === "pregled-troskova",
                          )}
                          style={
                            activeSection === "pregled-troskova"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "pregled-troskova"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "pregled-troskova"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Receipt
                              size={13}
                              style={{
                                color:
                                  activeSection === "pregled-troskova"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Pregled troškova
                          <OpenInNewTabIcon section={"pregled-troskova"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("ugovorene-cijene")
                          }
                          className={dropdownItemClass(
                            activeSection === "ugovorene-cijene",
                          )}
                          style={
                            activeSection === "ugovorene-cijene"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "ugovorene-cijene"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "ugovorene-cijene"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Tags
                              size={13}
                              style={{
                                color:
                                  activeSection === "ugovorene-cijene"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Ugovorene cijene
                          <OpenInNewTabIcon section={"ugovorene-cijene"} />
                        </button>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>

              {/* ULAZI */}
              <div>
                <button
                  ref={ulaziBtnRef}
                  onClick={() => toggleMenu("ulazi")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "ulazi",
                    !!(
                      openMenu === "ulazi" ||
                      activeSection?.startsWith("ulazi-")
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("ulazi")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <PackagePlus size={13} style={{ color: "#111" }} />
                  </span>
                  Ulazi
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "ulazi" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "ulazi" &&
                  ReactDOM.createPortal(
                    <div
                      ref={ulaziDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-56 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <PackagePlus size={12} />
                        Ulazi
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() =>
                            handleSectionChange("ulazi-kalkulacija-unos")
                          }
                          className={dropdownItemClass(
                            activeSection === "ulazi-kalkulacija-unos",
                          )}
                          style={
                            activeSection === "ulazi-kalkulacija-unos"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "ulazi-kalkulacija-unos"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "ulazi-kalkulacija-unos"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Calculator
                              size={13}
                              style={{
                                color:
                                  activeSection === "ulazi-kalkulacija-unos"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos kalkulacija
                          <OpenInNewTabIcon section={"ulazi-kalkulacija-unos"} />
                        </button>
                        <button
                          onClick={() =>
                            handleSectionChange("ulazi-kalkulacija-storno")
                          }
                          className={dropdownItemClass(
                            activeSection === "ulazi-kalkulacija-storno",
                          )}
                          style={
                            activeSection === "ulazi-kalkulacija-storno"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "ulazi-kalkulacija-storno"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "ulazi-kalkulacija-storno"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <RotateCcw
                              size={13}
                              style={{
                                color:
                                  activeSection === "ulazi-kalkulacija-storno"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Storniranje kalkulacija
                          <OpenInNewTabIcon section={"ulazi-kalkulacija-storno"} />
                        </button>
                        <button
                          onClick={() =>
                            handleSectionChange("ulazi-kalkulacija-storno-stavke")
                          }
                          className={dropdownItemClass(
                            activeSection === "ulazi-kalkulacija-storno-stavke",
                          )}
                          style={
                            activeSection === "ulazi-kalkulacija-storno-stavke"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "ulazi-kalkulacija-storno-stavke"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "ulazi-kalkulacija-storno-stavke"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <RotateCcw
                              size={13}
                              style={{
                                color:
                                  activeSection ===
                                  "ulazi-kalkulacija-storno-stavke"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Storno stavki kalkulacije
                          <OpenInNewTabIcon section={"ulazi-kalkulacija-storno-stavke"} />
                        </button>
                        <button
                          onClick={() =>
                            handleSectionChange("ulazi-troskovi-unos")
                          }
                          className={dropdownItemClass(
                            activeSection === "ulazi-troskovi-unos",
                          )}
                          style={
                            activeSection === "ulazi-troskovi-unos"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "ulazi-troskovi-unos"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "ulazi-troskovi-unos"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Receipt
                              size={13}
                              style={{
                                color:
                                  activeSection === "ulazi-troskovi-unos"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos troškova
                          <OpenInNewTabIcon section={"ulazi-troskovi-unos"} />
                        </button>
                        <button
                          onClick={() =>
                            handleSectionChange("ulazi-financijsko-odobrenje")
                          }
                          className={dropdownItemClass(
                            activeSection === "ulazi-financijsko-odobrenje",
                          )}
                          style={
                            activeSection === "ulazi-financijsko-odobrenje"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${
                              activeSection === "ulazi-financijsko-odobrenje"
                                ? ""
                                : "bg-[#ede8f5] dark:bg-[#312a50]"
                            }`}
                            style={
                              activeSection === "ulazi-financijsko-odobrenje"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Banknote
                              size={13}
                              style={{
                                color:
                                  activeSection === "ulazi-financijsko-odobrenje"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Financijsko odobrenje
                          <OpenInNewTabIcon section={"ulazi-financijsko-odobrenje"} />
                        </button>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>

              {/* NARUDZBE */}
              <div>
                <button
                  ref={narudzbeBtnRef}
                  onClick={() => toggleMenu("narudzbe")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "narudzbe",
                    !!(
                      openMenu === "narudzbe" ||
                      activeSection === "narudzbe-pregled"
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("narudzbe")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <ShoppingCart size={13} style={{ color: "#111" }} />
                  </span>
                  Narudžbe
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "narudzbe" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "narudzbe" &&
                  ReactDOM.createPortal(
                    <div
                      ref={narudzbeDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-52 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className="px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 bg-[#edf7e0] dark:bg-[#1a2c12]"
                        style={{ color: ACCENT }}
                      >
                        <ShoppingCart size={12} />
                        Narudžbe
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() =>
                            handleSectionChange("narudzbe-pregled")
                          }
                          className={dropdownItemClass(
                            activeSection === "narudzbe-pregled",
                          )}
                          style={
                            activeSection === "narudzbe-pregled"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "narudzbe-pregled" ? "" : "bg-[#edf7e0] dark:bg-[#1a2c12]"}`}
                            style={
                              activeSection === "narudzbe-pregled"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <ShoppingCart
                              size={13}
                              style={{
                                color:
                                  activeSection === "narudzbe-pregled"
                                    ? "#fff"
                                    : ACCENT,
                              }}
                            />
                          </span>
                          Pregled narudžbi
                          <OpenInNewTabIcon section={"narudzbe-pregled"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("narudzbe-teren")}
                          className={dropdownItemClass(
                            activeSection === "narudzbe-teren",
                          )}
                          style={
                            activeSection === "narudzbe-teren"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "narudzbe-teren" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "narudzbe-teren"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <MapPin
                              size={13}
                              style={{
                                color:
                                  activeSection === "narudzbe-teren"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos narudžbe teren
                          <OpenInNewTabIcon section={"narudzbe-teren"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("narudzbe-lokalno")
                          }
                          className={dropdownItemClass(
                            activeSection === "narudzbe-lokalno",
                          )}
                          style={
                            activeSection === "narudzbe-lokalno"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "narudzbe-lokalno" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "narudzbe-lokalno"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <PenLine
                              size={13}
                              style={{
                                color:
                                  activeSection === "narudzbe-lokalno"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Unos narudžbe lokalno
                          <OpenInNewTabIcon section={"narudzbe-lokalno"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("narudzbe-zavrsene-lokalno")
                          }
                          className={dropdownItemClass(
                            activeSection === "narudzbe-zavrsene-lokalno",
                          )}
                          style={
                            activeSection === "narudzbe-zavrsene-lokalno"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "narudzbe-zavrsene-lokalno" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "narudzbe-zavrsene-lokalno"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <CheckCheck
                              size={13}
                              style={{
                                color:
                                  activeSection === "narudzbe-zavrsene-lokalno"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Završene lokalne narudžbe
                          <OpenInNewTabIcon section={"narudzbe-zavrsene-lokalno"} />
                        </button>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>
              {/* FINANSIJE */}
              <div>
                <button
                  ref={finansijeBtnRef}
                  onClick={() => toggleMenu("finansije")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "finansije",
                    !!(
                      openMenu === "finansije" ||
                      activeSection?.startsWith("finansije-") ||
                      activeSection === "trgovacke-knjige-veleprodaja" ||
                      activeSection === "trgovacke-knjige-maloprodaja"
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("finansije")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <Wallet size={13} style={{ color: "#111" }} />
                  </span>
                  Finansije
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "finansije" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "finansije" &&
                  ReactDOM.createPortal(
                    <div
                      ref={finansijeDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-52 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <Wallet size={12} />
                        Finansije
                      </div>
                      <div className="p-2 space-y-0.5">
                        {/* Izvodi toggle */}
                        <button
                          onClick={() => setIzvodiExpanded((p) => !p)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                              <BookOpen size={13} style={{ color: PRIMARY }} />
                            </span>
                            Izvodi
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${izvodiExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {izvodiExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: PRIMARY }}
                          >
                            <button
                              onClick={() =>
                                handleSectionChange("finansije-izvodi-pregled")
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "finansije-izvodi-pregled"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "finansije-izvodi-pregled"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <Eye
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection ===
                                    "finansije-izvodi-pregled"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              />
                              Pregled izvoda
                              <OpenInNewTabIcon section={"finansije-izvodi-pregled"} />
                            </button>

                            <button
                              onClick={() =>
                                handleSectionChange("finansije-izvodi-status")
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "finansije-izvodi-status"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "finansije-izvodi-status"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <Lock
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection ===
                                    "finansije-izvodi-status"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              />
                              Status izvoda
                              <OpenInNewTabIcon section={"finansije-izvodi-status"} />
                            </button>

                            <button
                              onClick={() =>
                                handleSectionChange("finansije-izvodi-unos")
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "finansije-izvodi-unos"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "finansije-izvodi-unos"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <Wallet
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection === "finansije-izvodi-unos"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              />
                              Unos uplata / isplata
                              <OpenInNewTabIcon section={"finansije-izvodi-unos"} />
                            </button>
                          </div>
                        )}

                        {/* Blagajna toggle */}
                        <button
                          onClick={() => setBlagajnaExpanded((p) => !p)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                              <Banknote size={13} style={{ color: PRIMARY }} />
                            </span>
                            Blagajna
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${blagajnaExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {blagajnaExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: PRIMARY }}
                          >
                            <button
                              onClick={() =>
                                handleSectionChange(
                                  "finansije-blagajna-pregled",
                                )
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "finansije-blagajna-pregled"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "finansije-blagajna-pregled"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <Eye
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection ===
                                    "finansije-blagajna-pregled"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              />
                              Pregled blagajne
                              <OpenInNewTabIcon section={"finansije-blagajna-pregled"} />
                            </button>

                            <button
                              onClick={() =>
                                handleSectionChange(
                                  "finansije-blagajna-status",
                                )
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "finansije-blagajna-status"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "finansije-blagajna-status"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <Lock
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection ===
                                    "finansije-blagajna-status"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              />
                              Status blagajne
                              <OpenInNewTabIcon section={"finansije-blagajna-status"} />
                            </button>

                            <button
                              onClick={() => {
                                if (!blagajnaOtvorena) return;
                                handleSectionChange("finansije-blagajna-unos");
                              }}
                              disabled={!blagajnaOtvorena}
                              title={
                                !blagajnaOtvorena
                                  ? "Blagajna je zatvorena — prvo je otvorite u Statusu blagajne"
                                  : undefined
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                !blagajnaOtvorena
                                  ? "text-gray-300 dark:text-[#4a4260] cursor-not-allowed"
                                  : activeSection === "finansije-blagajna-unos"
                                    ? "font-bold"
                                    : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                blagajnaOtvorena &&
                                activeSection === "finansije-blagajna-unos"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <Wallet
                                size={12}
                                className="flex-shrink-0"
                                style={{
                                  color: !blagajnaOtvorena
                                    ? "#d1d5db"
                                    : activeSection ===
                                        "finansije-blagajna-unos"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              />
                              Unos uplata/isplata
                            </button>
                          </div>
                        )}

                        {/* Plaćenost računa */}
                        <button
                          onClick={() =>
                            handleSectionChange("finansije-placenost")
                          }
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all ${
                            activeSection === "finansije-placenost"
                              ? "font-bold"
                              : "font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                          }`}
                          style={
                            activeSection === "finansije-placenost"
                              ? { color: PRIMARY }
                              : {}
                          }
                        >
                          <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                            <Receipt size={13} style={{ color: PRIMARY }} />
                          </span>
                          Plaćenost računa
                          <OpenInNewTabIcon section={"finansije-placenost"} />
                        </button>

                        {/* Trgovačke knjige toggle */}
                        <button
                          onClick={() => setTrgovackeKnjigeExpanded((p) => !p)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                              <BookMarked size={13} style={{ color: PRIMARY }} />
                            </span>
                            Trgovačke knjige
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${trgovackeKnjigeExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {trgovackeKnjigeExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: PRIMARY }}
                          >
                            <button
                              onClick={() =>
                                handleSectionChange(
                                  "trgovacke-knjige-veleprodaja",
                                )
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "trgovacke-knjige-veleprodaja"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "trgovacke-knjige-veleprodaja"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <span
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection ===
                                    "trgovacke-knjige-veleprodaja"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              >
                                <Truck size={13} />
                              </span>
                              Veleprodaje
                              <OpenInNewTabIcon section={"trgovacke-knjige-veleprodaja"} />
                            </button>

                            <button
                              onClick={() =>
                                handleSectionChange(
                                  "trgovacke-knjige-maloprodaja",
                                )
                              }
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                activeSection === "trgovacke-knjige-maloprodaja"
                                  ? "font-bold"
                                  : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                              }`}
                              style={
                                activeSection === "trgovacke-knjige-maloprodaja"
                                  ? { color: PRIMARY }
                                  : {}
                              }
                            >
                              <span
                                className="flex-shrink-0"
                                style={{
                                  color:
                                    activeSection ===
                                    "trgovacke-knjige-maloprodaja"
                                      ? PRIMARY
                                      : "#9ca3af",
                                }}
                              >
                                <ShoppingCart size={13} />
                              </span>
                              Maloprodaje
                              <OpenInNewTabIcon section={"trgovacke-knjige-maloprodaja"} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>
              {/* RAČUNI */}
              <div>
                <button
                  ref={racuniBtnRef}
                  onClick={() => toggleMenu("racuni")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "racuni",
                    !!(
                      openMenu === "racuni" ||
                      activeSection?.startsWith("racuni-")
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("racuni")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <Receipt size={13} style={{ color: "#111" }} />
                  </span>
                  Računi
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "racuni" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "racuni" &&
                  ReactDOM.createPortal(
                    <div
                      ref={racuniDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-56 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <Receipt size={12} />
                        Računi
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() =>
                            handleSectionChange("racuni-gotovinski")
                          }
                          className={dropdownItemClass(
                            activeSection === "racuni-gotovinski",
                          )}
                          style={
                            activeSection === "racuni-gotovinski"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "racuni-gotovinski" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "racuni-gotovinski"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Banknote
                              size={13}
                              style={{
                                color:
                                  activeSection === "racuni-gotovinski"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Gotovinski račun
                          <OpenInNewTabIcon section={"racuni-gotovinski"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("racuni-virmanski")
                          }
                          className={dropdownItemClass(
                            activeSection === "racuni-virmanski",
                          )}
                          style={
                            activeSection === "racuni-virmanski"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "racuni-virmanski" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "racuni-virmanski"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Landmark
                              size={13}
                              style={{
                                color:
                                  activeSection === "racuni-virmanski"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Virmanski račun
                          <OpenInNewTabIcon section={"racuni-virmanski"} />
                        </button>

                        <div className="my-1.5 border-t border-dashed border-gray-200 dark:border-[#3a3158]" />

                        <button
                          onClick={() =>
                            handleSectionChange("racuni-izvjestaj-teren")
                          }
                          className={dropdownItemClass(
                            activeSection === "racuni-izvjestaj-teren",
                          )}
                          style={
                            activeSection === "racuni-izvjestaj-teren"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "racuni-izvjestaj-teren" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "racuni-izvjestaj-teren"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <FileText
                              size={13}
                              style={{
                                color:
                                  activeSection === "racuni-izvjestaj-teren"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Izvještaj teren
                          <OpenInNewTabIcon section={"racuni-izvjestaj-teren"} />
                        </button>

                        <div className="my-1.5 border-t border-dashed border-gray-200 dark:border-[#3a3158]" />

                        <button
                          onClick={() =>
                            handleSectionChange("racuni-knjizna-gotovinski")
                          }
                          className={dropdownItemClass(
                            activeSection === "racuni-knjizna-gotovinski",
                          )}
                          style={
                            activeSection === "racuni-knjizna-gotovinski"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "racuni-knjizna-gotovinski" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "racuni-knjizna-gotovinski"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <BookOpen
                              size={13}
                              style={{
                                color:
                                  activeSection === "racuni-knjizna-gotovinski"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Knjižna gotovinski
                          <OpenInNewTabIcon section={"racuni-knjizna-gotovinski"} />
                        </button>

                        <button
                          onClick={() =>
                            handleSectionChange("racuni-knjizna-virmanski")
                          }
                          className={dropdownItemClass(
                            activeSection === "racuni-knjizna-virmanski",
                          )}
                          style={
                            activeSection === "racuni-knjizna-virmanski"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "racuni-knjizna-virmanski" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "racuni-knjizna-virmanski"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <BookMarked
                              size={13}
                              style={{
                                color:
                                  activeSection === "racuni-knjizna-virmanski"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Knjižna virmanski
                          <OpenInNewTabIcon section={"racuni-knjizna-virmanski"} />
                        </button>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>

              {/* PROIZVODNJA */}
              <div>
                <button
                  ref={proizvodnjaBtnRef}
                  onClick={() => toggleMenu("proizvodnja")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "proizvodnja",
                    !!(
                      openMenu === "proizvodnja" ||
                      activeSection?.startsWith("klise-") ||
                      activeSection?.startsWith("proizvodnja-")
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("proizvodnja")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <Factory size={13} style={{ color: "#111" }} />
                  </span>
                  Proizvodnja
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "proizvodnja" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "proizvodnja" &&
                  ReactDOM.createPortal(
                    <div
                      ref={proizvodnjaDrop}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-56 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <Factory size={12} />
                        Proizvodnja
                      </div>
                      <div className="p-2 space-y-0.5">
                        {/* Kliše toggle */}
                        <button
                          onClick={() => setKliseExpanded((p) => !p)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                              <Layers size={13} style={{ color: PRIMARY }} />
                            </span>
                            Kliše
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${kliseExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {kliseExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: PRIMARY }}
                          >
                            {[
                              {
                                key: "klise-unos" as MenuSection,
                                label: "Unos kliše",
                                icon: <FilePlus size={13} />,
                              },
                              {
                                key: "klise-naplata" as MenuSection,
                                label: "Unos naplate klišea",
                                icon: <CreditCard size={13} />,
                              },
                              {
                                key: "klise-dobavljac" as MenuSection,
                                label: "Unos podataka od dobavljača",
                                icon: <Truck size={13} />,
                              },
                              {
                                key: "klise-pregled" as MenuSection,
                                label: "Pregled",
                                icon: <Eye size={13} />,
                              },
                            ].map(({ key, label, icon }) => {
                              const isActive = activeSection === key;
                              return (
                                <button
                                  key={key}
                                  onClick={() => handleSectionChange(key)}
                                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                    isActive
                                      ? "font-bold"
                                      : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                                  }`}
                                  style={isActive ? { color: PRIMARY } : {}}
                                >
                                  <span
                                    className="flex-shrink-0"
                                    style={{
                                      color: isActive ? PRIMARY : "#9ca3af",
                                    }}
                                  >
                                    {icon}
                                  </span>
                                  {label}
                                  <OpenInNewTabIcon section={key} />
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Radni nalog */}
                        <button
                          onClick={() =>
                            handleSectionChange("proizvodnja-radni-nalog")
                          }
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all ${
                            activeSection === "proizvodnja-radni-nalog"
                              ? "font-bold"
                              : "font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                          }`}
                          style={
                            activeSection === "proizvodnja-radni-nalog"
                              ? { color: PRIMARY }
                              : {}
                          }
                        >
                          <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                            <ClipboardList size={13} style={{ color: PRIMARY }} />
                          </span>
                          Radni nalog
                          <OpenInNewTabIcon section={"proizvodnja-radni-nalog"} />
                        </button>

                        {/* Pregledi toggle */}
                        <button
                          onClick={() =>
                            setProizvodnjaPreglediExpanded((p) => !p)
                          }
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                              <Eye size={13} style={{ color: PRIMARY }} />
                            </span>
                            Pregledi
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${proizvodnjaPreglediExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {proizvodnjaPreglediExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: PRIMARY }}
                          >
                            {[
                              {
                                key: "proizvodnja-pregled-m1-m2" as MenuSection,
                                label: "Prenos M1 → M2",
                                icon: <Banknote size={13} />,
                              },
                            ].map(({ key, label, icon }) => {
                              const isActive = activeSection === key;
                              return (
                                <button
                                  key={key}
                                  onClick={() => handleSectionChange(key)}
                                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                    isActive
                                      ? "font-bold"
                                      : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                                  }`}
                                  style={isActive ? { color: PRIMARY } : {}}
                                >
                                  <span
                                    className="flex-shrink-0"
                                    style={{
                                      color: isActive ? PRIMARY : "#9ca3af",
                                    }}
                                  >
                                    {icon}
                                  </span>
                                  {label}
                                  <OpenInNewTabIcon section={key} />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>

              {/* ANALITIKA */}
              <div>
                <button
                  ref={analitikaBtnRef}
                  onClick={() => toggleMenu("analitika")}
                  className={navBtnBase}
                  style={navBtnStyle(
                    "analitika",
                    !!(
                      openMenu === "analitika" ||
                      activeSection?.startsWith("analitika-")
                    ),
                  )}
                  onMouseEnter={() => setHoveredBtn("analitika")}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <span
                    className="flex items-center justify-center w-6 h-6 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.85)" }}
                  >
                    <TrendingUp size={13} style={{ color: "#111" }} />
                  </span>
                  Analitika
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${openMenu === "analitika" ? "rotate-180" : ""}`}
                  />
                </button>

                {openMenu === "analitika" &&
                  ReactDOM.createPortal(
                    <div
                      ref={analitikaDropRef}
                      style={{
                        position: "fixed",
                        top: dropPos.top,
                        left: dropPos.left,
                        zIndex: 9999,
                      }}
                      className={`w-56 rounded-2xl border ${dropBg} shadow-2xl overflow-hidden`}
                    >
                      <div
                        className={`px-4 py-2.5 text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${dropStripeBg}`}
                        style={{ color: PRIMARY }}
                      >
                        <TrendingUp size={12} />
                        Analitika
                      </div>
                      <div className="p-2 space-y-0.5">
                        <button
                          onClick={() =>
                            handleSectionChange("analitika-mjesecni-prihodi")
                          }
                          className={dropdownItemClass(
                            activeSection === "analitika-mjesecni-prihodi",
                          )}
                          style={
                            activeSection === "analitika-mjesecni-prihodi"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "analitika-mjesecni-prihodi" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "analitika-mjesecni-prihodi"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <Calendar
                              size={13}
                              style={{
                                color:
                                  activeSection ===
                                  "analitika-mjesecni-prihodi"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Mjesečni prihodi
                          <OpenInNewTabIcon section={"analitika-mjesecni-prihodi"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("analitika-kif")}
                          className={dropdownItemClass(
                            activeSection === "analitika-kif",
                          )}
                          style={
                            activeSection === "analitika-kif"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "analitika-kif" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "analitika-kif"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <BookMarked
                              size={13}
                              style={{
                                color:
                                  activeSection === "analitika-kif"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Knjiga izlaznih faktura
                          <OpenInNewTabIcon section={"analitika-kif"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("analitika-kuf")}
                          className={dropdownItemClass(
                            activeSection === "analitika-kuf",
                          )}
                          style={
                            activeSection === "analitika-kuf"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "analitika-kuf" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "analitika-kuf"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <BookMarked
                              size={13}
                              style={{
                                color:
                                  activeSection === "analitika-kuf"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Knjiga ulaznih faktura
                          <OpenInNewTabIcon section={"analitika-kuf"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("analitika-ios")}
                          className={dropdownItemClass(
                            activeSection === "analitika-ios",
                          )}
                          style={
                            activeSection === "analitika-ios"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "analitika-ios" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "analitika-ios"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <FileText
                              size={13}
                              style={{
                                color:
                                  activeSection === "analitika-ios"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          Izvod otvorenih stavki (IOS)
                          <OpenInNewTabIcon section={"analitika-ios"} />
                        </button>

                        <button
                          onClick={() => handleSectionChange("analitika-ios-pregled")}
                          className={dropdownItemClass(
                            activeSection === "analitika-ios-pregled",
                          )}
                          style={
                            activeSection === "analitika-ios-pregled"
                              ? { background: PRIMARY }
                              : {}
                          }
                        >
                          <span
                            className={`flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 ${activeSection === "analitika-ios-pregled" ? "" : "bg-[#ede8f5] dark:bg-[#312a50]"}`}
                            style={
                              activeSection === "analitika-ios-pregled"
                                ? { background: "rgba(255,255,255,0.2)" }
                                : {}
                            }
                          >
                            <ClipboardList
                              size={13}
                              style={{
                                color:
                                  activeSection === "analitika-ios-pregled"
                                    ? "#fff"
                                    : PRIMARY,
                              }}
                            />
                          </span>
                          IOS – pregled
                          <OpenInNewTabIcon section={"analitika-ios-pregled"} />
                        </button>

                        {/* Poslovanje toggle */}
                        <button
                          onClick={() => setPoslovanjeExpanded((p) => !p)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                              <TrendingUp size={13} style={{ color: PRIMARY }} />
                            </span>
                            Poslovanje
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${poslovanjeExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {poslovanjeExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: PRIMARY }}
                          >
                            {(
                              [
                                ["analitika-poslovanje-dnevno", "Dnevno"],
                                ["analitika-poslovanje-mjesecno", "Mjesečno"],
                              ] as const
                            ).map(([sekcija, naziv]) => (
                              <button
                                key={sekcija}
                                onClick={() => handleSectionChange(sekcija)}
                                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                  activeSection === sekcija
                                    ? "font-bold"
                                    : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                                }`}
                                style={
                                  activeSection === sekcija
                                    ? { color: PRIMARY }
                                    : {}
                                }
                              >
                                <Calendar
                                  size={12}
                                  className="flex-shrink-0"
                                  style={{
                                    color:
                                      activeSection === sekcija
                                        ? PRIMARY
                                        : "#9ca3af",
                                  }}
                                />
                                {naziv}
                                <OpenInNewTabIcon section={sekcija} />
                              </button>
                            ))}
                          </div>
                        )}

                        {/* RUC toggle */}
                        <button
                          onClick={() => setRucExpanded((p) => !p)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648] transition-all"
                        >
                          <span className="flex items-center gap-3">
                            <span className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                              <BarChart2 size={13} style={{ color: PRIMARY }} />
                            </span>
                            RUC
                          </span>
                          <ChevronRight
                            size={14}
                            className={`transition-transform duration-200 text-gray-400 dark:text-[#5f5878] ${rucExpanded ? "rotate-90" : ""}`}
                          />
                        </button>

                        {rucExpanded && (
                          <div
                            className="ml-4 pl-3 space-y-0.5 border-l-2"
                            style={{ borderColor: PRIMARY }}
                          >
                            {(
                              [
                                ["analitika-ruc-po-racunima", "Po računima"],
                                ["analitika-ruc-po-proizvodima", "Po proizvodima"],
                              ] as const
                            ).map(([sekcija, naziv]) => (
                              <button
                                key={sekcija}
                                onClick={() => handleSectionChange(sekcija)}
                                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-all ${
                                  activeSection === sekcija
                                    ? "font-bold"
                                    : "text-gray-600 dark:text-[#9e96b8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                                }`}
                                style={
                                  activeSection === sekcija
                                    ? { color: PRIMARY }
                                    : {}
                                }
                              >
                                <FileText
                                  size={12}
                                  className="flex-shrink-0"
                                  style={{
                                    color:
                                      activeSection === sekcija
                                        ? PRIMARY
                                        : "#9ca3af",
                                  }}
                                />
                                {naziv}
                                <OpenInNewTabIcon section={sekcija} />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>
            </>
          )}
        </div>
      </nav>

      {/* Content */}
      <BazaContext.Provider value={{ isArhiva, godina: aktivnaGodina }}>
        <main
          className={`mx-[10px] px-[10px] ${
            activeSection === "racuni-gotovinski"
              ? "pt-[10px] pb-0"
              : activeSection === "ulazi-kalkulacija-unos" ||
                  activeSection === "ulazi-kalkulacija-storno-stavke" ||
                  activeSection === "ulazi-troskovi-unos" ||
                  activeSection === "ulazi-financijsko-odobrenje"
                ? "pt-[10px] pb-8"
                : activeSection === "racuni-virmanski"
                ? "pt-[5px] pb-0"
                : activeSection === "pregled-kalkulacija" ||
                    activeSection === "pregled-troskova"
                  ? "pt-[5px] pb-8"
                  : activeSection === "artikli-pregled" ||
                      activeSection === "artikli-lager-liste" ||
                      activeSection === "artikli-prenosi-m2-m3" ||
                      activeSection === "racuni-knjizna-virmanski" ||
                      activeSection === "ulazi-kalkulacija-storno" ||
                      activeSection === "analitika-kuf" ||
                      activeSection === "partneri-sintetika" ||
                      activeSection === "partneri-dugovanja" ||
                      activeSection === "analitika-ios" ||
                      activeSection === "analitika-ios-pregled" ||
                      activeSection === "analitika-ruc-po-racunima" ||
                      activeSection === "analitika-ruc-po-proizvodima" ||
                      activeSection === "analitika-kretanje-proizvoda" ||
                      activeSection === "finansije-blagajna-unos"
                    ? "pt-[10px] pb-8"
                    : activeSection === "trgovacke-knjige-veleprodaja"
                      ? "pt-[22px] pb-8"
                      : "py-8"
          }`}
        >
          {activeSection === null && (
            <div className="flex flex-col items-center justify-center py-20 text-center"></div>
          )}

          {activeSection === "file-opcije" && (
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-sm border border-gray-100 dark:border-[#2d2648] p-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#ede8f5] dark:bg-[#312a50]">
                  <Settings size={20} style={{ color: PRIMARY }} />
                </div>
                <h2 className="text-xl font-bold text-gray-800 dark:text-[#ede9f6]">
                  Opcije
                </h2>
              </div>

              <div className="max-w-xl rounded-2xl border border-gray-200 dark:border-[#2d2648] p-4 bg-[#faf9fc] dark:bg-[#1e1730]">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-[#7d7498]">
                    Print servis
                  </p>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full border ${
                      printServiceStatus === "online"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : printServiceStatus === "offline"
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-gray-50 text-gray-500 border-gray-200"
                    }`}
                  >
                    {printServiceStatus === "online"
                      ? "AKTIVAN"
                      : printServiceStatus === "offline"
                        ? "OFFLINE"
                        : "PROVJERA..."}
                    {printServiceVersion ? ` · v${printServiceVersion}` : ""}
                  </span>
                </div>

                <label className="block text-sm font-semibold text-gray-700 dark:text-[#c5bfd8] mb-1">
                  Printer
                </label>

                <div className="flex gap-2">
                  <select
                    value={selectedPrinter}
                    onChange={(e) => setSelectedPrinter(e.target.value)}
                    className="flex-1 px-3 py-2.5 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none bg-white dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6]"
                  >
                    <option value="">-- Izaberi printer --</option>
                    {printers.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => void loadPrinters()}
                    className="px-3 py-2 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#a89fc2] hover:bg-white dark:hover:bg-[#2d2648] transition-colors"
                  >
                    {loadingPrinters ? "..." : "Osvježi"}
                  </button>
                </div>

                <input
                  type="text"
                  value={selectedPrinter}
                  onChange={(e) => setSelectedPrinter(e.target.value)}
                  placeholder="Naziv printera (ručni unos)"
                  className="mt-2 w-full px-3 py-2.5 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none bg-white dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6]"
                />

                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (savePrinter()) setShowPrinterSavedModal(true);
                    }}
                    className="px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                    style={{ background: PRIMARY }}
                  >
                    Sačuvaj printer
                  </button>
                  <span className="text-xs text-gray-500 dark:text-[#7d7498]">
                    Čuva se za korisnika: {username}
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeSection?.startsWith("file-arhiva-") && (
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-sm border border-gray-100 dark:border-[#2d2648] p-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#edf7e0] dark:bg-[#1a2c12]">
                  <FolderArchive size={20} style={{ color: ACCENT }} />
                </div>
                <h2 className="text-xl font-bold text-gray-800 dark:text-[#ede9f6]">
                  Arhiva {activeSection.replace("file-arhiva-", "")}
                </h2>
              </div>
              <p className="text-gray-500 dark:text-[#7d7498]">
                Pregled arhive za godinu{" "}
                <strong>{activeSection.replace("file-arhiva-", "")}</strong>.
              </p>
            </div>
          )}

          {activeSection === "radnici-unos" && <RadniciUnos />}

          {activeSection === "radnici-pregled" && <RadniciPregled />}

          {activeSection === "radnici-prisutnost-unos" && (
            <RadniciPrisutnostUnos />
          )}

          {activeSection === "radnici-prisutnost-pregled" && (
            <RadniciPrisutnostPregled />
          )}

          {activeSection === "partneri-unos" && (
            <PartneriUnos username={username} />
          )}

          {activeSection === "partneri-pregled" && <PartneriPregled />}

          {activeSection === "partneri-razni" && <PartneriRazniPregled />}

          {activeSection === "partneri-kartica" && (
            <KarticaPartnera initialSifraPartnera={initSifraKartica} />
          )}

          {activeSection === "partneri-sintetika" && <SintetikaPartnera />}

          {activeSection === "partneri-dugovanja" && <PartneriDugovanja />}

          {activeSection === "partneri-drzave-gradovi" && (
            <DrzaveGradoviUnos />
          )}

          {activeSection === "artikli-unos" && <ArtikliUnos />}

          {activeSection === "artikli-pregled" && <ArtikliPregled />}

          {activeSection === "artikli-kartica" && (
            <KarticaProizvoda initialSifraProizvoda={initSifraKartica} />
          )}

          {activeSection === "artikli-lager-liste" && <LagerListe />}

          {activeSection === "artikli-prenosi-m2-m3" && <PrenosiMagacin23 />}

          {activeSection === "artikli-nivelacija-unos" && <NivelacijaUnos />}

          {activeSection === "artikli-nivelacija-pregled" && (
            <NivelacijePregled />
          )}

          {activeSection === "ulazi-kalkulacija-unos" && <KalkulacijaUnos />}
          {activeSection === "ulazi-kalkulacija-storno" && <KalkulacijaStorno />}
          {activeSection === "ulazi-kalkulacija-storno-stavke" && (
            <KalkulacijaUnos key="storno-stavke" storno />
          )}

          {activeSection === "pregledi-racuna" && <RacuniPregled />}

          {activeSection === "ugovorene-cijene" && <UgovoreneCijenePregled />}

          {activeSection && SEKCIJE_SA_GODINOM.includes(activeSection) && (
            <div className="flex justify-end mb-3">
              <IzborGodine
                godina={godinaIzvjestaja}
                onChange={setGodinaIzvjestaja}
              />
            </div>
          )}

          {activeSection === "trgovacke-knjige-veleprodaja" && (
            <TrgovackaKnjigaVeleprodaja key={godinaIzvjestaja} godina={godinaIzvjestaja} />
          )}

          {activeSection === "trgovacke-knjige-maloprodaja" && (
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-sm border border-gray-100 dark:border-[#2d2648] p-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#ede8f5] dark:bg-[#312a50]">
                  <ShoppingCart size={20} style={{ color: PRIMARY }} />
                </div>
                <h2 className="text-xl font-bold text-gray-800 dark:text-[#ede9f6]">
                  Trgovačka knjiga — Maloprodaja
                </h2>
              </div>
              <p className="text-gray-500 dark:text-[#7d7498]">
                Uskoro dostupno.
              </p>
            </div>
          )}

          {activeSection === "pregled-kalkulacija" && <KalkulacijePregled />}
          {activeSection === "pregled-troskova" && <TroskoviPregled />}

          {activeSection === "narudzbe-pregled" && <OrdersList />}

          {activeSection === "narudzbe-teren" && <NarudzbeUnosTeren />}

          {activeSection === "narudzbe-lokalno" && <NarudzbeUnosLokalno />}

          {activeSection === "finansije-izvodi-pregled" && <IzvodiPregled />}
          {activeSection === "finansije-izvodi-status" && <IzvodiStatus />}
          {activeSection === "finansije-izvodi-unos" && <IzvodiUnos />}
          {activeSection === "finansije-placenost" && <PlacenostRacuna />}
          {activeSection === "ulazi-troskovi-unos" && <TroskoviUnos />}
          {activeSection === "ulazi-financijsko-odobrenje" && (
            <FinancijskoOdobrenjeUnos />
          )}

          {activeSection === "finansije-blagajna-pregled" && (
            <BlagajnaPregled />
          )}

          {activeSection === "file-backup" && <BackupStatus />}

          {activeSection === "finansije-blagajna-status" && (
            <BlagajnaStatus />
          )}

          {activeSection === "finansije-blagajna-unos" && <BlagajnaUnos />}

          {activeSection === "narudzbe-zavrsene-lokalno" && (
            <NarudzbeZavrseneLokalno />
          )}

          {activeSection === "klise-unos" && <KliseUnosNovog />}

          {activeSection === "klise-naplata" && <KliseNaplataOdKupca />}

          {activeSection === "klise-dobavljac" && <KliseUnosZaDobavljaca />}

          {activeSection === "klise-pregled" && <KlisePregled />}

          {activeSection === "proizvodnja-radni-nalog" && <RadniNalog />}


          {activeSection === "proizvodnja-pregled-m1-m2" && <PregledM1M2 />}

          {activeSection === "racuni-gotovinski" && (
            <GotovinskiRacuni
              javiStatusPina={(status) => javiStatusPina("gotovinski", status)}
            />
          )}

          {activeSection === "racuni-virmanski" && (
            <ZiralniRacuni
              javiStatusPina={(status) => javiStatusPina("ziralni", status)}
            />
          )}

          {activeSection === "racuni-izvjestaj-teren" && <IzvjestajTeren />}

          {activeSection === "racuni-knjizna-gotovinski" && (
            <KnjiznaGotovinski />
          )}

          {activeSection === "racuni-knjizna-virmanski" && <KnjiznaVirmanski />}

          {activeSection === "analitika-mjesecni-prihodi" && (
            <MjesecniPrihodi key={godinaIzvjestaja} godina={godinaIzvjestaja} />
          )}

          {activeSection === "analitika-kif" && <Kif key={godinaIzvjestaja} godina={godinaIzvjestaja} />}

          {activeSection === "analitika-kuf" && <Kuf key={godinaIzvjestaja} godina={godinaIzvjestaja} />}

          {activeSection === "analitika-poslovanje-dnevno" && (
            <PoslovanjeDnevno />
          )}

          {activeSection === "analitika-poslovanje-mjesecno" && (
            <PoslovanjeMjesecno />
          )}

          {activeSection === "analitika-ios" && <IosPartnera />}

          {activeSection === "analitika-ios-pregled" && <IosPregled />}

          {activeSection === "analitika-ruc-po-racunima" && <RucPoRacunima />}
          {activeSection === "analitika-ruc-po-proizvodima" && (
            <RucPoProizvodima />
          )}
          {activeSection === "analitika-kretanje-proizvoda" && (
            <KretanjeProizvoda
              initialSifra={initSifraKartica}
              initialProizvod={initKretanje.proizvod}
              initialOd={initKretanje.od}
              initialDo={initKretanje.do}
              initialMagacin={initKretanje.magacin}
            />
          )}
        </main>
      </BazaContext.Provider>

      {rucniPinUnos && (
        // Namjerno bez pozadinskog overlay-a preko cijelog ekrana — ovo je
        // plutajući panel, ne blokira ostatak aplikacije dok je prikazan.
        <div
          className="fixed top-20 right-4 z-[9999] w-80 bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-200 dark:border-[#3a3154] p-5 flex flex-col gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                style={{
                  background:
                    rucniPinUnos.faza === "potvrda" ? "#fff7e6" : "#fdecea",
                }}
              >
                <Lock
                  size={18}
                  style={{
                    color:
                      rucniPinUnos.faza === "potvrda" ? "#f59e0b" : "#ef4444",
                  }}
                />
              </div>
              <h3 className="text-sm font-bold text-gray-800 dark:text-[#ede9f6]">
                PIN — ESIR{" "}
                {rucniPinUnos.uredjaj === "gotovinski" ? "gotovinski" : "žiralni"}
              </h3>
            </div>
            <button
              onClick={() => setRucniPinUnos(null)}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-white text-sm leading-none px-1"
              title="Zatvori"
            >
              ✕
            </button>
          </div>

          {rucniPinUnos.faza === "potvrda" ? (
            <>
              <p className="text-xs text-gray-500 dark:text-[#a89fc4]">
                Potreban je PIN za otključavanje kase. Program može automatski
                poslati PIN iz konfiguracije (.env.production) — da li
                dozvoljavate?
              </p>
              {rucniPinUnos.greska && (
                <p className="text-xs text-red-500">{rucniPinUnos.greska}</p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => setRucniPinUnos(null)}
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-[#c9c2df] bg-gray-100 dark:bg-[#1e1730] transition-all hover:brightness-95"
                >
                  Kasnije
                </button>
                <button
                  onClick={() => void posaljiAutoPin()}
                  disabled={rucniPinUnos.ucitavanje}
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
                  style={{ background: PRIMARY }}
                >
                  {rucniPinUnos.ucitavanje
                    ? "Slanje..."
                    : "Pošalji PIN automatski"}
                </button>
              </div>
            </>
          ) : (
            <>
              {rucniPinUnos.greska && (
                <p className="text-xs text-red-500">{rucniPinUnos.greska}</p>
              )}
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                value={rucniPinUnos.vrijednost}
                onChange={(e) =>
                  setRucniPinUnos((s) =>
                    s
                      ? { ...s, vrijednost: e.target.value, greska: undefined }
                      : s,
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") void posaljiRucniPin();
                }}
                placeholder="Unesite PIN ručno"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-[#3a3154] bg-white dark:bg-[#1e1730] text-gray-800 dark:text-[#ede9f6] text-center text-lg tracking-widest focus:outline-none focus:ring-2"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => setRucniPinUnos(null)}
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-[#c9c2df] bg-gray-100 dark:bg-[#1e1730] transition-all hover:brightness-95"
                >
                  Zatvori
                </button>
                <button
                  onClick={() => void posaljiRucniPin()}
                  disabled={
                    rucniPinUnos.ucitavanje || !rucniPinUnos.vrijednost.trim()
                  }
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
                  style={{ background: PRIMARY }}
                >
                  {rucniPinUnos.ucitavanje ? "Slanje..." : "Potvrdi"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {showPrinterSavedModal && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60"
          onClick={() => setShowPrinterSavedModal(false)}
        >
          <div
            className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl flex flex-col items-center text-center p-8 gap-3"
            style={{ width: 320 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{ background: "#e9f7df" }}
            >
              <CheckCircle2 size={30} style={{ color: ACCENT }} />
            </div>
            <h3 className="text-base font-bold text-gray-800 dark:text-[#ede9f6]">
              Printer je sačuvan
            </h3>
            <p className="text-sm text-gray-500 dark:text-[#7d7498]">
              Izabrani printer: <strong>{selectedPrinter}</strong>
            </p>
            <button
              onClick={() => setShowPrinterSavedModal(false)}
              className="mt-2 w-full px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
              style={{ background: PRIMARY }}
            >
              U redu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
