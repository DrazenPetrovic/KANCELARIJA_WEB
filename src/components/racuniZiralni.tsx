import ReactDOM from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Ban,
  Building2,
  CheckCircle2,
  RotateCcw,
  ClipboardCheck,
  Download,
  History,
  Loader2,
  Lock,
  MapPin,
  Package,
  Pencil,
  Percent,
  Printer,
  Search,
  StickyNote,
  Tag,
  Trash2,
  Users,
  User,
  X,
} from "lucide-react";
import {
  preuzmiStatusEsira,
  type EsirStatus,
  izdajFiskalniRacun,
  izdvojiFiskalnePodatke,
  ESIR_OZNAKA_SA_PDV,
  ESIR_OZNAKA_BEZ_PDV,
  ESIR_SLIP_PRESET_58MM,
  ESIR_INVOICE_TYPE,
  type EsirStavka,
  type EsirPlacanje,
  type EsirInvoiceRequest,
  type EsirOpcijeStampe,
  type EsirInvoiceResponse,
} from "./fiskalniRacuni";
import { getCurrentUser } from "../utils/auth";
import { brojUSlovima } from "../utils/brojUSlovima";
import { usePrint } from "../context/PrintContext";
import { RacunA4 } from "../print/templates/RacunA4";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";
const STOPA_PDV = 0.17;
const VRSTA_RACUNA = "z";
const VRSTA_RACUNA_NOVI = 2;
// Šifra države BiH (domaći promet) — vidi erp.sp_partneri_drzave. Sve ostale
// šifre su inostranstvo (izvoz).
const SIFRA_DRZAVE_BIH = 1;
// Podgrupe računa (erp.sp_racuni_podgrupe) korištene za auto-izbor prema
// partnerovoj državi: 10 = "Račun" (domaći promet, PDV), 15 = "Izvoz" (bez PDV).
const SIFRA_PODGRUPE_DOMACI = 10;
const SIFRA_PODGRUPE_IZVOZ = 15;

// Koraci procesa čuvanja računa (redoslijed prati handleSacuvajRacun) — indeks
// u nizu + 1 = vrijednost koju drži korakCuvanja state dok je taj korak aktivan.
const KORACI_CUVANJA = [
  "Unos podataka za račun",
  "Dobijanje šifre tabele",
  "Ažuriranje dostave",
  "Slanje ka ESIR-u",
  "Prihvat JSON-a od ESIR-a",
];

const inputClass =
  "w-full px-3 py-2.5 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] focus:ring-1 focus:ring-[#785E9E]/20 transition-all text-gray-800 dark:text-[#ede9f6] placeholder:text-gray-300 dark:placeholder:text-[#5f5878] bg-white dark:bg-[#1e1a2d]";
// Skida native gore/dole strelice sa number inputa (VPC/Rabat/Količina u modalu za
// unos stavke) — ostaje samo unos kucanjem, sprečava nehotičnu promjenu vrijednosti
// klikom na strelicu.
const bezStrelicaClass =
  "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-inner-spin-button]:m-0";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
// Za cijena_proizvoda/nabavna_cijena_proizvoda — kataloška nabavna cijena zna
// imati stvarnu preciznost i preko 2 decimale (erp.artikli.cijena_bez je
// decimal(13,5)), pa se ovdje ne zaokružuje na 2 kao ostala novčana polja.
const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const pad2 = (n: number) => String(n).padStart(2, "0");

// Prepoznaje poruke koje erp.racuni_unos vraća kad na stanju nema dovoljno
// robe za neku stavku, npr. "Nema dovoljno robe na stanju. Proizvod: 394,
// stanje: 6.000, trazeno: 8.000, nedostaje: 2.000" — može ih biti više u istoj
// poruci ako procedura provjerava sve stavke odjednom.
const REGEX_NEDOVOLJNO_STANJE =
  /proizvod:\s*(\d+)\s*,\s*stanje:\s*([\d.,]+)\s*,\s*tra[zž]eno:\s*([\d.,]+)\s*,\s*nedostaje:\s*([\d.,]+)/gi;

interface StavkaNedovoljnoStanje {
  sifra_proizvoda: string;
  naziv_proizvoda: string;
  jm: string;
  stanje: number;
  trazeno: number;
  nedostaje: number;
}

const izvuciNedovoljnoStanje = (
  poruka: string,
): Omit<StavkaNedovoljnoStanje, "naziv_proizvoda" | "jm">[] =>
  Array.from(poruka.matchAll(REGEX_NEDOVOLJNO_STANJE)).map((m) => ({
    sifra_proizvoda: m[1],
    stanje: parseFloat(m[2].replace(",", ".")),
    trazeno: parseFloat(m[3].replace(",", ".")),
    nedostaje: parseFloat(m[4].replace(",", ".")),
  }));
const formatDatumIso = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const formatVremeIso = (d: Date) =>
  `${formatDatumIso(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
// Format naziva fajla za ESIR debug dump: yyyy-MM-dd_HH_mm_ss (šifra tabele se
// dodaje posebno, vidi sacuvajEsirGreskuJson).
const formatDatumZaNazivFajla = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}_${pad2(d.getHours())}_${pad2(d.getMinutes())}_${pad2(d.getSeconds())}`;

interface DodatnaLokacija {
  sifra: number;
  sifra_partnera: number;
  naziv_lokacije?: string;
  adresa_lokacije?: string;
  naziv_grada?: string;
  JIB?: string;
  [key: string]: unknown;
}

interface Artikal {
  sifra_proizvoda: string;
  naziv_proizvoda: string;
  jm: string;
  vpc: number | string;
  mpc: number | string;
  nabavna_cijena: number | string;
  barkod?: string;
  kolicina_proizvoda: number | string;
  kolicinaNaStanju: number;
  grupa_proizvoda: string;
  naziv_grupe: string;
  vrsta_proizvoda: number;
  [key: string]: unknown;
}

interface ArtikalGrupa {
  sifra_grupe: string | number;
  naziv_grupe: string;
  [key: string]: unknown;
}

interface NivelacijaAktivna {
  sifra_proizvoda: string;
  naziv_proizvoda: string;
  cijena_bazna: number | string;
  cijena_trenutna: number | string;
  datum_nivelacije: string;
  sifra_nivelacije: number;
}

// Red sa erp.sp_racuni_proizvoda_radni_nalog() — proizvodna cijena po radnom
// nalogu, koristi se za nabavna_cijena_proizvoda pri unosu (vidi
// pripremiRacunZaUnos / radniNalogMap).
interface ProizvodRadniNalog {
  sifra_proizvoda: number;
  proizvodna_cijena: number | string;
}

interface RacunIstorija {
  sifra_tabele: number;
  broj_racuna: number | string;
  vrsta_racuna: number | string;
  datum_racuna: string;
  vrsta_racuna_novi?: number | string;
  vrsta_racuna_pod?: number | string;
}

interface StavkaIstorijeRacuna {
  sifra_proizvoda: number;
  naziv_proizvoda: string;
  jm: string;
  kolicina: number | string;
  cijena_sa_rab: number | string;
  prodajna_cijena: number | string;
  vpc_vrednost: number | string;
  prodajna_vrednost: number | string;
}

interface Teren {
  sifra_terena_dostava: number;
  sifra_terena: number;
  naziv_dana: string;
  datum_dostave?: string;
  zavrsena_dostava?: number;
  [key: string]: unknown;
}

interface RacunPodgrupa {
  sifra_podgrupe: number;
  opis_podgrupe: string;
  // 0 = normalno (PDV se obračunava), 1 = računi u ovoj podgrupi idu bez PDV-a
  // (ESIR-u se šalje osnova bez PDV-a, oznaka stavke "К" umjesto "Е").
  obracunava_se_pdv: number;
}

interface NarudzbaZavrsenaProizvod {
  sifra_tabele: number;
  sifra_proizvoda: string;
  naziv_proizvoda: string;
  jm: string;
  kolicina: number;
  napomena: string;
  verifikovano: number;
  // Cijena koju komercijalista predlaže (ne nameće) na osnovu stanja na terenu —
  // vidi erp.sp_dostava_tereni_proizvodi. Samo za upoređivanje/upozorenje pri
  // uvozu, nikad se ne upisuje automatski na račun.
  trazena_cijena: number | null;
}

interface NarudzbaZavrsenaKupac {
  sifra_kupca: number;
  naziv_kupca: string;
  referentni_broj: string;
  nacin_placanja: string;
  stampano: number;
  proizvodi: NarudzbaZavrsenaProizvod[];
}

interface StavkaRacuna {
  sifra_proizvoda: string;
  naziv_proizvoda: string;
  jm: string;
  kolicina: number;
  vpc: number;
  vpc1: number;
  rab1: number;
  vpc2: number;
  rab2: number;
  vpc3: number;
  rab3: number;
  // Osnova — konačna cijena nakon kaskade rabata (= VPC3, koji uvijek prati VPC2/VPC1/VPC
  // ako neki od nivoa nije dirnut). Koristi se za obračun vrijednosti i PDV-a.
  osnova: number;
  vrednost: number;
  pdv: number;
  ukupno: number;
  nabavna_cijena: number;
  barkod: string;
  // Da li je PDV obračunat na ovu stavku — preuzeto od izabrane podgrupe u
  // trenutku dodavanja (RacunPodgrupa.obracunava_se_pdv). Kad je false, pdv je
  // uvijek 0 i ESIR-u se šalje oznaka "К" (bez PDV-a) umjesto "Е".
  obracunava_se_pdv: boolean;
  // Ručno snižen VPC1 — operater je pri potvrdi stavke odlučio da se taj
  // rabat pamti trajno za kupca (true) ili važi samo za ovaj račun (false).
  // undefined = cijena nije ručno snižena (VPC ili postojeći dogovoreni rabat).
  trajniRabat?: boolean;
}

interface Partner {
  // = erp.partneri.partner_id (potvrđeno identično sa ziralni.partneri.sifra_partnera
  // za svakog partnera — vidi napomenu uz fetchData ispod), isto polje se šalje
  // kao sifra_kupca u erp.racuni_unos.
  sifra_partnera: number;
  naziv_partnera: string;
  jib: string;
  pib: string;
  adresa_partnera: string;
  naziv_grada: string;
  ptt: string;
  sifra_drzave: number;
  naziv_drzave: string;
  dogovorena_valuta: string;
  pripada_radniku: number;
  naziv_radnika: string;
  // Broj aktivnih poslovnica (erp.partneri_poslovnice) — iz erp.partneri_lista_sve,
  // koristi se da se izbjegne nepotreban fetch poslovnica kad partner nema nijednu.
  broj_poslovnica: number;
  // Poslovne jedinice (poslovnice) izabranog partnera — partner može imati više
  // njih (npr. hotel + restoran na istoj adresi partnera), pa operater bira koju
  // od njih koristi na ovom računu. Za razliku od ostalih polja, ovo se NE puni pri
  // učitavanju cijele liste partnera nego tek kad se partner izabere (vidi
  // primeniOdabirPartnera/dohvatiPoslovniceZaPartnera) — erp.partneri_lista_poslovnice
  // prima partner_id kao parametar, pa nema smisla zvati je za svih ~2000 partnera.
  dodatne_lokacije?: DodatnaLokacija[];
}

// Red vraćen sa erp.partneri_lista_sve() (GET /api/partneri/lista-sve) — vidi
// mapiranje u fetchData ispod. grad/drzava su ovdje slobodan tekst (ne šifra),
// za razliku od stare (legacy) erp.sp_pregled_partnera().
interface PartnerListaSveRow {
  partner_id: number;
  naziv: string;
  jib: string | null;
  pib: string | null;
  adresa: string | null;
  grad: string | null;
  postanski_broj: string | null;
  drzava: string | null;
  valuta_placanja: number | string | null;
  pripada_radniku: number | null;
  naziv_radnika: string | null;
  broj_poslovnica: number | string | null;
  aktivan: number;
}

// Red vraćen sa erp.sp_partneri_drzave() (GET /api/partneri/drzave) — koristi se
// da se partnerov naziv države (slobodan tekst) prevede u šifru radi auto-izbora
// podgrupe računa (vidi primeniOdabirPartnera/SIFRA_DRZAVE_BIH).
interface DrzavaApi {
  sifra_drzave: number;
  naziv_drzave: string;
}

// Red vraćen sa erp.partneri_lista_poslovnice(partner_id) (GET
// /api/partneri/:id/poslovnice) — vidi dohvatiPoslovniceZaPartnera.
interface PoslovnicaApi {
  poslovnica_id: number;
  partner_id: number;
  naziv: string | null;
  adresa: string | null;
  grad: string | null;
  jib: string | null;
}

// Posebna (dogovorena) cijena za par partner-proizvod — vidi
// erp.artikli_dogovorene_cijene_osnovno (laganija varijanta, samo polja
// potrebna za uparivanje cijene — vidi i UgovoreneCijenePregled.tsx za potpuni
// pregled sa nazivima/JM/rabatom). Učitava se u cjelosti pri otvaranju forme
// (odvojeno, ne blokira prikaz) i uparuje po (partner_id, proizvod_id) kad se
// artikal dodaje na žiralni račun.
// Red iz nove tabele erp.partneri_dogovoreni_rabati (filter "Rabati").
interface DogovoreniRabat {
  sifra_tbl: number;
  partner_id: number;
  proizvod_id: number;
  rabat_1_proc: number | string;
  orijentaciona_cijena_vpc: number | string | null;
  vpc_pri_dogovoru: number | string | null;
  aktivno: number;
  vreme_kreiranja: string;
  vreme_izmjene: string;
}

// Red iz erp.racuni_gl_istorija_artikli_pregled — jedna stavka ranijeg računa
// partnera. Za filter "Istorija" se sabira po artiklu (vidi istorijaPoArtiklu).
interface IstorijaStavka {
  sifra_proizvoda: number | string;
  vpc_bez_rabata: number | string | null;
  VPC: number | string | null;
  rabat_proc: number | string | null;
  kolicina: number | string | null;
  datum_racuna: string;
  sifra_racuna: number;
  broj_racuna: number | string;
  vrsta_racuna_novi: number | string | null;
}

// Sažetak istorije po artiklu — zadnja kupovina + ukupno.
interface IstorijaArtikla {
  zadnjiDatum: string;
  zadnjaSifraRacuna: number;
  zadnjaCijena: number;
  zadnjiRabat: number;
  ukupnaKolicina: number;
  brojRacuna: number;
}

// "YYYY-MM-DD..." -> "dd.MM.yyyy"
const datumDMY = (s: string | null | undefined): string => {
  if (!s) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : s;
};

// Upozorenje nakon uvoza sa terena — artikal ima dogovorenu cijenu u STAROJ
// tabeli (erp.partneri_dogovorene_cijene), a u novoj tabeli rabata nema rabata
// ili rabat daje drugačiju cijenu. Cijena na računu uvijek ide po novoj tabeli.
interface UvozRazlikaRabata {
  sifra_proizvoda: string | number;
  naziv_proizvoda: string;
  vpc: number;
  staraCijena: number;
  rabat: number | null;
  novaCijena: number | null;
}

interface DogovorenaCijena {
  sifra_tbl: number;
  partner_id: number;
  proizvod_id: number;
  dogovorena_cijena_vpc: number | null;
}

// Podgrupe računa 20–30 su računi usluga — lista artikala prikazuje samo usluge
// (vrsta_proizvoda 3) i stanje na zalihama se ne provjerava.
const jePodgrupaUsluga = (p: RacunPodgrupa | null) =>
  p != null && p.sifra_podgrupe >= 20 && p.sifra_podgrupe <= 30;

// Stavka iz uvoza sa terena čija cijena (dogovorena ili kataloški VPC) ide ispod
// nabavne — čeka odluku operatera.
interface UvozIspodNabavne {
  sifra_proizvoda: string;
  naziv_proizvoda: string;
  cijena: number;
  nabavna: number;
  izvor: "dogovorena" | "VPC";
}

// Red pomoćne tabele (stavke) žiralnog računa — priprema za slanje kroz proceduru
// erp.racuni_unos. Za razliku od gotovinskog, ovdje se stvarno koriste rabatni
// nivoi (rabat_proc/rabat_proc_2/rabat_proc_3) unešeni kroz VPC1/VPC2/VPC3.
interface StavkaZaUnos {
  sifra_proizvoda: number;
  cijena_proizvoda: number;
  prodajna_cijena: number;
  kolicina: number;
  rabat_proc: number;
  rabat_km: number;
  vpc: number;
  vpc_bez_rabata: number;
  rabat_proc_2: number;
  rabat_km_2: number;
  vpc_sa_rabat_2: number;
  rabat_proc_3: number;
  rabat_km_3: number;
  vpc_rabat_1: number;
  pdv_po_artiklu: number;
  nabavna_cijena_proizvoda: number;
}

// Heder (glavna tabela) žiralnog računa.
interface RacunHeader {
  vrsta_racuna: string;
  sifra_kupca: number;
  datum_racuna: string;
  ukupno: number;
  sifra_radnika: number;
  slovima: string;
  valuta: string;
  datum_isporuke: string;
  napomena: string;
  rabat_km: number;
  vreme: string;
  VP_vrednost: number;
  vp_vrednost_original: number;
  VP_1: number;
  VP_2: number;
  vrsta_racuna_novi: number;
  vrsta_racuna_pod: number;
  sifra_terena: number;
}

interface RacunZaUnos {
  header: RacunHeader;
  items: StavkaZaUnos[];
}

interface ZiralniRacuniProps {
  javiStatusPina?: (status: EsirStatus) => void;
}

export function ZiralniRacuni({ javiStatusPina }: ZiralniRacuniProps = {}) {
  const { openPrint, printDirectly, selectedPrinter } = usePrint();
  const [partneri, setPartneri] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [odabraniPartner, setOdabraniPartner] = useState<Partner | null>(null);
  // Poslovna jedinica (izdvojena lokacija) izabranog partnera koja se štampa na
  // računu — auto-izabrana ako partner ima samo jednu, inače operater bira kroz
  // pokaziModalPoslovnaJedinica.
  const [odabranaPoslovnaJedinica, setOdabranaPoslovnaJedinica] =
    useState<DodatnaLokacija | null>(null);
  const [pokaziModalPoslovnaJedinica, setPokazuiModalPoslovnaJedinica] =
    useState(false);
  const [dogovoreneCijene, setDogovoreneCijene] = useState<DogovorenaCijena[]>(
    [],
  );

  const [pretraga, setPretraga] = useState("");
  const [pokaziDropdown, setPokazuiDropdown] = useState(false);
  const [pokaziModal, setPokazuiModal] = useState(false);
  const [pretragaModal, setPretragaModal] = useState("");

  const [artikli, setArtikli] = useState<Artikal[]>([]);
  const [grupe, setGrupe] = useState<ArtikalGrupa[]>([]);
  const [loadingArtikli, setLoadingArtikli] = useState(true);
  const [pretragaArtikala, setPretragaArtikala] = useState("");
  const [odabranaGrupa, setOdabranaGrupa] = useState<string | null>(null);
  const [filterArtikala, setFilterArtikala] = useState<
    "svi" | "naStanju" | "dogovoreni" | "rabati"
  >("naStanju");
  const [nivelacijeAktivne, setNivelacijeAktivne] = useState<
    NivelacijaAktivna[]
  >([]);
  const [radniNalogProizvoda, setRadniNalogProizvoda] = useState<
    ProizvodRadniNalog[]
  >([]);
  const [istorijaRacuna, setIstorijaRacuna] = useState<RacunIstorija[]>([]);
  const [loadingIstorijaRacuna, setLoadingIstorijaRacuna] = useState(false);
  const [pokaziModalStavkiRacuna, setPokazuiModalStavkiRacuna] =
    useState(false);
  const [odabraniRacunIstorija, setOdabraniRacunIstorija] =
    useState<RacunIstorija | null>(null);
  const [stavkeIstorijeRacuna, setStavkeIstorijeRacuna] = useState<
    StavkaIstorijeRacuna[]
  >([]);
  const [loadingStavkeIstorijeRacuna, setLoadingStavkeIstorijeRacuna] =
    useState(false);
  const [napomena, setNapomena] = useState("");
  const [tereni, setTereni] = useState<Teren[]>([]);
  const [loadingTereni, setLoadingTereni] = useState(true);
  const [odabraniTeren, setOdabraniTeren] = useState<Teren | null>(null);
  const [pokaziDropdownTeren, setPokazuiDropdownTeren] = useState(false);

  const [statusKase, setStatusKase] = useState<
    "provjera" | "dostupna" | "nedostupna"
  >("provjera");

  const [podgrupeRacuna, setPodgrupeRacuna] = useState<RacunPodgrupa[]>([]);
  const [loadingPodgrupeRacuna, setLoadingPodgrupeRacuna] = useState(true);
  const [odabranaPodgrupa, setOdabranaPodgrupa] =
    useState<RacunPodgrupa | null>(null);
  // Podgrupa koju je operater izabrao ali čeka potvrdu (kad ne obračunava PDV —
  // promjena briše sve trenutno uneseno, pa se prvo pita).
  const [podgrupaZaPotvrdu, setPodgrupaZaPotvrdu] =
    useState<RacunPodgrupa | null>(null);
  // Potvrda prije čuvanja kad izabrana podgrupa ne obračunava PDV — pamti da li
  // je operater kliknuo "Sačuvaj i štampaj" (true) ili "Samo sačuvaj" (false).
  const [pokaziPotvrduBezPdv, setPokazuiPotvrduBezPdv] = useState(false);
  const [stampajNakonPotvrde, setStampajNakonPotvrde] = useState(false);
  // Datum do kada račun treba biti plaćen — podrazumijevano se računa iz
  // partnerovog broja dana dogovorene valute (odabraniPartner.dogovorena_valuta),
  // ali korisnik ga može ručno promijeniti.
  const [datumValute, setDatumValute] = useState("");

  const [pokaziModalNarudzbe, setPokazuiModalNarudzbe] = useState(false);
  const [loadingNarudzbe, setLoadingNarudzbe] = useState(false);
  const [zavrseneNarudzbe, setZavrseneNarudzbe] = useState<
    NarudzbaZavrsenaKupac[]
  >([]);
  const [odabraniKupacNarudzbe, setOdabraniKupacNarudzbe] =
    useState<NarudzbaZavrsenaKupac | null>(null);
  const [pendingUvozNarudzbe, setPendingUvozNarudzbe] =
    useState<NarudzbaZavrsenaKupac | null>(null);
  // Napomena(e) koje je komercijalista upisao na terenu za uvezenu narudžbu —
  // prikazuje se operateru u modalu izbora poslovne jedinice jer taj tekst nije
  // uvijek pouzdan (slobodan unos), pa operater sam bira tačnu poslovnu jedinicu.
  const [napomenaUvezeneNarudzbe, setNapomenaUvezeneNarudzbe] = useState<
    string | null
  >(null);
  // Šifre tabele (tmp_pregled_narucenig_proizvoda) uvezenog kupca — spremne da se
  // kasnije pošalju proceduri koja ažurira polje "stampano" nakon čuvanja računa.
  const [sifreTabeleZaStampano, setSifreTabeleZaStampano] = useState<
    { sifra_tabele: number }[]
  >([]);

  const [stavke, setStavke] = useState<StavkaRacuna[]>([]);
  const [stampajDirektno, setStampajDirektno] = useState(false);
  // Da li ESIR uređaj treba sam odštampati fiskalni isječak (parametar "print"
  // u zahtjevu ka ESIR-u) — ne utiče na A4/A5 štampu iz aplikacije, samo na
  // uređaj. Podrazumijevano isključeno — QR kod na sopstvenoj štampi je zakonski
  // dovoljan, fiskalni isječak je samo opcionalan.
  const [stampajFiskalniIsjecak, setStampajFiskalniIsjecak] = useState(false);
  const [spremanjeLoading, setSpremanjeLoading] = useState(false);
  const [spremanjeGreska, setSpremanjeGreska] = useState<string | null>(null);
  // Popunjava se kad erp.racuni_unos odbije unos jer za neku stavku nema
  // dovoljno robe na stanju — prikazuje se kao poseban modal (umjesto generičke
  // greške), sa nazivom/JM proizvoda uparenim iz artikli/stavke.
  const [greskaNedovoljnogStanja, setGreskaNedovoljnogStanja] = useState<
    StavkaNedovoljnoStanje[] | null
  >(null);
  // Upozorenje kad je fiskalizacija uspjela ali uređaj javlja sporedan problem
  // (npr. printer nije odštampao paragon) — nije greška, samo obavještenje.
  const [spremanjeUpozorenje, setSpremanjeUpozorenje] = useState<string | null>(
    null,
  );
  // Broj fiskalnog računa (br_fiskalnog) nakon uspješne fiskalizacije zadnjeg
  // sačuvanog računa — prikazuje se ispod dugmadi Sačuvaj/Sačuvaj i štampaj.
  const [posljednjiBrojFiskalnog, setPosljednjiBrojFiskalnog] = useState<
    string | null
  >(null);
  // Poruka kad upis dogovorenih (ručno promijenjenih VPC1) cijena ne uspije —
  // ne obara već potvrđeno čuvanje računa, samo operater mora da potvrdi da je
  // vidio da te cijene NISU zapamćene kao dogovorene.
  const [dogovorenaCijenaGreska, setDogovorenaCijenaGreska] = useState<
    string | null
  >(null);
  // Pitanje pri potvrdi stavke sa ručno sniženim VPC1 — trajni rabat za kupca
  // ili samo za ovaj račun.
  const [pitanjeRabata, setPitanjeRabata] = useState<{
    naziv: string;
    vpc: number;
    vpc1: number;
    rabat: number;
  } | null>(null);
  // Provjera cijena i rabata prije čuvanja računa (ručni unos i uvoz sa terena).
  const [provjeraCijena, setProvjeraCijena] = useState<{
    stampaj: boolean;
  } | null>(null);
  // Rabati izabranog partnera iz nove tabele (filter "Rabati" u listi artikala).
  const [rabatiPartnera, setRabatiPartnera] = useState<DogovoreniRabat[]>([]);
  // Modal za izmjenu/gašenje rabata — desni klik na artikal uz filter "Rabati".
  const [rabatZaIzmjenu, setRabatZaIzmjenu] = useState<{
    artikal: Artikal;
    rabat: string;
    aktivno: boolean;
  } | null>(null);
  const [rabatCuvanje, setRabatCuvanje] = useState(false);
  // Stavke ranijih računa izabranog partnera (filter "Istorija").
  const [istorijaStavke, setIstorijaStavke] = useState<IstorijaStavka[]>([]);
  // Za kojeg partnera su rabati učitani — uvoz sa terena čeka da stignu.
  const [rabatiUcitaniZa, setRabatiUcitaniZa] = useState<number | null>(null);
  const [uvozRazlikeRabata, setUvozRazlikeRabata] = useState<
    UvozRazlikaRabata[]
  >([]);
  const [rabatGreska, setRabatGreska] = useState<string | null>(null);
  // Upozorenje nakon uvoza sa terena — proizvodi kod kojih se predložena
  // "tražena cijena" (prijedlog komercijaliste) razlikuje od cijene koja je
  // stvarno stavljena na račun (dogovorena ili kataloški VPC). Samo informativno,
  // operater sam odlučuje da li će ručno promijeniti cijenu.
  const [trazeneCijenePoruka, setTrazeneCijenePoruka] = useState<string | null>(
    null,
  );
  // Obavještenje u modalu na sredini ekrana (nedovoljno stanje, zabrana prelaza
  // na podgrupu usluga) — umjesto browser alert-a.
  const [obavjestenje, setObavjestenje] = useState<{
    naslov: string;
    poruka: string;
    lista?: string[];
  } | null>(null);
  // Poruke za potvrdu kad ručno unesena cijena ide ispod nabavne — operater bira
  // da li je ipak unosi ili se vraća na unos.
  const [potvrdaIspodNabavne, setPotvrdaIspodNabavne] = useState<
    string[] | null
  >(null);
  // Stavke iz uvoza sa terena čija cijena ide ispod nabavne — operater za svaku
  // bira da li je unosi takvu ili je ispravlja.
  const [uvozIspodNabavne, setUvozIspodNabavne] = useState<UvozIspodNabavne[]>(
    [],
  );
  // Koraci čuvanja računa — prikazuju se kao status-bar preko liste stavki dok
  // traje handleSacuvajRacun, da operater vidi u kojoj je fazi (0 = neaktivno).
  const [korakCuvanja, setKorakCuvanja] = useState(0);
  const [artikalZaUnos, setArtikalZaUnos] = useState<Artikal | null>(null);
  const [kolicina, setKolicina] = useState("");
  const [vpc1, setVpc1] = useState("");
  const [rab1, setRab1] = useState("");
  const [vpc2, setVpc2] = useState("");
  const [rab2, setRab2] = useState("");
  const [vpc3, setVpc3] = useState("");
  const [rab3, setRab3] = useState("");
  // Osnovni VPC koji operater sam unosi za usluge (vrsta_proizvoda 3) na računu
  // usluga (podgrupe 20–30) — kataloški VPC im zna biti 0. Inače se ne koristi.
  const [vpcRucni, setVpcRucni] = useState("");
  // Šifra proizvoda stavke koja se trenutno mijenja (preko modala) — null znači da se
  // dodaje nova stavka; kad je postavljena, potvrda zamjenjuje (ne sabira) postojeći unos.
  const [urejivanjeSifra, setUrejivanjeSifra] = useState<string | null>(null);
  const [artikalZaNivelisanje, setArtikalZaNivelisanje] =
    useState<Artikal | null>(null);
  const [artikalZaCijenu, setArtikalZaCijenu] = useState<Artikal | null>(null);
  const [novaVpc, setNovaVpc] = useState("");
  const [novaMpc, setNovaMpc] = useState("");
  const [nivelacijaLoading, setNivelacijaLoading] = useState(false);
  const [nivelacijaGreska, setNivelacijaGreska] = useState<string | null>(null);

  const searchRef = useRef<HTMLDivElement>(null);
  const terenRef = useRef<HTMLDivElement>(null);
  const datumValuteRef = useRef<HTMLInputElement>(null);

  // Onemogućava nativno "drag & drop" prevlačenje označenog teksta iz jedne
  // kolone/polja u drugo (npr. iz VPC1 u Rabat 2) — browser to dozvoljava
  // po defaultu, a u ovoj formi otvara vrata nehotičnom prepisivanju cijena/
  // rabata. Ne dira normalnu selekciju teksta niti Ctrl+C/Ctrl+V.
  // Na document nivou (capture faza) jer se dio modala renderuje kroz
  // ReactDOM.createPortal (van glavnog DOM stabla ove forme), a mora ostati
  // aktivno samo dok je ovaj ekran otvoren.
  useEffect(() => {
    const blokirajPrevlacenjeTeksta = (e: DragEvent) => {
      e.preventDefault();
    };
    document.addEventListener("dragstart", blokirajPrevlacenjeTeksta, true);
    document.addEventListener("drop", blokirajPrevlacenjeTeksta, true);
    return () => {
      document.removeEventListener(
        "dragstart",
        blokirajPrevlacenjeTeksta,
        true,
      );
      document.removeEventListener("drop", blokirajPrevlacenjeTeksta, true);
    };
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [partneriRes, drzaveRes] = await Promise.all([
          fetch(`${API_URL}/api/partneri/lista-sve`, {
            credentials: "include",
          }),
          fetch(`${API_URL}/api/partneri/drzave`, { credentials: "include" }),
        ]);
        if (!partneriRes.ok) return;
        const partneriData = await partneriRes.json();

        // Partnerova država stiže kao slobodan tekst (npr. "BiH") — prevodi se u
        // šifru preko ove liste, isti princip kao u PartneriPregled.tsx.
        const sifraDrzaveMap = new Map<string, number>();
        if (drzaveRes.ok) {
          const drzaveData = await drzaveRes.json();
          (drzaveData.data ?? []).forEach((d: DrzavaApi) => {
            sifraDrzaveMap.set(d.naziv_drzave, d.sifra_drzave);
          });
        }

        const lista: Partner[] = ((partneriData.data ?? []) as PartnerListaSveRow[])
          .filter((p) => p.partner_id !== 300)
          .map((p) => ({
            sifra_partnera: p.partner_id,
            naziv_partnera: p.naziv,
            jib: p.jib ?? "",
            pib: p.pib ?? "",
            adresa_partnera: p.adresa ?? "",
            naziv_grada: p.grad ?? "",
            ptt: p.postanski_broj ?? "",
            sifra_drzave: p.drzava ? (sifraDrzaveMap.get(p.drzava) ?? 0) : 0,
            naziv_drzave: p.drzava ?? "",
            dogovorena_valuta: String(p.valuta_placanja ?? ""),
            pripada_radniku: p.pripada_radniku ?? 0,
            naziv_radnika: p.naziv_radnika ?? "",
            broj_poslovnica: Number(p.broj_poslovnica) || 0,
          }));
        setPartneri(lista);
      } finally {
        setLoading(false);
      }
    };
    void fetchData();

    // Odvojeno od gornjeg (ne blokira prikaz forme/liste partnera) — procedura
    // koja vraća dogovorene cijene zna biti spora, a ovaj podatak je potreban tek
    // kad operater doda artikal na račun, ne za sam prikaz forme.
    const fetchDogovoreneCijene = async () => {
      try {
        const res = await fetch(
          `${API_URL}/api/partneri/dogovorene-cijene-osnovno`,
          { credentials: "include" },
        );
        if (!res.ok) return;
        const data = await res.json();
        setDogovoreneCijene(data.data ?? []);
      } catch {
        // Best-effort — bez dogovorenih cijena se i dalje normalno unosi račun.
      }
    };
    void fetchDogovoreneCijene();
  }, []);

  // Kad se izabere (ili promijeni) partner, datum valute se podrazumijevano računa
  // kao danas + partnerov broj dana dogovorene valute — korisnik ga poslije može
  // ručno prepisati preko date inputa.
  useEffect(() => {
    if (!odabraniPartner) {
      setDatumValute("");
      return;
    }
    const daniValute = Number(odabraniPartner.dogovorena_valuta) || 0;
    const d = new Date();
    d.setDate(d.getDate() + daniValute);
    const pad = (n: number) => String(n).padStart(2, "0");
    setDatumValute(
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    );
  }, [odabraniPartner]);

  useEffect(() => {
    if (!odabraniPartner) {
      setIstorijaRacuna([]);
      return;
    }
    let cancelled = false;
    setLoadingIstorijaRacuna(true);
    fetch(
      `${API_URL}/api/racuni/istorija?sifraPartnera=${odabraniPartner.sifra_partnera}`,
      { credentials: "include" },
    )
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (!cancelled) setIstorijaRacuna(d.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setIstorijaRacuna([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingIstorijaRacuna(false);
      });
    return () => {
      cancelled = true;
    };
  }, [odabraniPartner]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node))
        setPokazuiDropdown(false);
      if (terenRef.current && !terenRef.current.contains(e.target as Node))
        setPokazuiDropdownTeren(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const dropdownRezultati = useMemo(() => {
    if (pretraga.length < 1) return [];
    const q = pretraga.toLowerCase();
    return partneri
      .filter(
        (p) =>
          p.naziv_partnera.toLowerCase().includes(q) ||
          String(p.sifra_partnera).includes(q) ||
          (p.jib && p.jib.toLowerCase().includes(q)),
      )
      .slice(0, 10);
  }, [partneri, pretraga]);

  const modalRezultati = useMemo(() => {
    const q = pretragaModal.toLowerCase();
    return partneri
      .filter((p) => p.naziv_partnera.toLowerCase().includes(q))
      .sort((a, b) => a.naziv_partnera.localeCompare(b.naziv_partnera, "bs"));
  }, [partneri, pretragaModal]);

  useEffect(() => {
    const fetchTereni = async () => {
      try {
        const res = await fetch(`${API_URL}/api/teren/terena-po-danima`, {
          credentials: "include",
        });
        if (res.ok) {
          const d = await res.json();
          const lista: Teren[] = d.data ?? [];
          setTereni(
            [...lista].sort(
              (a, b) =>
                new Date(a.datum_dostave ?? 0).getTime() -
                new Date(b.datum_dostave ?? 0).getTime(),
            ),
          );
        }
      } finally {
        setLoadingTereni(false);
      }
    };
    void fetchTereni();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const provjeriKasu = async () => {
      setStatusKase("provjera");
      try {
        const status = await preuzmiStatusEsira("ziralni");
        if (!cancelled) setStatusKase("dostupna");
        javiStatusPina?.(status);
      } catch {
        if (!cancelled) setStatusKase("nedostupna");
      }
    };
    void provjeriKasu();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const fetchPodgrupeRacuna = async () => {
      try {
        const res = await fetch(`${API_URL}/api/racuni/podgrupe`, {
          credentials: "include",
        });
        if (res.ok) {
          const d = await res.json();
          // Podgrupe 50 i 51 se ne koriste na žiralnom računu.
          const lista: RacunPodgrupa[] = (
            (d.data ?? []) as RacunPodgrupa[]
          ).filter((p) => ![50, 51].includes(Number(p.sifra_podgrupe)));
          setPodgrupeRacuna(lista);
          const podrazumijevana = lista.find(
            (p) => Number(p.sifra_podgrupe) === 10,
          );
          if (podrazumijevana) setOdabranaPodgrupa(podrazumijevana);
        }
      } finally {
        setLoadingPodgrupeRacuna(false);
      }
    };
    void fetchPodgrupeRacuna();
  }, []);

  const fetchNivelacijeAktivne = async () => {
    try {
      const res = await fetch(`${API_URL}/api/nivelacije/aktivne`, {
        credentials: "include",
      });
      if (res.ok) {
        const d = await res.json();
        setNivelacijeAktivne(d.data ?? []);
      }
    } catch {
      // ignoriši grešku — bedž je samo dodatna informacija
    }
  };

  const fetchRadniNalogProizvoda = async () => {
    try {
      const res = await fetch(`${API_URL}/api/racuni/proizvodi-radni-nalog`, {
        credentials: "include",
      });
      if (res.ok) {
        const d = await res.json();
        setRadniNalogProizvoda(d.data ?? []);
      }
    } catch {
      // ignoriši grešku — ako lista ne stigne, nabavna_cijena_proizvoda pada
      // na 0 za sve stavke (vidi radniNalogMap/pripremiRacunZaUnos).
    }
  };

  useEffect(() => {
    const fetchArtikli = async () => {
      try {
        const [artikliRes, grupeRes] = await Promise.all([
          fetch(`${API_URL}/api/artikli`, { credentials: "include" }),
          fetch(`${API_URL}/api/artikli/grupe`, { credentials: "include" }),
        ]);
        if (artikliRes.ok) {
          const d = await artikliRes.json();
          setArtikli(d.data ?? []);
        }
        if (grupeRes.ok) {
          const d = await grupeRes.json();
          setGrupe(d.data ?? []);
        }
        void fetchNivelacijeAktivne();
        void fetchRadniNalogProizvoda();
      } finally {
        setLoadingArtikli(false);
      }
    };
    void fetchArtikli();
  }, []);

  const nivelacijeMap = useMemo(
    () => new Map(nivelacijeAktivne.map((n) => [String(n.sifra_proizvoda), n])),
    [nivelacijeAktivne],
  );

  // sifra_proizvoda -> proizvodna_cijena (iz radnog naloga) — koristi se u
  // pripremiRacunZaUnos za nabavna_cijena_proizvoda umjesto kataloške nabavne
  // cijene, kad god je proizvod prisutan u ovoj listi.
  const radniNalogMap = useMemo(
    () =>
      new Map(
        radniNalogProizvoda.map((r) => [
          Number(r.sifra_proizvoda),
          Number(r.proizvodna_cijena) || 0,
        ]),
      ),
    [radniNalogProizvoda],
  );

  // Ključ "partner_proizvod" -> dogovorena cijena, za brzo uparivanje pri dodavanju
  // artikla na račun (samo za žiralne račune).
  const dogovoreneCijeneMap = useMemo(
    () =>
      new Map(
        dogovoreneCijene.map((d) => [
          `${String(d.partner_id)}_${String(d.proizvod_id)}`,
          d,
        ]),
      ),
    [dogovoreneCijene],
  );

  // Cijena po dogovorenom rabatu: VPC umanjen za rabat, na 2 decimale.
  const cijenaPoRabatu = (vpc: number, rabat: number) =>
    Math.round(vpc * (1 - rabat / 100) * 100) / 100;

  // Da li VPC1 već unesene stavke (u korpi) odgovara cijeni po dogovorenom
  // rabatu ovog partnera (nova tabela) — za crveno obilježavanje u pregledu
  // stavki, isto kao u modalu za dodavanje/izmjenu.
  const jeDogovorenaCijenaZaStavku = (s: StavkaRacuna): boolean => {
    if (!odabraniPartner) return false;
    const r = rabatPoArtiklu.get(String(s.sifra_proizvoda));
    if (r == null) return false;
    return Math.abs(s.vpc1 - cijenaPoRabatu(s.vpc, r)) < 0.005;
  };

  const rezimUsluga = jePodgrupaUsluga(odabranaPodgrupa);

  // Ručni unos osnovnog VPC-a — samo za usluge (vrsta_proizvoda 3) na računu
  // usluga; ostali artikli uvijek idu po kataloškom VPC-u.
  const jeRucniVpc = (a: Artikal) =>
    rezimUsluga && Number(a.vrsta_proizvoda) === 3;

  // Prelaz na podgrupu usluga nije dozvoljen dok su na računu artikli koji nisu
  // usluge — operater ih prvo mora obrisati. Vraća true kad je promjena dozvoljena.
  const dozvoljenPrelazNaPodgrupu = (podgrupa: RacunPodgrupa | null) => {
    if (!jePodgrupaUsluga(podgrupa)) return true;
    const nisuUsluge = stavke.filter((s) => {
      const a = artikli.find(
        (x) => String(x.sifra_proizvoda) === s.sifra_proizvoda,
      );
      return Number(a?.vrsta_proizvoda) !== 3;
    });
    if (nisuUsluge.length === 0) return true;
    setObavjestenje({
      naslov: "Podgrupa se ne može promijeniti",
      poruka:
        "Na računu su artikli koji nisu usluge. Prvo ih obrišite, pa onda promijenite podgrupu u račun usluga.",
      lista: nisuUsluge.map((s) => s.naziv_proizvoda),
    });
    return false;
  };

  // Istorija po artiklu za izabranog partnera — zadnja kupovina (datum, cijena,
  // rabat) i ukupno (količina, broj računa). Filter "Istorija" u listi artikala.
  const istorijaPoArtiklu = useMemo(() => {
    const mapa = new Map<string, IstorijaArtikla>();
    const racuniPoArtiklu = new Map<string, Set<number>>();
    for (const st of istorijaStavke) {
      const kljuc = String(st.sifra_proizvoda);
      const datum = String(st.datum_racuna ?? "");
      const sifraRacuna = Number(st.sifra_racuna) || 0;
      const kol = Number(st.kolicina) || 0;
      const racuni = racuniPoArtiklu.get(kljuc) ?? new Set<number>();
      racuni.add(sifraRacuna);
      racuniPoArtiklu.set(kljuc, racuni);
      const postojeci = mapa.get(kljuc);
      const noviji =
        !postojeci ||
        datum > postojeci.zadnjiDatum ||
        (datum === postojeci.zadnjiDatum &&
          sifraRacuna > postojeci.zadnjaSifraRacuna);
      mapa.set(kljuc, {
        zadnjiDatum: noviji ? datum : postojeci!.zadnjiDatum,
        zadnjaSifraRacuna: noviji ? sifraRacuna : postojeci!.zadnjaSifraRacuna,
        zadnjaCijena: noviji ? Number(st.VPC) || 0 : postojeci!.zadnjaCijena,
        zadnjiRabat: noviji
          ? Number(st.rabat_proc) || 0
          : postojeci!.zadnjiRabat,
        ukupnaKolicina: (postojeci?.ukupnaKolicina ?? 0) + kol,
        brojRacuna: racuni.size,
      });
    }
    return mapa;
  }, [istorijaStavke]);

  // Šifre artikala koje je izabrani partner ranije uzimao — filter "Istorija".
  const dogovoreniArtikliPartnera = useMemo(
    () => new Set(istorijaPoArtiklu.keys()),
    [istorijaPoArtiklu],
  );

  const imaDogovorenihArtikala = useMemo(
    () =>
      artikli.some((a) =>
        dogovoreniArtikliPartnera.has(String(a.sifra_proizvoda)),
      ),
    [artikli, dogovoreniArtikliPartnera],
  );

  // Rabati izabranog partnera (erp.partneri_dogovoreni_rabati) — učitavaju se
  // pri svakom izboru partnera. Best-effort: bez njih filter "Rabati" je prazan.
  const sifraOdabranogPartnera = odabraniPartner?.sifra_partnera ?? null;
  useEffect(() => {
    setRabatiPartnera([]);
    setRabatiUcitaniZa(null);
    if (sifraOdabranogPartnera == null) return;
    let otkazano = false;
    (async () => {
      try {
        const res = await fetch(
          `${API_URL}/api/racuni/dogovoreni-rabati?partner_id=${encodeURIComponent(
            String(sifraOdabranogPartnera),
          )}`,
          { credentials: "include" },
        );
        const json = await res.json().catch(() => null);
        if (!otkazano && res.ok && json?.success) {
          setRabatiPartnera(json.data ?? []);
        }
      } catch {
        // ignorisano — vidi komentar iznad
      }
      if (!otkazano) setRabatiUcitaniZa(Number(sifraOdabranogPartnera));
    })();
    return () => {
      otkazano = true;
    };
  }, [sifraOdabranogPartnera]);

  // Stavke ranijih računa partnera — učitavaju se pri svakom izboru partnera.
  // Best-effort: bez njih je filter "Istorija" prazan.
  useEffect(() => {
    setIstorijaStavke([]);
    if (sifraOdabranogPartnera == null) return;
    let otkazano = false;
    fetch(
      `${API_URL}/api/racuni/istorija-artikli?partner_id=${encodeURIComponent(
        String(sifraOdabranogPartnera),
      )}`,
      { credentials: "include" },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!otkazano && json?.success) setIstorijaStavke(json.data ?? []);
      })
      .catch(() => {});
    return () => {
      otkazano = true;
    };
  }, [sifraOdabranogPartnera]);

  // Šifre artikala sa aktivnim rabatom za izabranog partnera — filter "Rabati".
  const rabatiArtikliPartnera = useMemo(
    () =>
      new Set(
        rabatiPartnera
          .filter((r) => Number(r.aktivno) === 1 && Number(r.rabat_1_proc) > 0)
          .map((r) => String(r.proizvod_id)),
      ),
    [rabatiPartnera],
  );

  // proizvod_id -> rabat % (samo aktivni) — prikaz u koloni "Rabat" liste artikala.
  const rabatPoArtiklu = useMemo(
    () =>
      new Map(
        rabatiPartnera
          .filter((r) => Number(r.aktivno) === 1 && Number(r.rabat_1_proc) > 0)
          .map((r) => [String(r.proizvod_id), Number(r.rabat_1_proc)]),
      ),
    [rabatiPartnera],
  );

  const imaRabatArtikala = useMemo(
    () =>
      artikli.some((a) => rabatiArtikliPartnera.has(String(a.sifra_proizvoda))),
    [artikli, rabatiArtikliPartnera],
  );

  const imaRabatNaStanju = useMemo(
    () =>
      artikli.some(
        (a) =>
          rabatiArtikliPartnera.has(String(a.sifra_proizvoda)) &&
          Number(a.kolicina_proizvoda) > 0,
      ),
    [artikli, rabatiArtikliPartnera],
  );

  // Pri izboru partnera lista automatski prelazi na "Rabati" ako partner ima
  // artikala sa dogovorenim rabatom na stanju; inače se sa filtera "Rabati" /
  // "Dogovoreni" vraća na podrazumijevani. imaRabatNaStanju je u zavisnostima
  // jer rabati i artikli mogu stići tek nakon izbora partnera. Operater poslije
  // može ručno promijeniti filter.
  useEffect(() => {
    if (imaRabatNaStanju) {
      setFilterArtikala("rabati");
      setOdabranaGrupa(null);
      setPretragaArtikala("");
    } else {
      setFilterArtikala((f) =>
        f === "dogovoreni" || f === "rabati" ? "naStanju" : f,
      );
    }
  }, [sifraOdabranogPartnera, imaRabatNaStanju]);

  // Kolona "Rabat" u listi artikala prikazuje se samo uz filter "Rabati".
  const prikaziRabat = filterArtikala === "rabati" && !rezimUsluga;
  // Kolone zadnje kupovine prikazuju se samo uz filter "Istorija".
  const prikaziIstoriju = filterArtikala === "dogovoreni" && !rezimUsluga;

  const filtriranihArtikli = useMemo(() => {
    const q = pretragaArtikala.toLowerCase().trim();
    return artikli.filter((a) => {
      const matchGrupa =
        odabranaGrupa === null || a.grupa_proizvoda === odabranaGrupa;
      const matchQ =
        !q ||
        a.naziv_proizvoda.toLowerCase().includes(q) ||
        String(a.sifra_proizvoda).includes(q);
      const matchFilter = rezimUsluga
        ? Number(a.vrsta_proizvoda) === 3
        : filterArtikala === "svi" ||
          (filterArtikala === "naStanju"
            ? Number(a.kolicina_proizvoda) > 0
            : filterArtikala === "rabati"
              ? rabatiArtikliPartnera.has(String(a.sifra_proizvoda))
              : dogovoreniArtikliPartnera.has(String(a.sifra_proizvoda)));
      return matchGrupa && matchQ && matchFilter;
    });
  }, [
    artikli,
    pretragaArtikala,
    odabranaGrupa,
    filterArtikala,
    dogovoreniArtikliPartnera,
    rabatiArtikliPartnera,
    rezimUsluga,
  ]);

  // Poslovnice (poslovne jedinice) jednog partnera — erp.partneri_lista_poslovnice
  // prima partner_id kao parametar, pa se zove tek kad je partner izabran (ne za
  // svih ~2000 partnera unaprijed). Mapira na DodatnaLokacija oblik koji već
  // koristi ostatak forme/print-a (naziv_lokacije/adresa_lokacije/JIB...).
  const dohvatiPoslovniceZaPartnera = async (
    partnerId: number,
  ): Promise<DodatnaLokacija[]> => {
    try {
      const res = await fetch(
        `${API_URL}/api/partneri/${partnerId}/poslovnice`,
        { credentials: "include" },
      );
      if (!res.ok) return [];
      const d = await res.json();
      return ((d.data ?? []) as PoslovnicaApi[]).map((l) => ({
        sifra: l.poslovnica_id,
        sifra_partnera: l.partner_id,
        naziv_lokacije: l.naziv ?? undefined,
        adresa_lokacije: l.adresa ?? undefined,
        naziv_grada: l.grad ?? undefined,
        JIB: l.jib ?? undefined,
      }));
    } catch {
      return [];
    }
  };

  // Postavlja izabranog partnera i rješava poslovnu jedinicu: nijedna → prazno,
  // jedna ili više → UVIJEK se traži izbor operatera kroz modal (partner sam po
  // sebi podrazumijeva glavni objekat, poslovna jedinica je dodatak — operater
  // je mora eksplicitno izabrati, čak i kad postoji samo jedna, nikad se ne
  // pretpostavlja automatski). Isto važi i za ručan unos i za uvoz sa terena.
  // Uz to, kad još nema unesenih stavki, podgrupa računa se automatski usklađuje
  // sa partnerovom državom (sifra_drzave !== BiH → "Izvoz", bez PDV) — vidi
  // primeniPodgrupuPremaDrzavi. Ako stavke već postoje, podgrupa se ne dira
  // (promjena bi obrisala unos — operater to radi ručno preko padajućeg menija,
  // koji traži potvrdu).
  // opcije.forsirajIzborLokacije — kad se partner postavlja kroz uvoz narudžbe,
  // podatak o lokaciji sa terena postoji samo kao slobodan tekst u napomeni
  // komercijaliste (nepouzdan) i prikazuje se u modalu kao pomoć operateru.
  const primeniOdabirPartnera = async (
    p: Partner,
    opcije?: { forsirajIzborLokacije?: boolean },
  ) => {
    const lokacije =
      p.broj_poslovnica > 0 ? await dohvatiPoslovniceZaPartnera(p.sifra_partnera) : [];
    const partnerSaLokacijama: Partner = { ...p, dodatne_lokacije: lokacije };
    setOdabraniPartner(partnerSaLokacijama);
    if (!opcije?.forsirajIzborLokacije) {
      // Ručan izbor partnera (pretraga) — eventualna napomena od prethodno
      // uvezene narudžbe više nije relevantna za ovog partnera.
      setNapomenaUvezeneNarudzbe(null);
    }
    setOdabranaPoslovnaJedinica(null);
    setPokazuiModalPoslovnaJedinica(lokacije.length > 0);

    if (stavke.length === 0) {
      const ciljnaSifraPodgrupe =
        Number(p.sifra_drzave) === SIFRA_DRZAVE_BIH
          ? SIFRA_PODGRUPE_DOMACI
          : SIFRA_PODGRUPE_IZVOZ;
      const ciljnaPodgrupa = podgrupeRacuna.find(
        (pod) => Number(pod.sifra_podgrupe) === ciljnaSifraPodgrupe,
      );
      if (ciljnaPodgrupa) setOdabranaPodgrupa(ciljnaPodgrupa);
    }
  };

  const handleOdabir = (p: Partner) => {
    void primeniOdabirPartnera(p);
    setPretraga("");
    setPokazuiDropdown(false);
  };

  // Rabat (%) ako je VPC1 ručno snižen ispod kataloškog VPC-a i nije jednak
  // cijeni po postojećem dogovorenom rabatu kupca; inače null.
  const rucniRabatZa = (
    sifraProizvoda: string,
    vpc: number,
    vpc1: number,
  ): number | null => {
    if (!odabraniPartner || vpc <= 0 || vpc - vpc1 < 0.005) return null;
    const r = rabatPoArtiklu.get(String(sifraProizvoda));
    if (r != null && Math.abs(vpc1 - cijenaPoRabatu(vpc, r)) < 0.005)
      return null;
    return Math.round(((vpc - vpc1) / vpc) * 10000) / 100;
  };

  // Upis rabata za stavke koje je operater pri potvrdi označio kao TRAJNE —
  // vidi erp.artikli_dogovoreni_rabati_unos. Best-effort nakon čuvanja računa.
  const upisiTrajneRabate = async (
    partnerId: number,
    oznacene: { proizvod_id: number; vpc: number; vpc1: number; rabat: number }[],
  ) => {
    try {
      const res = await fetch(`${API_URL}/api/racuni/dogovorene-cijene`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          stavke: oznacene.map((s) => ({
            partner_id: partnerId,
            proizvod_id: s.proizvod_id,
            dogovorena_cijena_vpc: s.vpc1,
            // Kataloški VPC — rabat se računa u bazi iz (vpc, VPC1).
            vpc: s.vpc,
          })),
        }),
      });
      if (!res.ok) {
        const greskaJson = await res.json().catch(() => null);
        throw new Error(greskaJson?.error || `HTTP ${res.status}`);
      }
      // Ako je isti partner još izabran, osvježi njegove rabate u listi.
      if (Number(odabraniPartner?.sifra_partnera) === partnerId) {
        setRabatiPartnera((lista) => {
          const nova = [...lista];
          oznacene.forEach((s) => {
            const i = nova.findIndex(
              (r) => Number(r.proizvod_id) === s.proizvod_id,
            );
            if (i >= 0) {
              nova[i] = { ...nova[i], rabat_1_proc: s.rabat, aktivno: 1 };
            } else {
              nova.push({
                partner_id: partnerId,
                proizvod_id: s.proizvod_id,
                rabat_1_proc: s.rabat,
                aktivno: 1,
              } as DogovoreniRabat);
            }
          });
          return nova;
        });
      }
    } catch (e) {
      console.error("Upis dogovorenih rabata nije uspio:", e);
      setDogovorenaCijenaGreska(
        `Račun je sačuvan, ali trajni rabati za ${oznacene.length} stavku/e nisu upisani: ${
          e instanceof Error ? e.message : "nepoznata greška"
        }`,
      );
    }
  };

  const sacuvajIzmjenuRabata = async () => {
    if (!rabatZaIzmjenu || !odabraniPartner) return;
    const rabat = Number(rabatZaIzmjenu.rabat.replace(",", "."));
    if (!Number.isFinite(rabat) || rabat <= 0 || rabat >= 100) {
      setRabatGreska("Rabat mora biti veći od 0 i manji od 100.");
      return;
    }
    const proizvodId = Number(rabatZaIzmjenu.artikal.sifra_proizvoda);
    const aktivno = rabatZaIzmjenu.aktivno ? 1 : 0;
    const rabatZaokruzen = Math.round(rabat * 100) / 100;
    setRabatCuvanje(true);
    setRabatGreska(null);
    try {
      const res = await fetch(
        `${API_URL}/api/racuni/dogovoreni-rabati/izmjena`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            partner_id: odabraniPartner.sifra_partnera,
            proizvod_id: proizvodId,
            rabat_1_proc: rabatZaokruzen,
            vpc: Number(rabatZaIzmjenu.artikal.vpc) || 0,
            aktivno,
          }),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setRabatiPartnera((lista) =>
        lista.map((r) =>
          Number(r.proizvod_id) === proizvodId
            ? { ...r, rabat_1_proc: rabatZaokruzen, aktivno }
            : r,
        ),
      );
      setRabatZaIzmjenu(null);
    } catch (e) {
      setRabatGreska(e instanceof Error ? e.message : "Greška pri čuvanju");
    } finally {
      setRabatCuvanje(false);
    }
  };

  const handleKlikArtikl = (a: Artikal) => {
    setArtikalZaUnos(a);
    setKolicina("");
    const vpcKatalog =
      typeof a.vpc === "number" ? a.vpc : parseFloat(String(a.vpc)) || 0;

    // Dogovoreni rabat ovog partnera za ovaj artikal (nova tabela) — ako
    // postoji, VPC1 = kataloški VPC umanjen za rabat, a Rabat 1 = taj rabat.
    const rabatKupca = odabraniPartner
      ? (rabatPoArtiklu.get(String(a.sifra_proizvoda)) ?? null)
      : null;
    const imaRabat = rabatKupca != null && vpcKatalog > 0;

    const pocetniVpc1 = imaRabat
      ? cijenaPoRabatu(vpcKatalog, rabatKupca as number)
      : vpcKatalog;
    const pocetniRab1 = imaRabat
      ? (rabatKupca as number).toFixed(2)
      : "0.00";

    setVpc1(pocetniVpc1.toFixed(2));
    setRab1(pocetniRab1);
    setVpc2(pocetniVpc1.toFixed(2));
    setRab2("0.00");
    setVpc3(pocetniVpc1.toFixed(2));
    setRab3("0.00");
    setVpcRucni(vpcKatalog.toFixed(2));
    setUrejivanjeSifra(null);
  };

  // Otvara modal za izmjenu već unesene stavke — popuni ga postojećim vrijednostima
  // (količina, VPC1/2/3, rabati) umjesto podrazumijevanih, tako da potvrda zamijeni
  // stavku umjesto da sabira količinu.
  const handleIzmijeniStavku = (s: StavkaRacuna) => {
    const artikal = artikli.find(
      (a) => String(a.sifra_proizvoda) === s.sifra_proizvoda,
    );
    if (!artikal) {
      alert("Artikal više nije dostupan u katalogu.");
      return;
    }
    setArtikalZaUnos(artikal);
    setKolicina(String(s.kolicina));
    setVpc1(s.vpc1.toFixed(2));
    setRab1(s.rab1.toFixed(2));
    setVpc2(s.vpc2.toFixed(2));
    setRab2(s.rab2.toFixed(2));
    setVpc3(s.vpc3.toFixed(2));
    setRab3(s.rab3.toFixed(2));
    setVpcRucni(s.vpc.toFixed(2));
    setUrejivanjeSifra(s.sifra_proizvoda);
  };

  // odlukaTrajni — odgovor operatera na pitanje "trajni ili privremeni rabat"
  // (undefined = još nije pitan).
  const handlePotvrdiStavku = (odlukaTrajni?: boolean) => {
    if (!artikalZaUnos) return;
    const kol = parseFloat(kolicina.replace(",", "."));
    if (!kol || kol <= 0) return;

    // Ne dozvoljava unos veće količine od stvarnog stanja na zalihama — ni pri
    // dodavanju nove stavke, ni pri sabiranju sa već unesenom količinom istog
    // artikla, ni pri izmjeni postojeće stavke.
    const stanjeNaZalihama = Number(artikalZaUnos.kolicina_proizvoda) || 0;
    const postojecaStavka = stavke.find(
      (s) => s.sifra_proizvoda === artikalZaUnos.sifra_proizvoda,
    );
    const ukupnaKolicinaZaProvjeru =
      postojecaStavka && urejivanjeSifra !== artikalZaUnos.sifra_proizvoda
        ? postojecaStavka.kolicina + kol
        : kol;
    // Računi usluga (podgrupe 20–30) — stanje se ne provjerava.
    if (!rezimUsluga && ukupnaKolicinaZaProvjeru > stanjeNaZalihama) {
      setObavjestenje({
        naslov: "Nema dovoljno na stanju",
        poruka: `${artikalZaUnos.naziv_proizvoda}: na stanju je ${stanjeNaZalihama} ${artikalZaUnos.jm}, a pokušavate unijeti ukupno ${ukupnaKolicinaZaProvjeru} ${artikalZaUnos.jm}.`,
      });
      return;
    }

    // Usluga na računu usluga — VPC unosi operater (vpcRucni), inače kataloški.
    const vpc = jeRucniVpc(artikalZaUnos)
      ? parseFloat(vpcRucni) || 0
      : typeof artikalZaUnos.vpc === "number"
        ? artikalZaUnos.vpc
        : parseFloat(String(artikalZaUnos.vpc)) || 0;
    const nabavnaCijena =
      typeof artikalZaUnos.nabavna_cijena === "number"
        ? artikalZaUnos.nabavna_cijena
        : parseFloat(String(artikalZaUnos.nabavna_cijena)) || 0;
    const brojVpc1 = parseFloat(vpc1) || 0;
    const brojRab1 = parseFloat(rab1) || 0;
    const brojVpc2 = parseFloat(vpc2) || 0;
    const brojRab2 = parseFloat(rab2) || 0;
    const brojVpc3 = parseFloat(vpc3) || 0;
    const brojRab3 = parseFloat(rab3) || 0;
    // Osnova — konačna cijena nakon kaskade rabata (uvijek = VPC3, jer VPC3 kaskadno
    // prati VPC2/VPC1/VPC kad neki nivo nije eksplicitno mijenjan).
    const osnova = brojVpc3;
    // Podgrupa određuje da li se PDV uopšte obračunava na ovaj račun.
    const obracunavaSePdv = odabranaPodgrupa?.obracunava_se_pdv !== 1;

    // Ručno snižen VPC1 — operater mora reći da li je rabat trajan (pamti se
    // za kupca pri čuvanju računa) ili samo za ovaj račun. Kod izmjene stavke
    // sa istom cijenom važi već data odluka.
    const rucniRabat = rucniRabatZa(
      artikalZaUnos.sifra_proizvoda,
      vpc,
      brojVpc1,
    );
    let trajniRabat: boolean | undefined = undefined;
    if (rucniRabat != null) {
      const ranijaOdluka =
        postojecaStavka &&
        Math.abs(postojecaStavka.vpc1 - brojVpc1) < 0.005 &&
        Math.abs(postojecaStavka.vpc - vpc) < 0.005
          ? postojecaStavka.trajniRabat
          : undefined;
      trajniRabat = odlukaTrajni ?? ranijaOdluka;
      if (trajniRabat === undefined) {
        setPitanjeRabata({
          naziv: artikalZaUnos.naziv_proizvoda,
          vpc,
          vpc1: brojVpc1,
          rabat: rucniRabat,
        });
        return;
      }
    }

    setStavke((prev) => {
      const idx = prev.findIndex(
        (s) => s.sifra_proizvoda === artikalZaUnos.sifra_proizvoda,
      );
      // Kod izmjene postojeće stavke, količina se zamjenjuje; kod dodavanja iste
      // šifre drugi put (bez izmjene), količine se sabiraju.
      const novaKolicina =
        idx >= 0
          ? urejivanjeSifra === artikalZaUnos.sifra_proizvoda
            ? kol
            : prev[idx].kolicina + kol
          : kol;
      const vrednost = Math.round(novaKolicina * osnova * 100) / 100;
      const pdv = obracunavaSePdv
        ? Math.round(vrednost * STOPA_PDV * 100) / 100
        : 0;
      const nova: StavkaRacuna = {
        sifra_proizvoda: artikalZaUnos.sifra_proizvoda,
        naziv_proizvoda: artikalZaUnos.naziv_proizvoda,
        jm: artikalZaUnos.jm,
        kolicina: novaKolicina,
        vpc,
        vpc1: brojVpc1,
        rab1: brojRab1,
        vpc2: brojVpc2,
        rab2: brojRab2,
        vpc3: brojVpc3,
        rab3: brojRab3,
        osnova,
        vrednost,
        pdv,
        ukupno: Math.round((vrednost + pdv) * 100) / 100,
        nabavna_cijena: nabavnaCijena,
        barkod: artikalZaUnos.barkod ?? "",
        obracunava_se_pdv: obracunavaSePdv,
        trajniRabat,
      };
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = nova;
        return updated;
      }
      return [...prev, nova];
    });
    setArtikalZaUnos(null);
    setKolicina("");
    setVpc1("");
    setRab1("");
    setVpc2("");
    setRab2("");
    setVpc3("");
    setRab3("");
    setUrejivanjeSifra(null);
  };

  // Poruke za VPC nivoe trenutno unesene u modalu koji idu ispod nabavne cijene.
  const porukeIspodNabavne = (): string[] => {
    if (!artikalZaUnos) return [];
    const nabavna = parseFloat(String(artikalZaUnos.nabavna_cijena)) || 0;
    if (nabavna <= 0) return [];
    return [
      { naziv: "VPC 1", vrijednost: vpc1 },
      { naziv: "VPC 2", vrijednost: vpc2 },
      { naziv: "VPC 3", vrijednost: vpc3 },
    ]
      .filter(
        (n) => n.vrijednost !== "" && (parseFloat(n.vrijednost) || 0) < nabavna,
      )
      .map(
        (n) =>
          `${n.naziv} (${(parseFloat(n.vrijednost) || 0).toFixed(2)} KM) je ispod nabavne cijene (${nabavna.toFixed(3)} KM)`,
      );
  };

  // Dugme "Dodaj" i Enter u polju količine — cijena ispod nabavne prvo traži
  // potvrdu operatera.
  const pokusajPotvrdiStavku = () => {
    const kol = parseFloat(kolicina.replace(",", "."));
    if (!kol || kol <= 0) return;
    const poruke = porukeIspodNabavne();
    if (poruke.length > 0) {
      setPotvrdaIspodNabavne(poruke);
      return;
    }
    handlePotvrdiStavku();
  };

  // Operater prihvata cijenu ispod nabavne iz uvoza — ista se upisuje na stavku.
  const handleUnesiUvozIspodNabavne = (r: UvozIspodNabavne) => {
    setStavke((prev) =>
      prev.map((s) => {
        if (s.sifra_proizvoda !== r.sifra_proizvoda) return s;
        const vrednost = Math.round(s.kolicina * r.cijena * 100) / 100;
        const pdv = s.obracunava_se_pdv
          ? Math.round(vrednost * STOPA_PDV * 100) / 100
          : 0;
        return {
          ...s,
          vpc1: r.cijena,
          rab1:
            s.vpc > 0
              ? Math.round(((s.vpc - r.cijena) / s.vpc) * 100 * 100) / 100
              : 0,
          vpc2: r.cijena,
          rab2: 0,
          vpc3: r.cijena,
          rab3: 0,
          osnova: r.cijena,
          vrednost,
          pdv,
          ukupno: Math.round((vrednost + pdv) * 100) / 100,
        };
      }),
    );
    setUvozIspodNabavne((prev) =>
      prev.filter((x) => x.sifra_proizvoda !== r.sifra_proizvoda),
    );
  };

  // Operater ispravlja cijenu iz uvoza — otvara se modal za izmjenu te stavke,
  // a lista preostalih se vraća kad se modal zatvori.
  const handleIspraviUvozIspodNabavne = (r: UvozIspodNabavne) => {
    const stavka = stavke.find((s) => s.sifra_proizvoda === r.sifra_proizvoda);
    setUvozIspodNabavne((prev) =>
      prev.filter((x) => x.sifra_proizvoda !== r.sifra_proizvoda),
    );
    if (stavka) handleIzmijeniStavku(stavka);
  };

  const handleUkloniStavku = (sifra: string) => {
    setStavke((prev) => prev.filter((s) => s.sifra_proizvoda !== sifra));
  };

  // Poziva se iz modala za nedovoljno stanje — uklanja stavku sa računa i iz
  // liste u modalu; kad lista ostane prazna, modal se sam zatvara.
  const handleUkloniStavkuIzGreskeStanja = (sifra: string) => {
    handleUkloniStavku(sifra);
    setGreskaNedovoljnogStanja((prev) => {
      const preostalo = (prev ?? []).filter(
        (r) => r.sifra_proizvoda !== sifra,
      );
      return preostalo.length > 0 ? preostalo : null;
    });
  };

  // Briše izabranog partnera, sve stavke, teren, napomenu i eventualne poruke
  // o čuvanju/fiskalizaciji — ne dira podgrupu (o njoj odlučuje pozivalac).
  const ocistiRacun = () => {
    setStavke([]);
    setOdabraniPartner(null);
    setOdabranaPoslovnaJedinica(null);
    setPokazuiModalPoslovnaJedinica(false);
    setNapomenaUvezeneNarudzbe(null);
    setOdabraniTeren(null);
    setNapomena("");
    setSifreTabeleZaStampano([]);
    setSpremanjeGreska(null);
    setSpremanjeUpozorenje(null);
    setPosljednjiBrojFiskalnog(null);
  };

  // Vraća cijelu formu na početno stanje (dugme "Poništi sve").
  const handlePonistiSve = () => {
    ocistiRacun();
    const podrazumijevana =
      podgrupeRacuna.find((p) => Number(p.sifra_podgrupe) === 10) ?? null;
    setOdabranaPodgrupa(podrazumijevana);
  };

  // Potvrda promjene na podgrupu koja ne obračunava PDV — briše samo stavke
  // (da ne ostanu stavke sa "starim" PDV obračunom); partner, teren i napomena
  // ostaju. Otkazivanje ostavlja podgrupu nepromijenjenu.
  const handlePotvrdiPromjenuGrupe = () => {
    if (!podgrupaZaPotvrdu) return;
    setStavke([]);
    setSifreTabeleZaStampano([]);
    setSpremanjeGreska(null);
    setSpremanjeUpozorenje(null);
    setOdabranaPodgrupa(podgrupaZaPotvrdu);
    setPodgrupaZaPotvrdu(null);
  };

  const handleOtkaziPromjenuGrupe = () => setPodgrupaZaPotvrdu(null);

  const handleSacuvajNivelaciju = async () => {
    if (!artikalZaCijenu) return;
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const staraVpc = round2(
      typeof artikalZaCijenu.vpc === "number"
        ? artikalZaCijenu.vpc
        : parseFloat(String(artikalZaCijenu.vpc)) || 0,
    );
    const novaVpcBroj = round2(parseFloat(novaVpc));
    if (!novaVpcBroj || novaVpcBroj <= 0) return;
    const kolicina = Number(artikalZaCijenu.kolicina_proizvoda) || 0;
    const nivelacijaRobe =
      Number(artikalZaCijenu.vrsta_proizvoda) === 2 ? 1 : 0;

    setNivelacijaLoading(true);
    setNivelacijaGreska(null);
    try {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const datumNivelacije = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
      const res = await fetch(`${API_URL}/api/nivelacije`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          datumNivelacije,
          ukupnoStaro: round2(kolicina * staraVpc),
          ukupnoNovo: round2(kolicina * novaVpcBroj),
          nivelacijaRobe,
          stavke: [
            {
              sifra_proizvoda: artikalZaCijenu.sifra_proizvoda,
              kolicina_proizvoda: kolicina,
              cijena_stara: staraVpc,
              cijena_nova: novaVpcBroj,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setNivelacijaGreska(json.error || "Greška pri unosu nivelacije");
        return;
      }
      const sifraNivelacije = json.data?.sifra_nivelacije;
      if (sifraNivelacije) {
        try {
          await fetch(`${API_URL}/api/nivelacije/trenutno-stanje`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              sifraProizvoda: artikalZaCijenu.sifra_proizvoda,
              vpcStvarna: staraVpc,
              vpcTrenutna: novaVpcBroj,
              sifraNivelacije,
            }),
          });
        } catch {
          // Ne blokira glavni tok - nivelacija je već uspješno sačuvana.
        }
      }
      const novaMpcBroj = parseFloat(novaMpc) || 0;
      setArtikli((prev) =>
        prev.map((a) =>
          a.sifra_proizvoda === artikalZaCijenu.sifra_proizvoda
            ? { ...a, vpc: novaVpcBroj, mpc: novaMpcBroj }
            : a,
        ),
      );
      setArtikalZaCijenu(null);
      setNovaVpc("");
      setNovaMpc("");
      void fetchNivelacijeAktivne();
    } catch {
      setNivelacijaGreska("Greška pri unosu nivelacije");
    } finally {
      setNivelacijaLoading(false);
    }
  };

  const ukupnoRacun = stavke.reduce((s, r) => s + r.ukupno, 0);

  // Kad je za partnera izabrana poslovna jedinica, njeni podaci (naziv, adresa,
  // JIB) imaju prioritet i idu na početak napomene — pošto header nema posebno
  // polje za poslovnu jedinicu, ovo je jedini način da ostane trajno zapisana
  // uz račun. Ranije unesena napomena (ako je operater nešto upisao) ide iza.
  const sastaviNapomenuSaPoslovnomJedinicom = (): string => {
    if (!odabranaPoslovnaJedinica) return napomena;
    const adresaIGrad = [
      odabranaPoslovnaJedinica.adresa_lokacije,
      odabranaPoslovnaJedinica.naziv_grada,
    ]
      .filter(Boolean)
      .join(", ");
    const blokPoslovneJedinice = [
      odabranaPoslovnaJedinica.naziv_lokacije,
      adresaIGrad || null,
      odabranaPoslovnaJedinica.JIB
        ? `JIB: ${odabranaPoslovnaJedinica.JIB}`
        : null,
    ]
      .filter(Boolean)
      .join("\n");
    return napomena
      ? `${blokPoslovneJedinice}\n\n${napomena}`
      : blokPoslovneJedinice;
  };

  // Priprema kompletnog JSON-a (header + items) za slanje kroz proceduru
  // erp.racuni_unos — vrsta_racuna "z" (žiralni), vrsta_racuna_novi 2 (VP).
  // Osnova obračuna po stavci je "osnova" (VPC nakon kaskade VPC1/VPC2/VPC3);
  // vpc (kataloški, prije rabata) ide u vpc_bez_rabata, a rabati po nivoima
  // (1/2/3) idu i procentualno (rabat_proc*) i finansijski u KM (rabat_km*).
  const pripremiRacunZaUnos = (): RacunZaUnos => {
    const items: StavkaZaUnos[] = stavke.map((s) => {
      const sifraProizvoda = Number(String(s.sifra_proizvoda).trim());
      if (!Number.isFinite(sifraProizvoda)) {
        throw new Error(
          `Neispravna šifra proizvoda za unos računa: ${s.sifra_proizvoda} (${s.naziv_proizvoda})`,
        );
      }
      return {
        sifra_proizvoda: sifraProizvoda,
        cijena_proizvoda: round3(s.nabavna_cijena),
        // Osnova + PDV (ako se PDV obračunava za ovu stavku) — koristi već
        // sačuvano s.ukupno/s.kolicina umjesto ponovnog računanja preko
        // STOPA_PDV, da vrijednost bude tačna i kad podgrupa ne obračunava PDV.
        prodajna_cijena: round2(s.ukupno / s.kolicina),
        kolicina: s.kolicina,
        rabat_proc: round2(s.rab1),
        rabat_km: round2((s.vpc - s.osnova) * s.kolicina),
        vpc: round2(s.osnova),
        vpc_bez_rabata: round2(s.vpc),
        rabat_proc_2: round2(s.rab2),
        rabat_km_2: round2((s.vpc1 - s.vpc2) * s.kolicina),
        vpc_sa_rabat_2: round2(s.vpc2),
        rabat_proc_3: round2(s.rab3),
        rabat_km_3: round2((s.vpc2 - s.vpc3) * s.kolicina),
        vpc_rabat_1: round2(s.vpc1),
        pdv_po_artiklu: round2(s.pdv),
        // Ako proizvod ima cijenu iz radnog naloga (radniNalogMap), ona ide u
        // nabavna_cijena_proizvoda umjesto kataloške nabavne cijene; ako
        // proizvoda nema u toj listi, ide 0 (cijena_proizvoda iznad se NE
        // mijenja u oba slučaja).
        nabavna_cijena_proizvoda: round3(
          radniNalogMap.get(sifraProizvoda) ?? 0,
        ),
      };
    });

    const ukupanRabatKm = round2(
      items.reduce((sum, it) => sum + it.rabat_km, 0),
    );
    const vpVrednost = round2(
      stavke.reduce((sum, s) => sum + s.osnova * s.kolicina, 0),
    );
    const vpVrednostOriginal = round2(
      stavke.reduce((sum, s) => sum + s.vpc * s.kolicina, 0),
    );
    const vp1 = round2(stavke.reduce((sum, s) => sum + s.vpc1 * s.kolicina, 0));
    const vp2 = round2(stavke.reduce((sum, s) => sum + s.vpc2 * s.kolicina, 0));

    const sada = new Date();
    const datumRacuna = formatDatumIso(sada);

    const header: RacunHeader = {
      vrsta_racuna: VRSTA_RACUNA,
      sifra_kupca: odabraniPartner?.sifra_partnera ?? 0,
      datum_racuna: datumRacuna,
      ukupno: round2(ukupnoRacun),
      // Komercijalista zadužen za partnera (Partner.pripada_radniku) — NE trenutni
      // operater. Vidi getPartneri/erp.sp_pregled_partnera. Ako partner nema
      // dodijeljenog komercijalistu (0), upisuje se šifra trenutno ulogovanog radnika.
      sifra_radnika:
        odabraniPartner?.pripada_radniku || getCurrentUser()?.sifraRadnika || 0,
      slovima: brojUSlovima(round2(ukupnoRacun)),
      valuta: datumValute,
      datum_isporuke: datumRacuna,
      napomena: sastaviNapomenuSaPoslovnomJedinicom(),
      rabat_km: ukupanRabatKm,
      vreme: formatVremeIso(sada),
      VP_vrednost: vpVrednost,
      vp_vrednost_original: vpVrednostOriginal,
      VP_1: vp1,
      VP_2: vp2,
      vrsta_racuna_novi: VRSTA_RACUNA_NOVI,
      vrsta_racuna_pod: odabranaPodgrupa?.sifra_podgrupe ?? 0,
      sifra_terena: odabraniTeren?.sifra_terena_dostava ?? 0,
    };

    return { header, items };
  };

  // Ako artikal nema barkod, GTIN se zamjenjuje šifrom proizvoda dopunjenom nulama
  // slijeva do 13 cifara (dužina EAN13 barkoda — GTIN mora imati 8 do 14 znakova).
  const gtinZaStavku = (s: StavkaRacuna) => {
    const barkod = s.barkod.trim();
    if (barkod) return barkod;
    const samoCifre = String(s.sifra_proizvoda).replace(/\D/g, "");
    return samoCifre.padStart(13, "0").slice(-13);
  };

  // Priprema stavki za ESIR fiskalni račun (POST /api/invoices — izdajFiskalniRacun).
  // Cijena koja ide ESIR-u je "MPC-ekvivalent" (osnova + PDV) kad se PDV obračunava,
  // isto kao kod gotovinskog, a kad podgrupa ne obračunava PDV (obracunava_se_pdv=1)
  // šalje se čista osnova i oznaka "К" (ESIR_OZNAKA_BEZ_PDV) umjesto "Е" — rabat je
  // već ukalkulisan u tu cijenu, pa se ne šalje odvojeno.
  // VAŽNO: totalAmount koristi već sačuvano s.ukupno (isti broj kao u unos JSON-u
  // i na printu), ne računa se ponovo — ESIR vraća grešku ako zbir stavki ne
  // odgovara tačno na paru, a nezavisno preračunavanje otvara prostor za razliku
  // od 0.01 KM zbog redoslijeda zaokruživanja.
  const pripremiEsirStavke = (): EsirStavka[] =>
    stavke.map((s) => ({
      name: s.naziv_proizvoda,
      gtin: gtinZaStavku(s),
      labels: [s.obracunava_se_pdv ? ESIR_OZNAKA_SA_PDV : ESIR_OZNAKA_BEZ_PDV],
      totalAmount: s.ukupno,
      unitPrice: round2(s.ukupno / s.kolicina),
      quantity: s.kolicina,
      discount: 0,
      discountAmount: 0,
    }));

  // Žiralni račun se uvijek plaća virmanski (bezgotovinski).
  const pripremiEsirPlacanje = (): EsirPlacanje[] => [
    { amount: round2(ukupnoRacun), paymentType: "WireTransfer" },
  ];

  const pripremiBuyerId = (): string | undefined => {
    const jib = odabraniPartner?.jib?.trim();
    return jib ? jib : undefined;
  };

  // ESIR ograničava buyerCostCenterId na 50 znakova.
  const pripremiBuyerCostCenterId = (): string | undefined =>
    odabraniPartner?.naziv_partnera.slice(0, 50);

  // Kompletan zahtjev za POST /api/invoices (izdajFiskalniRacun). Opcije štampe se
  // šalju odvojeno (sestrinsko polje uz invoiceRequest), vidi EsirOpcijeStampe.
  const pripremiEsirZahtjev = (): EsirInvoiceRequest => ({
    invoiceType: ESIR_INVOICE_TYPE, //Normal (promet), Proforma (predračun), Copy (kopija), Training (trening), Advance (avans)
    transactionType: "Sale",
    referentDocumentNumber: null,
    referentDocumentDT: null,
    buyerId: pripremiBuyerId(),
    buyerCostCenterId: pripremiBuyerCostCenterId(),
    payment: pripremiEsirPlacanje(),
    items: pripremiEsirStavke(),
    cashier: (getCurrentUser()?.username ?? "").toUpperCase(),
  });

  const esirOpcijeStampe: EsirOpcijeStampe = {
    print: stampajFiskalniIsjecak,
    renderReceiptImage: true,
    receiptLayout: "Slip",
    receiptImageFormat: "Png",
    ...ESIR_SLIP_PRESET_58MM,
  };

  // Download JSON dump-a se dešava SAMO kad ESIR fiskalizacija/štampa ne uspije
  // (debug pomoć) — naziv fajla: yyyy-MM-dd_HH_mm_ss_<šifra tabele>.json.
  const sacuvajEsirGreskuJson = (sifraTabele: unknown, podaci: unknown) => {
    const naziv = `${formatDatumZaNazivFajla(new Date())}_${sifraTabele ?? "nepoznato"}`;
    const blob = new Blob([JSON.stringify(podaci, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${naziv}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Šalje { header, items } proceduri erp.racuni_unos preko POST /api/racuni/unos,
  // pa best-effort ažurira "stampano" za uvezenu narudžbu, pa fiskalizuje preko ESIR-a
  // (device "ziralni" — VITE_ESIR_URL_ZIRALNI) — isti princip kao kod gotovinskog računa.
  const handleSacuvajRacun = async (stampaj: boolean) => {
    if (stavke.length === 0) return;

    // Polja koja idu u header sa "?? 0" (partner/podgrupa/valuta) — bez ove
    // provjere, ako neko od njih fali, zahtjev bi i dalje otišao proceduri sa
    // šifrom 0, koja obično ne uspije upisati red (0 affected rows) uz
    // generičnu grešku koja ne kaže operateru ŠTA tačno fali.
    const nedostaje: string[] = [];
    if (!odabraniPartner) nedostaje.push("Partner (kupac)");
    if (!odabranaPodgrupa) nedostaje.push("Podgrupa");
    if (!datumValute) nedostaje.push("Valuta računa");
    if (nedostaje.length > 0) {
      setSpremanjeGreska(`Nedostaju obavezna polja: ${nedostaje.join(", ")}.`);
      return;
    }

    setSpremanjeLoading(true);
    setSpremanjeGreska(null);
    setSpremanjeUpozorenje(null);
    setPosljednjiBrojFiskalnog(null);
    setDogovorenaCijenaGreska(null);
    setGreskaNedovoljnogStanja(null);
    setKorakCuvanja(1); // Unos podataka za račun
    try {
      const podaci = pripremiRacunZaUnos();
      const res = await fetch(`${API_URL}/api/racuni/unos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(podaci),
      });

      const rawOdgovor = await res.text();
      let json: {
        success?: boolean;
        error?: string;
        broj_racuna?: number | string;
        affected_rows?: number | null;
        response_source?: string;
        sifra_tabele?: number;
      } | null = null;
      if (rawOdgovor) {
        try {
          json = JSON.parse(rawOdgovor) as {
            success?: boolean;
            error?: string;
            broj_racuna?: number | string;
            affected_rows?: number | null;
            response_source?: string;
            sifra_tabele?: number;
          };
        } catch {
          json = null;
        }
      }

      if (!res.ok || !json?.success) {
        const poruka =
          json?.error ||
          rawOdgovor ||
          `Greška pri čuvanju računa (HTTP ${res.status})`;
        const nedovoljnoStanja = izvuciNedovoljnoStanje(poruka);
        if (nedovoljnoStanja.length > 0) {
          setGreskaNedovoljnogStanja(
            nedovoljnoStanja.map((r) => {
              const stavka = stavke.find(
                (s) => s.sifra_proizvoda === r.sifra_proizvoda,
              );
              const artikal = artikli.find(
                (a) => String(a.sifra_proizvoda) === r.sifra_proizvoda,
              );
              return {
                ...r,
                naziv_proizvoda:
                  stavka?.naziv_proizvoda ??
                  artikal?.naziv_proizvoda ??
                  `Šifra ${r.sifra_proizvoda}`,
                jm: stavka?.jm ?? artikal?.jm ?? "",
              };
            }),
          );
        } else {
          setSpremanjeGreska(poruka);
        }
        return;
      }

      const imaBrojRacuna =
        json.broj_racuna !== undefined &&
        json.broj_racuna !== null &&
        String(json.broj_racuna).trim() !== "";
      const affectedRows = Number(json.affected_rows ?? 0);
      const imaAffectedRows = Number.isFinite(affectedRows) && affectedRows > 0;

      if (!imaBrojRacuna && !imaAffectedRows) {
        setSpremanjeGreska(
          "Upis nije pouzdano potvrđen, pa ESIR korak nije odobren.",
        );
        return;
      }

      setKorakCuvanja(2); // Dobijanje šifre tabele

      // Trenutni dug partnera (erp.partneri_trenutni_dug_pregled) — za "Trenutna
      // dugovanja partnera iznose" na štampi. Best-effort, ne blokira čuvanje
      // računa ako ne uspije.
      let trenutniDugPartnera: number | null = null;
      if (odabraniPartner?.sifra_partnera) {
        try {
          const resDug = await fetch(
            `${API_URL}/api/racuni/partner-trenutni-dug?sifraPartnera=${odabraniPartner.sifra_partnera}`,
            { credentials: "include" },
          );
          const jsonDug = await resDug.json().catch(() => null);
          if (resDug.ok && jsonDug?.success && jsonDug.data) {
            const dugBroj = Number(
              (jsonDug.data as { trenutni_dug?: number | string })
                .trenutni_dug,
            );
            trenutniDugPartnera = isNaN(dugBroj) ? null : dugBroj;
          }
        } catch (dugError) {
          console.error(
            "Preuzimanje trenutnog duga partnera nije uspjelo:",
            dugError,
          );
        }
      }

      // Ako je račun napunjen uvozom narudžbe, prije ESIR-a ažuriraj "stampano"
      // (0 -> 1) za sve stavke te narudžbe — best-effort, ne blokira dalje korake.
      if (sifreTabeleZaStampano.length > 0) {
        setKorakCuvanja(3); // Ažuriranje dostave
        try {
          await fetch(`${API_URL}/api/narudzbe/azuriraj-stampano`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ sifre_tabele: sifreTabeleZaStampano }),
          });
        } catch (stampanoError) {
          console.error(
            "Ažuriranje 'stampano' za narudžbu nije uspjelo:",
            stampanoError,
          );
        }
        setSifreTabeleZaStampano([]);
      }

      // Kao dogovoreni rabat kupca pamte se SAMO stavke koje je operater pri
      // potvrdi označio kao trajne (pitanje "trajni / samo ovaj račun").
      // Privremene (akcijske) cijene se ne upisuju.
      if (odabraniPartner) {
        const trajne = stavke
          .filter((s) => s.trajniRabat === true)
          .map((s) => ({
            s,
            rabat: rucniRabatZa(s.sifra_proizvoda, s.vpc, s.vpc1),
          }))
          .filter((x) => x.rabat != null)
          .map(({ s, rabat }) => ({
            proizvod_id: Number(s.sifra_proizvoda),
            vpc: s.vpc,
            vpc1: Math.round(s.vpc1 * 100) / 100,
            rabat: rabat as number,
          }));
        if (trajne.length > 0) {
          await upisiTrajneRabate(Number(odabraniPartner.sifra_partnera), trajne);
        }
      }

      // Uhvaćeno van try/catch da bude dostupno kasnije za A5 print (npr. QR
      // kod za verifikaciju) — ostaje null ako fiskalizacija ne uspije.
      let esirInvoiceResponse: EsirInvoiceResponse | null = null;

      // Fiskalizacija (ESIR) — best-effort korak nakon što je račun već sačuvan u
      // bazi: ako ESIR ili upis fiskalnih podataka ne uspiju, ne diramo već
      // potvrđeno čuvanje računa, samo prijavimo grešku.
      try {
        setKorakCuvanja(4); // Slanje ka ESIR-u
        const esirRezultat = await izdajFiskalniRacun(
          "ziralni",
          pripremiEsirZahtjev(),
          esirOpcijeStampe,
          json.sifra_tabele !== undefined && json.sifra_tabele !== null
            ? String(json.sifra_tabele)
            : undefined,
        );
        setKorakCuvanja(5); // Prihvat JSON-a od ESIR-a
        esirInvoiceResponse = esirRezultat.invoiceResponse;
        const { brFiskalnog, datumVremeFiskalnog } = izdvojiFiskalnePodatke(
          esirRezultat.invoiceResponse,
        );

        // Fiskalizacija je uspjela iako uređaj možda prijavi sporedan problem
        // (npr. štampač) — to nije razlog da odbacimo fiskalne podatke.
        if (esirRezultat.upozorenje) {
          console.warn(
            "ESIR upozorenje (fiskalizacija ipak uspjela):",
            esirRezultat.upozorenje,
          );
          setSpremanjeUpozorenje(
            `Fiskalizacija je uspjela, ali uređaj javlja: ${esirRezultat.upozorenje}`,
          );
        }

        if (json.sifra_tabele) {
          const resFiskalno = await fetch(
            `${API_URL}/api/racuni/azuriraj-fiskalne-podatke`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({
                sifra_tabele: json.sifra_tabele,
                br_fiskalnog: brFiskalnog,
                datum_vreme_fiskalnog: datumVremeFiskalnog,
              }),
            },
          );
          if (!resFiskalno.ok) {
            const greska = await resFiskalno.json().catch(() => null);
            throw new Error(
              greska?.error || "Greška pri upisu fiskalnih podataka",
            );
          }
          setPosljednjiBrojFiskalnog(brFiskalnog);
        }
      } catch (esirError) {
        console.error("Fiskalizacija (ESIR) nije uspjela:", esirError);
        setSpremanjeGreska(
          `Račun je sačuvan, ali ESIR fiskalizacija nije uspjela: ${
            esirError instanceof Error ? esirError.message : String(esirError)
          }`,
        );
        // Debug dump samo kod neuspjeha — sadrži tačan zahtjev koji je poslat
        // ESIR-u i grešku, da se problem može analizirati/reprodukovati.
        sacuvajEsirGreskuJson(json.sifra_tabele, {
          zahtjev: {
            ...esirOpcijeStampe,
            invoiceRequest: pripremiEsirZahtjev(),
          },
          greska:
            esirError instanceof Error ? esirError.message : String(esirError),
        });
      }

      if (stampaj) {
        const stavkeZaPrint = stavke;
        // Broj računa formatiran isto kao "Broj računa" u Pregledu računa (npr.
        // "VP-10-3402 / 26") — POST /api/racuni/unos vraća samo sirov broj_racuna,
        // pa se ovdje sklapa iz djelova koje već imamo (samo za štampu).
        const prefiksVrsteRacuna = "VP";
        const godinaRacuna = String(
          new Date(podaci.header.datum_racuna).getFullYear(),
        ).slice(-2);
        const brojRacunaZaStampu = `${prefiksVrsteRacuna}-${odabranaPodgrupa?.sifra_podgrupe ?? 0}-${json.broj_racuna ?? "-"} / ${godinaRacuna}`;
        const dodatnaLokacija = odabranaPoslovnaJedinica;
        const racunA4 = (
          <RacunA4
            racun={{
              broj_racuna: brojRacunaZaStampu,
              datum_izdavanja: podaci.header.datum_racuna,
              datum_isporuke: podaci.header.datum_isporuke,
              valuta: podaci.header.valuta,
              sifra_tabele: json.sifra_tabele ?? null,
              naziv_partnera: odabraniPartner?.naziv_partnera ?? "-",
              adresa_partnera: odabraniPartner?.adresa_partnera ?? null,
              naziv_grada: odabraniPartner?.naziv_grada ?? null,
              jib: odabraniPartner?.jib ?? null,
              pib: odabraniPartner?.pib ?? null,
              poslovna_jedinica: dodatnaLokacija
                ? {
                    naziv: dodatnaLokacija.naziv_lokacije ?? "-",
                    adresa: dodatnaLokacija.adresa_lokacije,
                    grad: dodatnaLokacija.naziv_grada,
                    jib: dodatnaLokacija.JIB,
                  }
                : null,
              slovima: podaci.header.slovima,
              napomena: podaci.header.napomena || null,
              br_fiskalnog: esirInvoiceResponse?.invoiceNumber ?? null,
              datum_vreme_fiskalnog: esirInvoiceResponse?.sdcDateTime ?? null,
              verifikacioni_qr: esirInvoiceResponse?.verificationQRCode ?? null,
              dug_partnera: trenutniDugPartnera,
            }}
            stavke={stavkeZaPrint.map((s) => ({
              sifra_proizvoda: s.sifra_proizvoda,
              naziv_proizvoda: s.naziv_proizvoda,
              jm: s.jm,
              kolicina: s.kolicina,
              vpc: s.vpc,
              vpc1: s.vpc1,
              rab1: s.rab1,
              vpc2: s.vpc2,
              rab2: s.rab2,
              vpc3: s.vpc3,
              rab3: s.rab3,
              osnova: s.osnova,
              vrednost: s.vrednost,
              pdv: s.pdv,
              ukupno: s.ukupno,
            }))}
          />
        );

        // Žiralni računi se štampaju u 2 primjerka (npr. jedan za kupca, jedan
        // za internu arhivu) — samo ovdje, ostali tipovi računa štampaju 1.
        if (stampajDirektno) {
          try {
            await printDirectly(racunA4, {
              printerName: selectedPrinter,
              format: "A4",
              orientation: "portrait",
              documentType: "racun",
              copies: 2,
            });
          } catch (printError) {
            setSpremanjeGreska(
              `Račun je sačuvan, ali direktna štampa nije uspjela: ${
                printError instanceof Error
                  ? printError.message
                  : "nepoznata greška"
              }`,
            );
          }
        } else {
          openPrint({
            title: `Račun ${brojRacunaZaStampu}`,
            format: "A4",
            component: racunA4,
            copies: 2,
          });
        }
      }

      // Račun je uspješno sačuvan — lokalno umanji stanje prodatih artikala,
      // da se prikazana raspoloživa količina odmah smanji (bez ovoga bi
      // ostajala "stara" sve do sljedećeg punog reloada kataloga).
      const prodateKolicine = new Map(
        stavke.map((s) => [s.sifra_proizvoda, s.kolicina]),
      );
      setArtikli((prev) =>
        prev.map((a) => {
          const prodato = prodateKolicine.get(a.sifra_proizvoda);
          if (!prodato) return a;
          const trenutnoStanje = Number(a.kolicina_proizvoda) || 0;
          return {
            ...a,
            kolicina_proizvoda: round2(trenutnoStanje - prodato),
          };
        }),
      );

      // Vraća i partnera na prazno — spriječava da ime prethodnog kupca ostane
      // prikazano na vrhu forme za sljedeći račun.
      setStavke([]);
      setOdabraniPartner(null);
      setOdabranaPoslovnaJedinica(null);
      setPokazuiModalPoslovnaJedinica(false);
      setNapomena("");
    } catch (error) {
      setSpremanjeGreska(
        error instanceof Error ? error.message : "Greška pri čuvanju računa",
      );
    } finally {
      setSpremanjeLoading(false);
      setKorakCuvanja(0);
    }
  };

  // Klik na "Samo sačuvaj"/"Sačuvaj i štampaj" — ako izabrana podgrupa ne
  // obračunava PDV, prvo pita operatera za potvrdu (da zna da se ovaj račun
  // čuva bez PDV-a) i tek nakon potvrde pokreće stvarno čuvanje.
  // Prvo uvijek ide provjera cijena i rabata (ručni unos i uvoz sa terena),
  // tek nakon potvrde nastavlja se postojeći tok čuvanja.
  const handleKlikSacuvaj = (stampaj: boolean) => {
    setProvjeraCijena({ stampaj });
  };

  const nastaviNakonProvjereCijena = (stampaj: boolean) => {
    setProvjeraCijena(null);
    if (odabranaPodgrupa?.obracunava_se_pdv === 1) {
      setStampajNakonPotvrde(stampaj);
      setPokazuiPotvrduBezPdv(true);
      return;
    }
    void handleSacuvajRacun(stampaj);
  };

  const handlePotvrdiCuvanjeBezPdv = () => {
    setPokazuiPotvrduBezPdv(false);
    void handleSacuvajRacun(stampajNakonPotvrde);
  };

  const formatDatumRacuna = (d: string) => {
    const datum = new Date(d);
    if (isNaN(datum.getTime())) return String(d);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(datum.getDate())}.${pad(datum.getMonth() + 1)}.${datum.getFullYear()}.`;
  };

  // dd.MM.yyyy — za prikaz datuma dostave uz teren (npr. u padajućoj listi).
  const formatDatumDMY = (v: string | undefined | null): string | null => {
    if (!v) return null;
    const d = new Date(v);
    if (isNaN(d.getTime())) return null;
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}.`;
  };

  const formatOznakaRacuna = (r: RacunIstorija) => {
    const vrsta = Number(r.vrsta_racuna_novi);
    const prefiks = vrsta === 1 ? "MP" : vrsta === 2 ? "VP" : "";
    const godina = String(new Date(r.datum_racuna).getFullYear()).slice(-2);
    return `${prefiks}-${r.vrsta_racuna_pod}-${r.broj_racuna} / ${godina}`;
  };

  const handleKlikRacunIstorija = async (r: RacunIstorija) => {
    setOdabraniRacunIstorija(r);
    setPokazuiModalStavkiRacuna(true);
    setLoadingStavkeIstorijeRacuna(true);
    try {
      const res = await fetch(
        `${API_URL}/api/racuni/stavke?sifraTabele=${r.sifra_tabele}`,
        { credentials: "include" },
      );
      if (res.ok) {
        const d = await res.json();
        setStavkeIstorijeRacuna(d.data ?? []);
      } else {
        setStavkeIstorijeRacuna([]);
      }
    } catch {
      setStavkeIstorijeRacuna([]);
    } finally {
      setLoadingStavkeIstorijeRacuna(false);
    }
  };

  // Otvara modal sa završenim narudžbama za odabrani teren — spaja podatke iz
  // "narudzbe-grupisane" (tmp_partneri) i "narudzbe-aktivne" (stavke po proizvodu,
  // sa verifikovano). Prikazuju se samo kupci kod kojih su SVI proizvodi
  // verifikovani (verifikovano === 2) i koji su plaćeni virmanski (žiralno).
  const handleOtvoriModalNarudzbe = async () => {
    setPokazuiModalNarudzbe(true);
    setOdabraniKupacNarudzbe(null);
    if (!odabraniTeren) {
      setZavrseneNarudzbe([]);
      return;
    }
    setLoadingNarudzbe(true);
    try {
      const [grupisaneRes, aktivneRes] = await Promise.all([
        fetch(
          `${API_URL}/api/narudzbe/narudzbe-grupisane?sifraTerena=${odabraniTeren.sifra_terena_dostava}`,
          { credentials: "include" },
        ),
        fetch(
          `${API_URL}/api/narudzbe/narudzbe-aktivne?sifraTerena=${odabraniTeren.sifra_terena_dostava}`,
          { credentials: "include" },
        ),
      ]);
      if (!grupisaneRes.ok || !aktivneRes.ok) {
        setZavrseneNarudzbe([]);
        return;
      }
      const grupisaneJson = await grupisaneRes.json();
      const aktivneJson = await aktivneRes.json();
      if (!grupisaneJson.success || !aktivneJson.success) {
        setZavrseneNarudzbe([]);
        return;
      }

      // Šema tmp_partneri (narudzbe-grupisane):
      const grupisaneRedovi = (grupisaneJson.data ?? []) as Array<{
        sifra_partnera: number;
        naziv_partnera: string;
        sifra_grada?: number;
        naziv_grada?: string;
        referentni_broj?: string;
        nacin_placanja?: string;
        stampano?: number | string;
      }>;
      // Šema tmp_pregled_narucenig_proizvoda (narudzbe-aktivne):
      const aktivniRedovi = (aktivneJson.data ?? []) as Array<{
        sifra_tabele?: number;
        sifra_partnera: number;
        sifra_proizvoda: string | number;
        naziv_proizvoda: string;
        jm: string;
        kolicina_proizvoda: number | string;
        napomena?: string;
        referentni_broj?: string;
        spremljena_kolicina?: number | string;
        verifikovano: number | string;
        naziv_partnera?: string;
        nacin_placanja?: string;
        trazena_cijena?: number | string | null;
      }>;

      // Ključ mora uključiti i referentni_broj — isti kupac (i isti proizvodi)
      // mogu istovremeno imati 2 odvojene završene narudžbe (2 buduća računa),
      // razdvojene baš tim referentnim brojem. Samo sifra_partnera bi ih
      // pogrešno spojila u jednu grupu.
      const kljucKupca = (sifraKupca: number, referentniBroj: string) =>
        `${sifraKupca}::${referentniBroj}`;

      const kupciMap = new Map<string, NarudzbaZavrsenaKupac>();
      grupisaneRedovi.forEach((row) => {
        const sifraKupca = Number(row.sifra_partnera);
        const referentniBroj = String(row.referentni_broj ?? "").trim();
        const kljuc = kljucKupca(sifraKupca, referentniBroj);
        if (!kupciMap.has(kljuc)) {
          kupciMap.set(kljuc, {
            sifra_kupca: sifraKupca,
            naziv_kupca: row.naziv_partnera || "Nepoznat kupac",
            referentni_broj: referentniBroj,
            nacin_placanja: String(row.nacin_placanja ?? "").trim(),
            stampano: Number(row.stampano) || 0,
            proizvodi: [],
          });
        }
      });
      aktivniRedovi.forEach((row) => {
        const sifraKupca = Number(row.sifra_partnera);
        const referentniBroj = String(row.referentni_broj ?? "").trim();
        const kljuc = kljucKupca(sifraKupca, referentniBroj);
        let kupac = kupciMap.get(kljuc);
        if (!kupac) {
          kupac = {
            sifra_kupca: sifraKupca,
            naziv_kupca: row.naziv_partnera || "Nepoznat kupac",
            referentni_broj: referentniBroj,
            nacin_placanja: String(row.nacin_placanja ?? "").trim(),
            stampano: 0,
            proizvodi: [],
          };
          kupciMap.set(kljuc, kupac);
        }
        kupac.proizvodi.push({
          sifra_tabele: Number(row.sifra_tabele),
          sifra_proizvoda: String(row.sifra_proizvoda),
          naziv_proizvoda: row.naziv_proizvoda,
          jm: row.jm,
          // Stvarno spremljena količina (sa terena), ne originalno tražena
          // kolicina_proizvoda — samo ako spremljena_kolicina zaista nedostaje
          // (null/undefined) pada nazad na traženu.
          kolicina:
            row.spremljena_kolicina != null
              ? Number(row.spremljena_kolicina) || 0
              : Number(row.kolicina_proizvoda) || 0,
          napomena: row.napomena || "",
          verifikovano: Number(row.verifikovano),
          trazena_cijena:
            row.trazena_cijena != null && row.trazena_cijena !== ""
              ? Number(row.trazena_cijena)
              : null,
        });
      });

      const zavrseni = Array.from(kupciMap.values())
        .filter(
          (k) =>
            k.proizvodi.length > 0 &&
            k.proizvodi.every((p) => p.verifikovano === 2) &&
            k.nacin_placanja.trim().toUpperCase() === "VIRMANSKO",
        )
        .sort((a, b) => a.naziv_kupca.localeCompare(b.naziv_kupca, "bs"));

      setZavrseneNarudzbe(zavrseni);
    } catch {
      setZavrseneNarudzbe([]);
    } finally {
      setLoadingNarudzbe(false);
    }
  };

  // Pokreće uvoz narudžbe u glavnu formu — izabere partnera, a stvarno punjenje
  // stavki radi efekat ispod, čim odabraniPartner stigne na cilj.
  const handleUvezNarudzbu = (k: NarudzbaZavrsenaKupac) => {
    const partner = partneri.find((p) => p.sifra_partnera === k.sifra_kupca);
    if (!partner) {
      alert(
        `Partner sa šifrom ${k.sifra_kupca} nije pronađen u listi partnera.`,
      );
      return;
    }
    void primeniOdabirPartnera(partner, { forsirajIzborLokacije: true });
    setPendingUvozNarudzbe(k);
    // Napomene komercijaliste sa terena (slobodan tekst, npr. naziv lokacije) —
    // spoje se u jedan tekst bez ponavljanja, za prikaz u modalu izbora poslovne
    // jedinice.
    const napomeneSaTerena = Array.from(
      new Set(
        k.proizvodi.map((p) => p.napomena.trim()).filter((n) => n.length > 0),
      ),
    );
    setNapomenaUvezeneNarudzbe(
      napomeneSaTerena.length > 0 ? napomeneSaTerena.join(" · ") : null,
    );
    setPokazuiModalNarudzbe(false);
    setOdabraniKupacNarudzbe(null);
    // Novi podaci povučeni iz terena — napomena od prethodnog partnera/računa
    // više nije relevantna.
    setNapomena("");

    // Priprema JSON sa svim sifra_tabele iz uvezene narudžbe — kasnije se šalje
    // proceduri koja ažurira "stampano" (nakon što se račun sačuva).
    const sifreTabele = k.proizvodi.map((p) => ({
      sifra_tabele: p.sifra_tabele,
    }));
    setSifreTabeleZaStampano(sifreTabele);
  };

  // Kad odabraniPartner stvarno stigne na traženog kupca, puni se korpa cijenama
  // iz TRENUTNOG kataloga artikli (ne iz narudžbe — cijena se mogla promijeniti).
  // Artikli koji ne postoje u katalogu ili nemaju stanje se preskaču.
  useEffect(() => {
    if (!pendingUvozNarudzbe) return;
    const k = pendingUvozNarudzbe;
    if (odabraniPartner?.sifra_partnera !== k.sifra_kupca) return;
    // Čeka da stignu rabati ovog kupca (nova tabela) — po njima se određuju cijene.
    if (rabatiUcitaniZa !== Number(k.sifra_kupca)) return;

    const razlikeRabata: UvozRazlikaRabata[] = [];
    const preskoceniProizvodi: string[] = [];
    const ogranicenaKolicina: string[] = [];
    const upozorenjaTrazenaCijena: string[] = [];
    const ispodNabavne: UvozIspodNabavne[] = [];
    const noveStavke: StavkaRacuna[] = [];
    k.proizvodi.forEach((p) => {
      // Spremljena količina 0 — ništa nije stvarno spremljeno sa terena za ovaj
      // proizvod, ne uvozi se na račun.
      if (p.kolicina <= 0) {
        preskoceniProizvodi.push(`${p.naziv_proizvoda} (spremljeno 0)`);
        return;
      }
      const artikal = artikli.find(
        (a) => String(a.sifra_proizvoda) === p.sifra_proizvoda,
      );
      // Računi usluga (podgrupe 20–30) — stanje se ne provjerava.
      const bezProvjereStanja = jePodgrupaUsluga(odabranaPodgrupa);
      if (
        !artikal ||
        (!bezProvjereStanja && Number(artikal.kolicina_proizvoda) <= 0)
      ) {
        preskoceniProizvodi.push(p.naziv_proizvoda);
        return;
      }
      // Sa terena zna doći više nego što stvarno ima na stanju (npr. dvostruki
      // unos, izmjena stanja u međuvremenu) — količina se ograničava na stvarno
      // raspoloživo stanje, operater se posebno obavještava o ograničenju.
      const stanjeNaZalihama = Number(artikal.kolicina_proizvoda) || 0;
      const kolicinaZaUnos = bezProvjereStanja
        ? p.kolicina
        : Math.min(p.kolicina, stanjeNaZalihama);
      if (kolicinaZaUnos < p.kolicina) {
        ogranicenaKolicina.push(
          `${p.naziv_proizvoda}: sa terena ${p.kolicina} ${artikal.jm}, na stanju samo ${stanjeNaZalihama} ${artikal.jm} — uneseno ${kolicinaZaUnos} ${artikal.jm}`,
        );
      }
      const vpcKatalog =
        typeof artikal.vpc === "number"
          ? artikal.vpc
          : parseFloat(String(artikal.vpc)) || 0;
      const nabavnaCijena =
        typeof artikal.nabavna_cijena === "number"
          ? artikal.nabavna_cijena
          : parseFloat(String(artikal.nabavna_cijena)) || 0;

      // Dogovoreni rabat ovog kupca za ovaj artikal (nova tabela) — ako postoji
      // i cijena po rabatu je validna (manja od kataloškog VPC-a, ne manja od
      // nabavne), VPC1 = VPC umanjen za rabat, Rabat 1 = taj rabat. Inače ide
      // kataloški VPC. Isti princip kao handleKlikArtikl.
      const rabatKupca =
        rabatPoArtiklu.get(String(p.sifra_proizvoda)) ?? null;
      const dogovorenaVpcRaw =
        rabatKupca != null && vpcKatalog > 0
          ? cijenaPoRabatu(vpcKatalog, rabatKupca)
          : null;
      const dogovorenaVpcValidna =
        dogovorenaVpcRaw != null &&
        dogovorenaVpcRaw < vpcKatalog &&
        dogovorenaVpcRaw >= nabavnaCijena;

      const vpc1 = dogovorenaVpcValidna
        ? (dogovorenaVpcRaw as number)
        : vpcKatalog;
      const rab1 = dogovorenaVpcValidna ? (rabatKupca as number) : 0;

      // Samo provjera za operatera: stara tabela dogovorenih cijena se više ne
      // koristi za cijenu, ali ako artikal tamo ima cijenu, a u novoj nema
      // rabata ili rabat daje drugu cijenu, operater dobija upozorenje.
      const stara = dogovoreneCijeneMap.get(
        `${String(k.sifra_kupca)}_${String(p.sifra_proizvoda)}`,
      );
      const staraCijena =
        stara?.dogovorena_cijena_vpc != null
          ? Number(stara.dogovorena_cijena_vpc)
          : null;
      if (
        staraCijena != null &&
        staraCijena > 0 &&
        (dogovorenaVpcRaw == null ||
          Math.abs(staraCijena - dogovorenaVpcRaw) >= 0.01)
      ) {
        razlikeRabata.push({
          sifra_proizvoda: artikal.sifra_proizvoda,
          naziv_proizvoda: artikal.naziv_proizvoda,
          vpc: vpcKatalog,
          staraCijena,
          rabat: rabatKupca,
          novaCijena: dogovorenaVpcRaw,
        });
      }

      // Dogovorena ispod nabavne se ne stavlja sama na račun (stavka ide po VPC-u),
      // a kataloški VPC ispod nabavne ostaje — o oba slučaja odlučuje operater.
      if (nabavnaCijena > 0) {
        if (
          dogovorenaVpcRaw != null &&
          dogovorenaVpcRaw < nabavnaCijena &&
          dogovorenaVpcRaw < vpcKatalog
        ) {
          ispodNabavne.push({
            sifra_proizvoda: artikal.sifra_proizvoda,
            naziv_proizvoda: artikal.naziv_proizvoda,
            cijena: dogovorenaVpcRaw,
            nabavna: nabavnaCijena,
            izvor: "dogovorena",
          });
        } else if (vpcKatalog < nabavnaCijena) {
          ispodNabavne.push({
            sifra_proizvoda: artikal.sifra_proizvoda,
            naziv_proizvoda: artikal.naziv_proizvoda,
            cijena: vpcKatalog,
            nabavna: nabavnaCijena,
            izvor: "VPC",
          });
        }
      }

      const obracunavaSePdv = odabranaPodgrupa?.obracunava_se_pdv !== 1;

      // Tražena cijena sa terena — prijedlog komercijaliste (erp.sp_dostava_tereni_proizvodi,
      // kolona trazena_cijena), NIKAD se ne upisuje automatski na račun. Komercijalisti
      // je UVIJEK unose sa PDV-om, dok je osnova žiralnog računa (VPC/dogovorena cijena)
      // bez PDV-a, pa se prije poređenja mora dodati PDV (ako ga podgrupa uopšte
      // obračunava). Tolerancija od 0.05 KM upija zaokruživanje na 2 decimale —
      // upozorenje ide samo kad je stvarna razlika veća ili jednaka tome.
      if (p.trazena_cijena != null && p.trazena_cijena >= nabavnaCijena) {
        const referentnaCijena = dogovorenaVpcValidna
          ? (dogovorenaVpcRaw as number)
          : vpcKatalog;
        const referentnaCijenaSaPdv = obracunavaSePdv
          ? Math.round(referentnaCijena * (1 + STOPA_PDV) * 100) / 100
          : referentnaCijena;
        if (Math.abs(p.trazena_cijena - referentnaCijenaSaPdv) >= 0.05) {
          upozorenjaTrazenaCijena.push(
            `${p.naziv_proizvoda}: tražena ${p.trazena_cijena.toFixed(2)} KM (${
              dogovorenaVpcValidna ? "dogovorena" : "VPC"
            } + PDV: ${referentnaCijenaSaPdv.toFixed(2)} KM)`,
          );
        }
      }

      const vrednost = Math.round(kolicinaZaUnos * vpc1 * 100) / 100;
      const pdv = obracunavaSePdv
        ? Math.round(vrednost * STOPA_PDV * 100) / 100
        : 0;
      noveStavke.push({
        sifra_proizvoda: artikal.sifra_proizvoda,
        naziv_proizvoda: artikal.naziv_proizvoda,
        jm: artikal.jm,
        kolicina: kolicinaZaUnos,
        vpc: vpcKatalog,
        vpc1,
        rab1,
        vpc2: vpc1,
        rab2: 0,
        vpc3: vpc1,
        rab3: 0,
        osnova: vpc1,
        vrednost,
        pdv,
        ukupno: Math.round((vrednost + pdv) * 100) / 100,
        nabavna_cijena: nabavnaCijena,
        barkod: artikal.barkod ?? "",
        obracunava_se_pdv: obracunavaSePdv,
      });
    });

    setStavke(noveStavke);
    setUvozIspodNabavne(ispodNabavne);
    setUvozRazlikeRabata(razlikeRabata);
    setPendingUvozNarudzbe(null);
    if (preskoceniProizvodi.length > 0) {
      alert(
        `Preskočeni proizvodi (nema ih u katalogu ili nema stanja):\n${preskoceniProizvodi.join("\n")}`,
      );
    }
    if (ogranicenaKolicina.length > 0) {
      alert(
        `Količina sa terena je smanjena zbog nedovoljnog stanja na zalihama:\n${ogranicenaKolicina.join("\n")}`,
      );
    }
    setTrazeneCijenePoruka(
      upozorenjaTrazenaCijena.length > 0
        ? upozorenjaTrazenaCijena.join("\n")
        : null,
    );
  }, [
    pendingUvozNarudzbe,
    odabraniPartner,
    artikli,
    odabranaPodgrupa,
    dogovoreneCijeneMap,
    rabatiUcitaniZa,
    rabatPoArtiklu,
  ]);

  return (
    <>
      <div className="flex flex-col" style={{ height: "calc(100vh - 125px)" }}>
        {/* Red: padajući meni lijevo + kartica desno */}
        <div className="flex gap-3 items-stretch flex-shrink-0">
          {/* Padajući meni — lijevo, fiksna širina */}
          <div
            ref={searchRef}
            className="relative w-[20%] flex-shrink-0 flex flex-col"
          >
            {loading ? (
              <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 animate-spin" />
            ) : (
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            )}
            <input
              value={pretraga}
              onChange={(e) => {
                setPretraga(e.target.value);
                setPokazuiDropdown(true);
              }}
              onFocus={() => pretraga.length >= 1 && setPokazuiDropdown(true)}
              placeholder={loading ? "Učitavanje..." : "Pretraži partnera..."}
              disabled={loading}
              className={`${inputClass} pl-10 h-full`}
            />

            {/* Dropdown rezultati */}
            {pokaziDropdown && dropdownRezultati.length > 0 && (
              <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-[#261f38] border border-gray-200 dark:border-[#3a3158] rounded-xl shadow-xl overflow-hidden">
                {dropdownRezultati.map((p) => (
                  <button
                    key={p.sifra_partnera}
                    onMouseDown={() => handleOdabir(p)}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648] transition-all border-b border-gray-100 dark:border-[#2d2648] last:border-b-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-lg flex-shrink-0 flex items-center justify-center bg-[#ede8f5] dark:bg-[#312a50]">
                        <User size={11} style={{ color: PRIMARY }} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-gray-800 dark:text-[#ede9f6] truncate">
                          {p.naziv_partnera}
                        </div>
                        <div className="text-[10px] text-gray-500 dark:text-[#7d7498]">
                          {p.naziv_grada} · {p.sifra_partnera}
                        </div>
                      </div>
                    </div>
                    {!!p.dodatne_lokacije?.length && (
                      <span
                        className="ml-1 flex-shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                        style={{ background: "#ede8f5", color: PRIMARY }}
                      >
                        +lok
                        {p.dodatne_lokacije.length > 1
                          ? ` (${p.dodatne_lokacije.length})`
                          : ""}
                      </span>
                    )}
                  </button>
                ))}
                <button
                  onMouseDown={() => {
                    setPokazuiDropdown(false);
                    setPokazuiModal(true);
                  }}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border-t border-gray-100 dark:border-[#2d2648] text-gray-500 dark:text-[#7d7498] hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648] transition-all"
                >
                  <User size={11} />
                  Pregled svih partnera
                </button>
              </div>
            )}

            {pokaziDropdown &&
              pretraga.length >= 1 &&
              dropdownRezultati.length === 0 &&
              !loading && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-[#261f38] border border-gray-200 dark:border-[#3a3158] rounded-xl shadow-xl px-3 py-2.5 text-xs text-gray-500 dark:text-[#7d7498]">
                  Nema rezultata za „{pretraga}"
                </div>
              )}
          </div>

          {/* Dugme za pregled partnera — između pretrage i kartice */}
          <div className="flex flex-col gap-1 flex-shrink-0">
            <button
              onClick={() => setPokazuiModal(true)}
              className="flex-1 flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-white transition-all hover:brightness-110"
              style={{ background: PRIMARY }}
              title="Pregled partnera"
            >
              <Users size={13} />
              Pregled
            </button>
          </div>

          {/* Partner kartica — isti red */}
          <div className="relative flex-1 min-w-0">
            {odabraniPartner ? (
              <div
                className="relative h-full rounded-2xl px-3 py-2 shadow-sm flex items-center gap-2"
                style={{ background: ACCENT }}
              >
                <div className="w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center bg-white/20">
                  <Banknote size={14} className="text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-white text-sm truncate">
                    {odabraniPartner.naziv_partnera}{" "}
                    <span className="text-[9px] font-normal text-white/70">
                      (ID: {odabraniPartner.sifra_partnera})
                    </span>
                  </div>
                  <div className="text-[10px] text-white/70 flex items-center gap-1 mt-0.5 truncate">
                    <MapPin size={8} className="flex-shrink-0" />
                    {[
                      odabraniPartner.adresa_partnera,
                      odabraniPartner.naziv_grada,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    {odabraniPartner.jib && ` · JIB: ${odabraniPartner.jib}`}
                    {odabraniPartner.pib && ` · PIB: ${odabraniPartner.pib}`}
                  </div>
                  {odabranaPoslovnaJedinica && (
                    <div className="text-[10px] flex items-center gap-1 mt-0.5 truncate font-semibold">
                      <span className="px-1 py-0.5 rounded-full bg-white/20 text-[9px] font-bold text-white/90 flex-shrink-0">
                        PJ
                      </span>
                      <span style={{ color: PRIMARY }}>
                        {odabranaPoslovnaJedinica.naziv_lokacije ?? "-"}
                      </span>
                      {(odabraniPartner.dodatne_lokacije?.length ?? 0) > 1 && (
                        <button
                          onClick={() => setPokazuiModalPoslovnaJedinica(true)}
                          className="ml-1 underline text-white/70 hover:text-white font-normal"
                        >
                          promijeni
                        </button>
                      )}
                    </div>
                  )}
                  {!odabranaPoslovnaJedinica &&
                    (odabraniPartner.dodatne_lokacije?.length ?? 0) > 0 && (
                      <button
                        onClick={() => setPokazuiModalPoslovnaJedinica(true)}
                        className="text-[10px] text-white/90 underline mt-0.5 flex-shrink-0"
                      >
                        Izaberi poslovnu jedinicu
                      </button>
                    )}
                </div>
              </div>
            ) : (
              <div className="relative h-full flex items-center gap-2 rounded-2xl border border-dashed border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#261f38] px-3 py-2 text-xs text-gray-400 dark:text-[#5f5878]">
                <User
                  size={13}
                  className="text-gray-300 dark:text-[#3a3158] flex-shrink-0"
                />
                Odaberite partnera
              </div>
            )}
            {!!odabraniTeren && (
              <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
                <rect
                  x="1"
                  y="1"
                  width="calc(100% - 2px)"
                  height="calc(100% - 2px)"
                  rx="15"
                  ry="15"
                  pathLength={100}
                  fill="none"
                  stroke={PRIMARY}
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeDasharray="14 86"
                  className="snake-trace"
                />
              </svg>
            )}
          </div>

          {/* Teren */}
          <div
            ref={terenRef}
            className="relative flex-shrink-0"
            style={{ minWidth: 170 }}
          >
            <button
              onClick={() => setPokazuiDropdownTeren((v) => !v)}
              disabled={loadingTereni}
              className={`h-full w-full flex flex-col justify-center px-3 rounded-2xl border text-left disabled:opacity-60 transition-all ${
                odabraniTeren
                  ? "border-transparent"
                  : "border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#261f38]"
              }`}
              style={odabraniTeren ? { background: PRIMARY } : undefined}
            >
              <span
                className={`text-[9px] font-semibold uppercase tracking-wide ${
                  odabraniTeren
                    ? "text-white/70"
                    : "text-gray-400 dark:text-[#5f5878]"
                }`}
              >
                Teren
              </span>
              <span
                className={`text-xs font-semibold truncate ${odabraniTeren ? "text-white" : "text-gray-700 dark:text-[#ede9f6]"}`}
              >
                {loadingTereni ? (
                  "Učitavanje..."
                ) : odabraniTeren ? (
                  <>
                    {odabraniTeren.naziv_dana}{" "}
                    <span
                      className={`text-[10px] font-normal ${odabraniTeren ? "text-white/70" : "text-gray-400 dark:text-[#5f5878]"}`}
                    >
                      (
                      {formatDatumDMY(odabraniTeren.datum_dostave) ??
                        odabraniTeren.sifra_terena_dostava}
                      )
                    </span>
                  </>
                ) : (
                  "Bez terena"
                )}
              </span>
            </button>

            {pokaziDropdownTeren && (
              <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-[#261f38] border border-gray-200 dark:border-[#3a3158] rounded-xl shadow-xl overflow-hidden max-h-80 overflow-y-auto">
                <button
                  onClick={() => {
                    setOdabraniTeren(null);
                    setPokazuiDropdownTeren(false);
                  }}
                  className="w-full flex items-center px-3 py-2 text-left hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648] transition-all border-b border-gray-100 dark:border-[#2d2648] text-xs font-semibold text-gray-500 dark:text-[#7d7498]"
                >
                  Bez terena
                </button>
                {tereni.map((t) => (
                  <button
                    key={t.sifra_terena_dostava}
                    onClick={() => {
                      setOdabraniTeren(t);
                      setPokazuiDropdownTeren(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648] transition-all border-b border-gray-100 dark:border-[#2d2648] last:border-b-0"
                  >
                    <span className="flex flex-col min-w-0">
                      <span className="text-xs font-semibold text-gray-800 dark:text-[#ede9f6] truncate">
                        {t.naziv_dana}
                      </span>
                      {formatDatumDMY(t.datum_dostave) && (
                        <span className="text-[10px] font-normal text-gray-400 dark:text-[#5f5878]">
                          {formatDatumDMY(t.datum_dostave)}
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] font-normal text-gray-400 dark:text-[#5f5878] flex-shrink-0">
                      ({t.sifra_terena_dostava})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Vrsta forme */}
          <div
            className="flex-shrink-0 flex flex-col items-center justify-center gap-1 px-5 rounded-2xl border-2 border-dashed"
            style={{ borderColor: PRIMARY }}
          >
            <span
              className={`flex items-center gap-1.5 text-[10px] font-semibold ${
                statusKase === "dostupna"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : statusKase === "nedostupna"
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-gray-400 dark:text-[#7d7498]"
              }`}
            >
              <span
                className="inline-block w-1.5 h-1.5 rounded-full"
                style={{
                  background:
                    statusKase === "dostupna"
                      ? "#22c55e"
                      : statusKase === "nedostupna"
                        ? "#ef4444"
                        : "#f59e0b",
                }}
              />
              {statusKase === "provjera"
                ? "Provjera kase..."
                : statusKase === "dostupna"
                  ? "Kasa dostupna"
                  : "Kasa nije dostupna"}
            </span>
          </div>
        </div>

        {/* Glavni sadržaj: lijevo artikli, desno sadržaj računa */}
        <div className="flex gap-3 mt-3 flex-1 min-h-0">
          {/* Lijevi panel — artikli */}
          <div className="relative w-[37%] flex-shrink-0 flex flex-col bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
            {/* Header */}
            <div className="px-3 py-2 border-b border-gray-100 dark:border-[#2d2648] flex items-center gap-1.5 flex-shrink-0">
              <Package size={13} style={{ color: PRIMARY }} />
              <span className="text-xs font-bold text-gray-700 dark:text-[#c5bfd8]">
                Artikli{!loadingArtikli && `(${filtriranihArtikli.length})`}
              </span>
              {rezimUsluga ? (
                <span
                  className="ml-auto px-2 py-0.5 rounded-full text-[9px] font-semibold text-white flex-shrink-0"
                  style={{ background: PRIMARY }}
                >
                  Usluge
                </span>
              ) : (
              <div className="ml-auto flex items-center gap-0.5 p-0.5 rounded-full bg-gray-100 dark:bg-[#2a2340] flex-shrink-0">
                <button
                  onClick={() => setFilterArtikala("svi")}
                  className={`px-2 py-0.5 rounded-full text-[9px] font-semibold transition-all ${
                    filterArtikala === "svi"
                      ? "text-white"
                      : "text-gray-500 dark:text-[#7d7498] hover:text-gray-700 dark:hover:text-[#c5bfd8]"
                  }`}
                  style={filterArtikala === "svi" ? { background: PRIMARY } : {}}
                >
                  Svi
                </button>
                <button
                  onClick={() => setFilterArtikala("naStanju")}
                  className={`px-2 py-0.5 rounded-full text-[9px] font-semibold transition-all ${
                    filterArtikala === "naStanju"
                      ? "text-white"
                      : "text-gray-500 dark:text-[#7d7498] hover:text-gray-700 dark:hover:text-[#c5bfd8]"
                  }`}
                  style={
                    filterArtikala === "naStanju" ? { background: PRIMARY } : {}
                  }
                >
                  Na stanju
                </button>
                <button
                  onClick={() => {
                    // Prikazuje cijelu listu dogovorenih — bez ranije izabrane
                    // grupe i teksta pretrage.
                    setFilterArtikala("dogovoreni");
                    setOdabranaGrupa(null);
                    setPretragaArtikala("");
                  }}
                  disabled={!imaDogovorenihArtikala}
                  className={`px-2 py-0.5 rounded-full text-[9px] font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                    filterArtikala === "dogovoreni"
                      ? "text-white"
                      : "text-gray-500 dark:text-[#7d7498] enabled:hover:text-gray-700 dark:enabled:hover:text-[#c5bfd8]"
                  }`}
                  style={
                    filterArtikala === "dogovoreni"
                      ? { background: PRIMARY }
                      : {}
                  }
                >
                  Istorija
                </button>
                <button
                  onClick={() => {
                    // Cijela lista artikala sa dogovorenim rabatom — bez ranije
                    // izabrane grupe i teksta pretrage.
                    setFilterArtikala("rabati");
                    setOdabranaGrupa(null);
                    setPretragaArtikala("");
                  }}
                  disabled={!imaRabatArtikala}
                  title="Artikli sa dogovorenim rabatom za izabranog partnera"
                  className={`px-2 py-0.5 rounded-full text-[9px] font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                    filterArtikala === "rabati"
                      ? "text-white"
                      : "text-gray-500 dark:text-[#7d7498] enabled:hover:text-gray-700 dark:enabled:hover:text-[#c5bfd8]"
                  }`}
                  style={
                    filterArtikala === "rabati" ? { background: PRIMARY } : {}
                  }
                >
                  Rabati
                </button>
              </div>
              )}
            </div>

            {/* Pretraga */}
            <div className="px-2 py-1.5 border-b border-gray-100 dark:border-[#2d2648] flex-shrink-0">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  placeholder="Pretraži artikle..."
                  value={pretragaArtikala}
                  onChange={(e) => setPretragaArtikala(e.target.value)}
                  className="w-full pl-7 pr-2 py-1 text-sm border border-gray-200 dark:border-[#3a3158] rounded-lg bg-[#faf9fc] dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6] focus:outline-none focus:border-purple-400"
                />
              </div>
            </div>

            {/* Grupe — horizontalni scroll */}
            {grupe.length > 0 && (
              <div className="flex gap-1 px-2 py-1.5 overflow-x-auto border-b border-gray-100 dark:border-[#2d2648] flex-shrink-0 scrollbar-none">
                <button
                  onClick={() => setOdabranaGrupa(null)}
                  className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all ${
                    odabranaGrupa === null
                      ? "text-white"
                      : "bg-gray-100 dark:bg-[#2a2340] text-gray-500 dark:text-[#7d7498] hover:bg-[#ede8f5] dark:hover:bg-[#2d2648]"
                  }`}
                  style={odabranaGrupa === null ? { background: PRIMARY } : {}}
                >
                  Sve
                </button>
                {grupe.map((g) => (
                  <button
                    key={g.sifra_grupe}
                    onClick={() =>
                      setOdabranaGrupa(
                        odabranaGrupa === String(g.sifra_grupe)
                          ? null
                          : String(g.sifra_grupe),
                      )
                    }
                    className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all ${
                      odabranaGrupa === String(g.sifra_grupe)
                        ? "text-white"
                        : "bg-gray-100 dark:bg-[#2a2340] text-gray-500 dark:text-[#7d7498] hover:bg-[#ede8f5] dark:hover:bg-[#2d2648]"
                    }`}
                    style={
                      odabranaGrupa === String(g.sifra_grupe)
                        ? { background: PRIMARY }
                        : {}
                    }
                  >
                    {g.naziv_grupe}
                  </button>
                ))}
              </div>
            )}

            {/* Lista artikala — filter "Dogovoreni" ima posebnu pozadinu */}
            <div
              className={`flex-1 overflow-y-auto ${
                (filterArtikala === "dogovoreni" ||
                  filterArtikala === "rabati") &&
                !rezimUsluga
                  ? "bg-amber-50 dark:bg-amber-950/20"
                  : ""
              }`}
            >
              {/* Header kolona — unutar skrola, da se poravna sa kolonama i kad
                  se pojavi scrollbar */}
              <div className="sticky top-0 z-10 flex items-center gap-2 px-2.5 py-1 bg-[#f4f1f9] dark:bg-[#1e1a2d] border-b border-gray-100 dark:border-[#2d2648]">
                <span className="min-w-0 flex-1 text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                  Naziv artikla
                </span>
                <span
                  className={`w-20 flex-shrink-0 text-right text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide ${prikaziRabat || prikaziIstoriju ? "" : "mr-12"}`}
                >
                  Količina
                </span>
                {prikaziIstoriju && (
                  <>
                    <span className="w-20 flex-shrink-0 text-right text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                      Zadnji put
                    </span>
                    <span className="w-16 flex-shrink-0 text-right text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                      Zad. cij.
                    </span>
                    <span className="w-12 flex-shrink-0 text-right text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                      Rabat
                    </span>
                  </>
                )}
                {prikaziRabat && (
                  <>
                    <span className="w-16 flex-shrink-0 text-right text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                      Akt. VPC
                    </span>
                    <span className="w-12 flex-shrink-0 text-right text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                      Rabat
                    </span>
                  </>
                )}
                <span className="w-16 flex-shrink-0 text-right text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                  VPC
                </span>
              </div>
              {loadingArtikli ? (
                <div className="flex items-center justify-center py-8 gap-1.5 text-gray-400">
                  <Loader2 size={14} className="animate-spin" />
                </div>
              ) : filtriranihArtikli.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 gap-1 text-gray-400 dark:text-[#5f5878]">
                  <Package
                    size={20}
                    className="text-gray-300 dark:text-[#3a3158]"
                  />
                  <span className="text-[11px]">Nema artikala</span>
                </div>
              ) : (
                filtriranihArtikli.map((a) => {
                  // Na računu usluga artikal bez stanja nije blokiran.
                  const nemaStanje =
                    !rezimUsluga && Number(a.kolicina_proizvoda) <= 0;
                  const nivelacija = nivelacijeMap.get(
                    String(a.sifra_proizvoda),
                  );
                  // Uz filter "Istorija": zadnja kupovina ovog artikla.
                  const istorijaArtikla =
                    istorijaPoArtiklu.get(String(a.sifra_proizvoda)) ?? null;
                  // Uz filter "Rabati": aktuelni VPC, rabat kupca i VPC po rabatu.
                  const vpcKatalogArtikla = Number(a.vpc) || 0;
                  const rabatArtikla =
                    rabatPoArtiklu.get(String(a.sifra_proizvoda)) ?? null;
                  const vpcPoRabatu =
                    Math.round(
                      vpcKatalogArtikla * (1 - (rabatArtikla ?? 0) / 100) * 100,
                    ) / 100;
                  return (
                    <div
                      key={a.sifra_proizvoda}
                      onClick={() => !nemaStanje && handleKlikArtikl(a)}
                      onContextMenu={(e) => {
                        if (prikaziRabat && rabatArtikla != null) {
                          e.preventDefault();
                          setRabatGreska(null);
                          setRabatZaIzmjenu({
                            artikal: a,
                            rabat: rabatArtikla.toFixed(2),
                            aktivno: true,
                          });
                          return;
                        }
                        if (Number(a.kolicina_proizvoda) > 0) {
                          e.preventDefault();
                          setArtikalZaNivelisanje(a);
                        }
                      }}
                      title={
                        nivelacija
                          ? `Privremena nivelacija — originalna cijena ${Number(nivelacija.cijena_bazna).toFixed(2)} KM, trenutno ${Number(nivelacija.cijena_trenutna).toFixed(2)} KM`
                          : undefined
                      }
                      className={`px-2.5 py-1.5 border-b border-gray-50 dark:border-[#2a2340] transition-colors ${
                        nemaStanje
                          ? "opacity-40 cursor-not-allowed bg-gray-50 dark:bg-[#1c1828]"
                          : nivelacija
                            ? "bg-sky-50/70 dark:bg-sky-950/30 hover:bg-sky-100 dark:hover:bg-sky-950/50 cursor-pointer"
                            : "hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648] cursor-pointer"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span
                              className="text-sm font-semibold leading-tight truncate"
                              style={{ color: PRIMARY }}
                            >
                              {a.naziv_proizvoda}
                            </span>
                            {nemaStanje && (
                              <Ban
                                size={10}
                                className="flex-shrink-0 text-red-400"
                              />
                            )}
                          </div>
                          <div className="text-xs text-gray-400 dark:text-[#5f5878] mt-0.5 truncate">
                            ({a.sifra_proizvoda}) · {a.jm}
                          </div>
                        </div>
                        <div
                          className={`w-20 flex-shrink-0 text-right text-[13px] font-bold whitespace-nowrap ${prikaziRabat || prikaziIstoriju ? "" : "mr-12"}`}
                          style={{ color: nemaStanje ? undefined : ACCENT }}
                        >
                          {Number(a.kolicina_proizvoda).toFixed(3)}
                        </div>
                        {prikaziIstoriju && (
                          <>
                            <div
                              className="w-20 flex-shrink-0 text-right text-[13px] whitespace-nowrap text-gray-600 dark:text-[#c5bfd8]"
                              title={
                                istorijaArtikla
                                  ? `Ukupno uzeto: ${istorijaArtikla.ukupnaKolicina.toFixed(3)} ${a.jm} na ${istorijaArtikla.brojRacuna} račun(a)`
                                  : undefined
                              }
                            >
                              {istorijaArtikla
                                ? datumDMY(istorijaArtikla.zadnjiDatum)
                                : ""}
                            </div>
                            <div className="w-16 flex-shrink-0 text-right text-sm font-bold whitespace-nowrap text-gray-700 dark:text-[#c5bfd8]">
                              {istorijaArtikla
                                ? istorijaArtikla.zadnjaCijena.toFixed(2)
                                : ""}
                            </div>
                            <div className="w-12 flex-shrink-0 text-right text-[13px] font-bold whitespace-nowrap text-red-500">
                              {istorijaArtikla
                                ? `${istorijaArtikla.zadnjiRabat.toFixed(2)}%`
                                : ""}
                            </div>
                          </>
                        )}
                        {prikaziRabat && (
                          <>
                            <div className="w-16 flex-shrink-0 text-right text-sm font-bold whitespace-nowrap text-gray-500 dark:text-[#7d7498]">
                              {vpcKatalogArtikla.toFixed(2)}
                            </div>
                            <div className="w-12 flex-shrink-0 text-right text-[13px] font-bold whitespace-nowrap text-red-500">
                              {rabatArtikla != null
                                ? `${rabatArtikla.toFixed(2)}%`
                                : ""}
                            </div>
                          </>
                        )}
                        <div className="w-16 flex-shrink-0 flex flex-col items-end gap-1">
                          <div
                            className="text-sm font-bold whitespace-nowrap"
                            style={{ color: PRIMARY }}
                          >
                            {prikaziRabat
                              ? vpcPoRabatu.toFixed(2)
                              : typeof a.vpc === "number"
                                ? a.vpc.toFixed(2)
                                : a.vpc}
                          </div>
                          {nivelacija && (
                            <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sky-500 text-white text-[9px] font-bold uppercase tracking-wide shadow-sm animate-pulse">
                              <Percent size={9} />
                              Nivel.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Desni panel — stavke računa */}
          <div className="flex-1 min-w-0 flex flex-col bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm overflow-hidden">
            {/* Lista stavki — 2/3 visine, tabela sa sticky headerom (mnogo kolona -> horizontalni scroll).
              Header se prikazuje uvijek, i kad nema stavki. */}
            <div className="relative overflow-auto" style={{ flex: 2 }}>
              {spremanjeLoading && (
                <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-white/90 dark:bg-[#1a1528]/90 backdrop-blur-sm">
                  <Loader2
                    size={32}
                    className="animate-spin"
                    style={{ color: PRIMARY }}
                  />
                  <div className="flex flex-col gap-1.5">
                    {KORACI_CUVANJA.map((naziv, i) => {
                      const korak = i + 1;
                      const zavrsen = korakCuvanja > korak;
                      const aktivan = korakCuvanja === korak;
                      return (
                        <div
                          key={korak}
                          className={`flex items-center gap-2 text-xs ${
                            aktivan
                              ? "font-bold"
                              : zavrsen
                                ? "text-gray-400 dark:text-[#5f5878]"
                                : "text-gray-300 dark:text-[#3a3158]"
                          }`}
                          style={aktivan ? { color: PRIMARY } : undefined}
                        >
                          {zavrsen ? (
                            <CheckCircle2
                              size={13}
                              className="text-emerald-500 flex-shrink-0"
                            />
                          ) : aktivan ? (
                            <Loader2
                              size={13}
                              className="animate-spin flex-shrink-0"
                            />
                          ) : (
                            <span className="inline-block w-[13px] h-[13px] rounded-full border border-gray-300 dark:border-[#3a3158] flex-shrink-0" />
                          )}
                          {naziv}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="sticky top-0 z-10 bg-[#f4f1f9] dark:bg-[#1e1a2d] text-gray-500 dark:text-[#7d7498]">
                    <th className="text-left px-3 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648]">
                      Naziv artikla
                    </th>
                    <th className="w-8 border-b border-gray-200 dark:border-[#2d2648]" />
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-16">
                      Kol.
                    </th>
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-16">
                      VPC
                    </th>
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-16">
                      VPC 1
                    </th>
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-16">
                      VPC 2
                    </th>
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-16">
                      VPC 3
                    </th>
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-16">
                      Osnova
                    </th>
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-20">
                      Vrijednost
                    </th>
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-16">
                      PDV
                    </th>
                    <th className="text-right px-2 py-2 font-semibold uppercase tracking-wide border-b border-gray-200 dark:border-[#2d2648] w-20">
                      Ukupno
                    </th>
                    <th className="w-9 border-b border-gray-200 dark:border-[#2d2648]" />
                  </tr>
                </thead>
                <tbody>
                  {stavke.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-10">
                        <div className="flex flex-col items-center justify-center gap-2 text-gray-300 dark:text-[#3a3158]">
                          <Package size={28} />
                          <span className="text-sm">Nema stavki</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    stavke.map((s, i) => {
                      const dogovorena = jeDogovorenaCijenaZaStavku(s);
                      return (
                        <tr
                          key={s.sifra_proizvoda}
                          className={`border-b border-gray-50 dark:border-[#2a2340] ${i % 2 === 1 ? "bg-[#faf9fc] dark:bg-[#1e1a2d]" : ""}`}
                        >
                          <td className="px-3 py-2 min-w-0">
                            <div
                              className="text-sm font-semibold truncate"
                              style={{ color: PRIMARY }}
                            >
                              {s.naziv_proizvoda}
                            </div>
                            <div className="text-xs text-gray-400 dark:text-[#5f5878]">
                              {s.sifra_proizvoda} · {s.jm}
                            </div>
                          </td>
                          <td className="px-1 py-2 text-center">
                            <button
                              onClick={() => handleIzmijeniStavku(s)}
                              className="p-1 rounded-lg text-gray-400 dark:text-[#7d7498] hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648] hover:text-gray-600 dark:hover:text-[#c5bfd8] transition-all"
                              title="Izmijeni stavku"
                            >
                              <Pencil size={13} />
                            </button>
                          </td>
                          <td className="px-2 py-2 text-right text-sm font-medium text-gray-700 dark:text-[#c5bfd8]">
                            {s.kolicina.toFixed(3)}
                          </td>
                          <td className="px-2 py-2 text-right text-sm text-gray-700 dark:text-[#c5bfd8]">
                            {s.vpc.toFixed(2)}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <div
                              className={`text-sm ${dogovorena ? "font-semibold text-red-500" : "text-gray-700 dark:text-[#c5bfd8]"}`}
                            >
                              {s.vpc1.toFixed(2)}
                            </div>
                            {dogovorena ? (
                              <div className="text-[10px] text-red-500">
                                ugov.
                              </div>
                            ) : (
                              <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                                {s.rab1.toFixed(2)}%
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <div className="text-sm text-gray-700 dark:text-[#c5bfd8]">
                              {s.vpc2.toFixed(2)}
                            </div>
                            <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                              {s.rab2.toFixed(2)}%
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right">
                            <div className="text-sm text-gray-700 dark:text-[#c5bfd8]">
                              {s.vpc3.toFixed(2)}
                            </div>
                            <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                              {s.rab3.toFixed(2)}%
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right">
                            <div
                              className="text-sm font-extrabold"
                              style={{ color: PRIMARY }}
                            >
                              {s.osnova.toFixed(2)}
                            </div>
                            {/* MPC — informativno, VPC (osnova) + PDV, nije stvarna cijena stavke. */}
                            <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                              {(s.osnova * (1 + STOPA_PDV)).toFixed(2)}
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right">
                            <div className="text-sm text-gray-700 dark:text-[#c5bfd8]">
                              {s.vrednost.toFixed(2)}
                            </div>
                            <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                              {((s.vpc - s.osnova) * s.kolicina).toFixed(2)} KM
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right text-sm text-gray-700 dark:text-[#c5bfd8]">
                            {s.pdv.toFixed(2)}
                          </td>
                          <td
                            className="px-2 py-2 text-right text-sm font-bold"
                            style={{ color: PRIMARY }}
                          >
                            {s.ukupno.toFixed(2)}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              onClick={() =>
                                handleUkloniStavku(s.sifra_proizvoda)
                              }
                              className="flex-shrink-0 p-1.5 rounded-lg transition-all hover:brightness-110"
                              style={{ background: PRIMARY }}
                              title="Ukloni stavku"
                            >
                              <Trash2 size={13} className="text-white" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Linija + ukupno — 1/3 visine */}
            <div
              className="border-t-2 border-gray-200 dark:border-[#2d2648] flex flex-col"
              style={{ flex: 1 }}
            >
              <div
                className="flex items-center justify-between px-6 gap-3"
                style={{ paddingTop: 10, paddingBottom: 10 }}
              >
                <button
                  onClick={handlePonistiSve}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                  title="Poništi sve trenutno uneseno (partner, stavke, teren, napomena)"
                >
                  <RotateCcw size={14} />
                  Poništi sve
                </button>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-gray-400 dark:text-[#5f5878] font-semibold uppercase tracking-wide">
                      Ukupno za platiti
                    </span>
                    <span
                      className="text-xl font-bold"
                      style={{ color: PRIMARY }}
                    >
                      {ukupnoRacun.toFixed(2)} KM
                    </span>
                  </div>
                  <button
                    onClick={() => handleKlikSacuvaj(false)}
                    disabled={stavke.length === 0 || spremanjeLoading}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:brightness-100"
                    style={{ background: PRIMARY }}
                  >
                    {spremanjeLoading ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={15} />
                    )}
                    Samo sačuvaj
                  </button>
                  <button
                    onClick={() => handleKlikSacuvaj(true)}
                    disabled={stavke.length === 0 || spremanjeLoading}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:brightness-100"
                    style={{ background: ACCENT }}
                  >
                    {spremanjeLoading ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Printer size={15} />
                    )}
                    Sačuvaj i štampaj
                  </button>
                  <label
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-[#7d7498] select-none cursor-pointer"
                    title="Kad je uključeno, A5 obrazac se šalje direktno na izabrani štampač, bez otvaranja prozora za štampu"
                  >
                    <input
                      type="checkbox"
                      checked={stampajDirektno}
                      onChange={(e) => setStampajDirektno(e.target.checked)}
                      className="accent-purple-600"
                    />
                    Direktno
                  </label>
                  <label
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-[#7d7498] select-none cursor-pointer"
                    title="Kad je isključeno, ESIR uređaj neće sam odštampati fiskalni isječak (parametar 'print' u zahtjevu ka ESIR-u) — ne utiče na A4/A5 štampu iz aplikacije"
                  >
                    <input
                      type="checkbox"
                      checked={stampajFiskalniIsjecak}
                      onChange={(e) =>
                        setStampajFiskalniIsjecak(e.target.checked)
                      }
                      className="accent-purple-600"
                    />
                    Fiskalni isječak
                  </label>
                  <span className="text-sm text-gray-400 dark:text-[#5f5878] font-semibold">
                    Broj stavki:{" "}
                    <span style={{ color: PRIMARY }}>{stavke.length}</span>
                  </span>
                </div>
              </div>
              {(spremanjeGreska ||
                spremanjeUpozorenje ||
                posljednjiBrojFiskalnog) && (
                <div className="px-6 pb-2 flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    {spremanjeGreska && (
                      <span className="text-xs font-medium text-red-500">
                        {spremanjeGreska}
                      </span>
                    )}
                    {spremanjeUpozorenje && (
                      <span className="text-xs font-medium text-amber-500">
                        {spremanjeUpozorenje}
                      </span>
                    )}
                  </div>
                  {posljednjiBrojFiskalnog && (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-right flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setPosljednjiBrojFiskalnog(null)}
                        title="Sakrij poruku"
                        className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 text-gray-400 dark:text-[#7d7498]"
                      >
                        <X size={12} />
                      </button>
                      <span style={{ color: PRIMARY }}>
                        Fiskalni račun: {posljednjiBrojFiskalnog}
                      </span>
                    </span>
                  )}
                </div>
              )}
              <div className="border-t-2 border-gray-200 dark:border-[#2d2648]" />

              <div
                className="flex gap-3 px-4 flex-shrink-0"
                style={{ marginTop: 5 }}
              >
                {/* Prva trećina — istorija računa */}
                <div className="w-1/3">
                  {odabraniPartner && (
                    <>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <History size={11} style={{ color: PRIMARY }} />
                        <span className="text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                          Poslednji računi partnera
                        </span>
                      </div>
                      {loadingIstorijaRacuna ? (
                        <div className="flex items-center gap-1.5 text-gray-400 text-[11px] py-1">
                          <Loader2 size={12} className="animate-spin" />
                          Učitavanje...
                        </div>
                      ) : istorijaRacuna.length === 0 ? (
                        <div className="text-[11px] text-gray-400 dark:text-[#5f5878] py-1">
                          Nema ranijih računa
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          {istorijaRacuna.map((r) => (
                            <button
                              key={r.sifra_tabele}
                              onClick={() => handleKlikRacunIstorija(r)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#f4f1f9] dark:bg-[#1e1a2d] hover:bg-[#ede8f5] dark:hover:bg-[#2d2648] transition-all text-left"
                            >
                              <div
                                className="text-[11px] font-bold truncate"
                                style={{ color: PRIMARY }}
                              >
                                {formatOznakaRacuna(r)}
                              </div>
                              <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                                {formatDatumRacuna(r.datum_racuna)}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Druga trećina — napomena */}
                <div className="w-1/3">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <StickyNote size={11} style={{ color: PRIMARY }} />
                    <span className="text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                      Napomena
                    </span>
                  </div>
                  <textarea
                    value={napomena}
                    onChange={(e) => setNapomena(e.target.value)}
                    placeholder="Unesite napomenu..."
                    rows={5}
                    className="w-full px-2 py-1 text-[11px] border border-gray-200 dark:border-[#3a3158] rounded-lg bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] placeholder:text-gray-300 dark:placeholder:text-[#5f5878] focus:outline-none focus:border-[#785E9E] focus:ring-1 focus:ring-[#785E9E]/20 resize-none"
                  />
                </div>

                {/* Treća trećina — podgrupa računa + valuta računa */}
                <div className="w-1/3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <Tag size={11} style={{ color: PRIMARY }} />
                        <span className="text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                          Podgrupa računa
                        </span>
                      </div>
                      <select
                        value={odabranaPodgrupa?.sifra_podgrupe ?? ""}
                        onChange={(e) => {
                          const podgrupa =
                            podgrupeRacuna.find(
                              (p) =>
                                String(p.sifra_podgrupe) === e.target.value,
                            ) ?? null;
                          if (!dozvoljenPrelazNaPodgrupu(podgrupa)) return;
                          // Promjena na podgrupu bez PDV-a briše sve trenutno uneseno —
                          // prvo se pita za potvrdu (izbornik ostaje na staroj vrijednosti
                          // dok korisnik ne potvrdi, jer se odabranaPodgrupa ne mijenja ovdje).
                          if (podgrupa?.obracunava_se_pdv === 1) {
                            setPodgrupaZaPotvrdu(podgrupa);
                          } else {
                            setOdabranaPodgrupa(podgrupa);
                          }
                        }}
                        disabled={loadingPodgrupeRacuna}
                        className="w-full px-2 py-1.5 text-[11px] border border-gray-200 dark:border-[#3a3158] rounded-lg bg-white dark:bg-[#1e1a2d] text-gray-800 dark:text-[#ede9f6] focus:outline-none focus:border-[#785E9E] focus:ring-1 focus:ring-[#785E9E]/20"
                      >
                        {podgrupeRacuna.length === 0 && (
                          <option value="">
                            {loadingPodgrupeRacuna
                              ? "Učitavanje..."
                              : "Nema podgrupa"}
                          </option>
                        )}
                        {podgrupeRacuna.map((p) => (
                          <option
                            key={p.sifra_podgrupe}
                            value={p.sifra_podgrupe}
                          >
                            {p.opis_podgrupe} ({p.sifra_podgrupe})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-semibold text-gray-500 dark:text-[#7d7498] uppercase tracking-wide">
                          Valuta računa
                        </span>
                        {odabraniPartner && (
                          <span className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                            ({Number(odabraniPartner.dogovorena_valuta) || 0}{" "}
                            dana)
                          </span>
                        )}
                      </div>
                      <div
                        className="relative cursor-pointer"
                        onClick={() => {
                          const input = datumValuteRef.current;
                          if (!input) return;
                          if (typeof input.showPicker === "function") {
                            input.showPicker();
                          } else {
                            input.focus();
                          }
                        }}
                      >
                        <input
                          ref={datumValuteRef}
                          type="date"
                          value={datumValute}
                          onChange={(e) => setDatumValute(e.target.value)}
                          style={{ color: "transparent" }}
                          className="w-full px-2 py-1.5 text-[11px] border border-gray-200 dark:border-[#3a3158] rounded-lg bg-white dark:bg-[#1e1a2d] focus:outline-none focus:border-[#785E9E] focus:ring-1 focus:ring-[#785E9E]/20 cursor-pointer"
                        />
                        <div className="absolute inset-0 flex items-center px-2 text-[11px] text-gray-800 dark:text-[#ede9f6] pointer-events-none">
                          {formatDatumDMY(datumValute) ?? "Izaberite datum"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleOtvoriModalNarudzbe}
                    disabled={odabraniTeren === null}
                    className="mt-1.5 w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-white transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:brightness-100"
                    style={{ background: ACCENT }}
                  >
                    <ClipboardCheck size={12} />
                    Završene narudžbe
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* kraj flex-col wrapper */}

      {/* Modal izmjena rabata kupca (desni klik uz filter "Rabati") */}
      {rabatZaIzmjenu &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !rabatCuvanje)
                setRabatZaIzmjenu(null);
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[420px] overflow-hidden">
              <div
                className="px-5 py-3 flex items-center gap-3"
                style={{ background: PRIMARY }}
              >
                <Percent size={18} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base truncate">
                  {rabatZaIzmjenu.artikal.naziv_proizvoda}
                </span>
                <button
                  onClick={() => setRabatZaIzmjenu(null)}
                  disabled={rabatCuvanje}
                  className="ml-auto text-white/80 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
              {(() => {
                const vpc = Number(rabatZaIzmjenu.artikal.vpc) || 0;
                const r = Number(rabatZaIzmjenu.rabat.replace(",", "."));
                const cijena =
                  Number.isFinite(r) && r > 0 && r < 100
                    ? (Math.round(vpc * (1 - r / 100) * 100) / 100).toFixed(2)
                    : "—";
                return (
                  <div className="p-5 flex flex-col gap-3 text-sm">
                    <div className="text-gray-500 dark:text-[#7d7498]">
                      {odabraniPartner?.naziv_partnera} · šifra{" "}
                      {rabatZaIzmjenu.artikal.sifra_proizvoda}
                    </div>
                    <div className="grid grid-cols-3 gap-3 items-end">
                      <div>
                        <div className="text-[10px] font-semibold uppercase text-gray-500 dark:text-[#7d7498]">
                          Akt. VPC
                        </div>
                        <div className="font-bold text-gray-800 dark:text-[#ede9f6]">
                          {vpc.toFixed(2)}
                        </div>
                      </div>
                      <label>
                        <div className="text-[10px] font-semibold uppercase text-gray-500 dark:text-[#7d7498]">
                          Rabat (%)
                        </div>
                        <input
                          type="text"
                          inputMode="decimal"
                          autoFocus
                          value={rabatZaIzmjenu.rabat}
                          disabled={!rabatZaIzmjenu.aktivno || rabatCuvanje}
                          onChange={(e) =>
                            setRabatZaIzmjenu({
                              ...rabatZaIzmjenu,
                              rabat: e.target.value,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void sacuvajIzmjenuRabata();
                          }}
                          className="w-full px-2 py-1 text-right border border-gray-200 dark:border-[#3a3158] rounded-lg bg-[#faf9fc] dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6] focus:outline-none focus:border-purple-400 disabled:opacity-50"
                        />
                      </label>
                      <div className="text-right">
                        <div className="text-[10px] font-semibold uppercase text-gray-500 dark:text-[#7d7498]">
                          VPC po rabatu
                        </div>
                        <div className="font-bold text-red-500">{cijena}</div>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer select-none text-gray-700 dark:text-[#c5bfd8]">
                      <input
                        type="checkbox"
                        checked={!rabatZaIzmjenu.aktivno}
                        disabled={rabatCuvanje}
                        onChange={(e) =>
                          setRabatZaIzmjenu({
                            ...rabatZaIzmjenu,
                            aktivno: !e.target.checked,
                          })
                        }
                      />
                      Rabat više nije aktivan
                    </label>
                    {rabatGreska && (
                      <div className="text-red-500 text-xs">{rabatGreska}</div>
                    )}
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        onClick={() => setRabatZaIzmjenu(null)}
                        disabled={rabatCuvanje}
                        className="px-4 py-1.5 rounded-lg text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] bg-gray-100 dark:bg-[#2a2340] hover:bg-gray-200 dark:hover:bg-[#2d2648]"
                      >
                        Odustani
                      </button>
                      <button
                        onClick={() => void sacuvajIzmjenuRabata()}
                        disabled={rabatCuvanje}
                        className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white flex items-center gap-1.5 disabled:opacity-60"
                        style={{
                          background: rabatZaIzmjenu.aktivno ? PRIMARY : "#dc2626",
                        }}
                      >
                        {rabatCuvanje && (
                          <Loader2 size={14} className="animate-spin" />
                        )}
                        {rabatZaIzmjenu.aktivno ? "Sačuvaj" : "Deaktiviraj"}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>,
          document.body,
        )}

      {/* Modal nivelisanje cijena */}
      {artikalZaNivelisanje &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setArtikalZaNivelisanje(null);
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[576px] overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: PRIMARY }}
              >
                <Package size={18} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base truncate">
                  {artikalZaNivelisanje.naziv_proizvoda}
                </span>
                <span className="ml-auto flex-shrink-0 px-2 py-0.5 rounded-lg bg-white/20 text-white text-xs font-semibold">
                  {artikalZaNivelisanje.jm}
                </span>
              </div>
              {(() => {
                const jeVecIzabran = stavke.some(
                  (s) =>
                    s.sifra_proizvoda === artikalZaNivelisanje.sifra_proizvoda,
                );
                return (
                  <>
                    <div className="px-6 py-5 space-y-4">
                      {jeVecIzabran ? (
                        <div className="flex items-start gap-2.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-4 py-3">
                          <Ban
                            size={16}
                            className="text-red-500 flex-shrink-0 mt-0.5"
                          />
                          <p className="text-sm text-red-600 dark:text-red-400">
                            Ovaj proizvod je već dodan kao stavka na računu.
                            Nivelisanje cijena nije moguće izvršiti dok se
                            stavka ne ukloni iz liste.
                          </p>
                        </div>
                      ) : (
                        <p className="text-sm text-gray-600 dark:text-[#c5bfd8]">
                          Da li želite da izvršite{" "}
                          <span
                            className="font-semibold"
                            style={{ color: PRIMARY }}
                          >
                            nivelisanje cijena
                          </span>{" "}
                          za navedeni proizvod?
                        </p>
                      )}
                      <div className="grid grid-cols-4 gap-3">
                        <div className="rounded-xl bg-[#f4f1f9] dark:bg-[#1e1a2d] px-4 py-3">
                          <div className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878] font-semibold mb-1">
                            Šifra
                          </div>
                          <div className="text-sm font-bold text-gray-700 dark:text-[#ede9f6]">
                            {artikalZaNivelisanje.sifra_proizvoda}
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#f4f1f9] dark:bg-[#1e1a2d] px-4 py-3">
                          <div className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878] font-semibold mb-1">
                            VPC
                          </div>
                          <div className="text-sm font-bold text-gray-700 dark:text-[#ede9f6]">
                            {typeof artikalZaNivelisanje.vpc === "number"
                              ? artikalZaNivelisanje.vpc.toFixed(2)
                              : artikalZaNivelisanje.vpc}{" "}
                            KM
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#f4f1f9] dark:bg-[#1e1a2d] px-4 py-3">
                          <div className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878] font-semibold mb-1">
                            MPC
                          </div>
                          <div
                            className="text-sm font-bold"
                            style={{ color: PRIMARY }}
                          >
                            {typeof artikalZaNivelisanje.mpc === "number"
                              ? artikalZaNivelisanje.mpc.toFixed(2)
                              : artikalZaNivelisanje.mpc}{" "}
                            KM
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#f4f1f9] dark:bg-[#1e1a2d] px-4 py-3">
                          <div className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878] font-semibold mb-1">
                            Količina
                          </div>
                          <div className="text-sm font-bold text-gray-700 dark:text-[#ede9f6]">
                            {Number(
                              artikalZaNivelisanje.kolicina_proizvoda,
                            ).toFixed(3)}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-3 px-6 pb-5">
                      {jeVecIzabran ? (
                        <button
                          onClick={() => setArtikalZaNivelisanje(null)}
                          className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all"
                          style={{ background: PRIMARY }}
                        >
                          Razumijem
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => setArtikalZaNivelisanje(null)}
                            className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#261f38] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all"
                          >
                            Ne
                          </button>
                          <button
                            onClick={() => {
                              const vpc =
                                typeof artikalZaNivelisanje.vpc === "number"
                                  ? artikalZaNivelisanje.vpc
                                  : parseFloat(
                                      String(artikalZaNivelisanje.vpc),
                                    ) || 0;
                              const mpc =
                                typeof artikalZaNivelisanje.mpc === "number"
                                  ? artikalZaNivelisanje.mpc
                                  : parseFloat(
                                      String(artikalZaNivelisanje.mpc),
                                    ) || 0;
                              setNovaVpc(vpc.toFixed(2));
                              setNovaMpc(mpc.toFixed(2));
                              setNivelacijaGreska(null);
                              setArtikalZaCijenu(artikalZaNivelisanje);
                              setArtikalZaNivelisanje(null);
                            }}
                            className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all"
                            style={{ background: ACCENT }}
                          >
                            Da
                          </button>
                        </>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>,
          document.body,
        )}

      {/* Upozorenje nakon uvoza sa terena — stara tabela dogovorenih cijena se
          ne slaže sa novom tabelom rabata (cijena je određena po novoj). */}
      {uvozRazlikeRabata.length > 0 &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setUvozRazlikeRabata([]);
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-fit max-w-[95vw] max-h-[85vh] flex flex-col overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3 flex-shrink-0"
                style={{ background: "#f59e0b" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  Provjerite rabat kupca
                </span>
              </div>
              <div className="px-6 pt-4 text-sm text-gray-700 dark:text-[#c5bfd8] flex-shrink-0">
                Provjerite da li kupac{" "}
                <b>{odabraniPartner?.naziv_partnera ?? ""}</b> ima pravo na
                rabat i da li je zadana cijena dobra. Cijena na računu je
                određena po novoj tabeli rabata.
              </div>
              <div className="px-6 py-4 overflow-auto">
                <table className="table-auto text-sm">
                  <thead>
                    <tr>
                      {[
                        ["Artikal", false],
                        ["Akt. VPC", true],
                        ["Stara cijena", true],
                        ["Rabat", true],
                        ["Cijena na računu", true],
                      ].map(([naslov, desno]) => (
                        <th
                          key={naslov as string}
                          className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white ${desno ? "text-right" : "text-left"}`}
                          style={{ background: PRIMARY }}
                        >
                          {naslov}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {uvozRazlikeRabata.map((r) => (
                      <tr
                        key={String(r.sifra_proizvoda)}
                        className="border-b border-gray-200 dark:border-[#3a3158] [&>td]:py-1"
                      >
                        <td className="px-3 whitespace-nowrap text-left text-gray-600 dark:text-[#c5bfd8]">
                          {r.naziv_proizvoda}
                          <span className="ml-2 text-[10px] text-gray-400 dark:text-[#5f5878]">
                            {r.sifra_proizvoda}
                          </span>
                        </td>
                        <td className="px-3 whitespace-nowrap text-right text-gray-600 dark:text-[#c5bfd8]">
                          {r.vpc.toFixed(2)}
                        </td>
                        <td className="px-3 whitespace-nowrap text-right text-gray-600 dark:text-[#c5bfd8]">
                          {r.staraCijena.toFixed(2)}
                        </td>
                        <td className="px-3 whitespace-nowrap text-right font-bold text-red-500">
                          {r.rabat != null ? `${r.rabat.toFixed(2)}%` : "nema"}
                        </td>
                        <td className="px-3 whitespace-nowrap text-right font-bold text-gray-800 dark:text-[#ede9f6]">
                          {(r.novaCijena ?? r.vpc).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-6 pb-5 flex-shrink-0">
                <button
                  onClick={() => setUvozRazlikeRabata([])}
                  className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Razumijem
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Pitanje pri potvrdi stavke sa ručno sniženom cijenom — trajni rabat
          za kupca ili samo za ovaj račun. */}
      {pitanjeRabata &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[480px] max-w-[94vw] overflow-hidden">
              <div className="px-6 py-4" style={{ background: PRIMARY }}>
                <div className="font-bold text-white text-base">
                  Povoljnija cijena — trajni ili privremeni rabat?
                </div>
                <div className="text-xs text-white/80 mt-0.5">
                  {pitanjeRabata.naziv}
                  {odabraniPartner ? ` · ${odabraniPartner.naziv_partnera}` : ""}
                </div>
              </div>
              <div className="px-6 py-5 space-y-3">
                <div className="flex items-center justify-between text-sm text-gray-600 dark:text-[#c5bfd8]">
                  <span>VPC (katalog)</span>
                  <span>{pitanjeRabata.vpc.toFixed(2)} KM</span>
                </div>
                <div className="flex items-center justify-between text-sm text-gray-600 dark:text-[#c5bfd8]">
                  <span>Nova cijena (VPC 1)</span>
                  <span className="font-semibold text-gray-800 dark:text-[#ede9f6]">
                    {pitanjeRabata.vpc1.toFixed(2)} KM
                  </span>
                </div>
                <div
                  className="flex items-center justify-between rounded-xl px-4 py-3"
                  style={{ background: `${PRIMARY}1f` }}
                >
                  <span className="text-sm font-semibold" style={{ color: PRIMARY }}>
                    Rabat
                  </span>
                  <span className="text-2xl font-bold" style={{ color: PRIMARY }}>
                    {pitanjeRabata.rabat.toFixed(2)}%
                  </span>
                </div>
                {(() => {
                  const postojeci = artikalZaUnos
                    ? rabatPoArtiklu.get(String(artikalZaUnos.sifra_proizvoda))
                    : undefined;
                  return postojeci != null ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Kupac već ima dogovoreni rabat {postojeci.toFixed(2)}% na
                      ovaj proizvod — "Trajno" ga zamjenjuje novim.
                    </p>
                  ) : null;
                })()}
                <p className="text-xs text-gray-500 dark:text-[#7d7498]">
                  <b>Trajno</b> — rabat se pamti za kupca i nudi se na svakom
                  sljedećem računu. <b>Samo ovaj račun</b> — akcija/jednokratno,
                  ništa se ne pamti.
                </p>
              </div>
              <div className="px-6 pb-5 flex gap-2">
                <button
                  onClick={() => setPitanjeRabata(null)}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-500 dark:text-[#7d7498] border border-gray-200 dark:border-[#3a3158] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all"
                >
                  Nazad
                </button>
                <button
                  autoFocus
                  onClick={() => {
                    setPitanjeRabata(null);
                    handlePotvrdiStavku(false);
                  }}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: "#f59e0b" }}
                >
                  Samo ovaj račun
                </button>
                <button
                  onClick={() => {
                    setPitanjeRabata(null);
                    handlePotvrdiStavku(true);
                  }}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Trajno za kupca
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Provjera cijena i rabata prije čuvanja računa — za ručni unos i za
          uvoz sa terena, jer su stari rabati/dogovorene cijene djelimično ugašeni. */}
      {provjeraCijena &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[900px] max-w-[96vw] max-h-[88vh] overflow-hidden flex flex-col">
              <div
                className="px-6 py-4 flex items-center gap-3 flex-shrink-0"
                style={{ background: "#f59e0b" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <div>
                  <div className="font-bold text-white text-base">
                    Provjerite cijene i rabate prije zaključivanja
                  </div>
                  <div className="text-xs text-white/85 mt-0.5">
                    {odabraniPartner?.naziv_partnera ?? ""} — provjerite da li su
                    rabati pravilno primijenjeni na svaku stavku.
                  </div>
                </div>
              </div>
              <div className="overflow-y-auto flex-1 min-h-0">
                <table className="w-full text-sm">
                  <thead className="sticky top-0">
                    <tr
                      className="bg-[#efeaf6] dark:bg-[#2d2648]"
                      style={{ color: PRIMARY }}
                    >
                      <th className="px-3 py-2 text-left text-xs font-bold uppercase">
                        Proizvod
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-bold uppercase">
                        Kol.
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-bold uppercase">
                        VPC
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-bold uppercase">
                        Cijena
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-bold uppercase">
                        Rabat
                      </th>
                      <th className="px-3 py-2 text-left text-xs font-bold uppercase">
                        Izvor rabata
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {stavke.map((s) => {
                      const ukupniRabat =
                        s.vpc > 0
                          ? Math.round(((s.vpc - s.osnova) / s.vpc) * 10000) / 100
                          : 0;
                      const dogovoreni = rabatPoArtiklu.get(
                        String(s.sifra_proizvoda),
                      );
                      const imaDodatne = s.rab2 > 0 || s.rab3 > 0;
                      let izvor: string;
                      let boja = "text-gray-500 dark:text-[#a99fc2]";
                      if (jeDogovorenaCijenaZaStavku(s)) {
                        izvor = `Dogovoreni rabat kupca${imaDodatne ? " + dodatni rabat" : ""}`;
                        boja = "text-green-600 dark:text-green-400";
                      } else if (s.trajniRabat === true) {
                        izvor = "Novi TRAJNI rabat (pamti se)";
                        boja = "font-semibold";
                      } else if (s.trajniRabat === false) {
                        izvor = "Privremeno — samo ovaj račun";
                        boja = "text-amber-600 dark:text-amber-400";
                      } else if (ukupniRabat > 0) {
                        izvor = "Ručni rabat (VPC 2/3)";
                        boja = "text-amber-600 dark:text-amber-400";
                      } else {
                        izvor = "Bez rabata (VPC)";
                      }
                      const neprimijenjen =
                        dogovoreni != null &&
                        !jeDogovorenaCijenaZaStavku(s) &&
                        s.trajniRabat === undefined;
                      const ispodNabavne =
                        s.nabavna_cijena > 0 && s.osnova < s.nabavna_cijena;
                      return (
                        <tr
                          key={s.sifra_proizvoda}
                          className={`border-t border-gray-100 dark:border-[#2d2648] ${
                            neprimijenjen || ispodNabavne
                              ? "bg-red-50/70 dark:bg-red-500/[0.08]"
                              : ""
                          }`}
                        >
                          <td className="px-3 py-1.5 text-gray-700 dark:text-[#c5bfd8]">
                            {s.naziv_proizvoda}
                          </td>
                          <td className="px-3 py-1.5 text-right text-gray-600 dark:text-[#c5bfd8] whitespace-nowrap">
                            {s.kolicina} {s.jm}
                          </td>
                          <td className="px-3 py-1.5 text-right text-gray-500 dark:text-[#a99fc2]">
                            {s.vpc.toFixed(2)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-semibold text-gray-800 dark:text-[#ede9f6]">
                            {s.osnova.toFixed(2)}
                          </td>
                          <td
                            className="px-3 py-1.5 text-right font-semibold"
                            style={{ color: ukupniRabat > 0 ? PRIMARY : undefined }}
                          >
                            {ukupniRabat > 0 ? `${ukupniRabat.toFixed(2)}%` : "–"}
                          </td>
                          <td className={`px-3 py-1.5 text-xs ${boja}`}>
                            {izvor}
                            {neprimijenjen && (
                              <div className="text-red-600 dark:text-red-400 font-semibold">
                                Kupac ima dogovoreni rabat {dogovoreni.toFixed(2)}% — nije primijenjen!
                              </div>
                            )}
                            {ispodNabavne && (
                              <div className="text-red-600 dark:text-red-400 font-semibold">
                                Ispod nabavne ({s.nabavna_cijena.toFixed(2)})
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-6 py-4 flex justify-end gap-2 flex-shrink-0 border-t border-gray-100 dark:border-[#2d2648]">
                <button
                  onClick={() => setProvjeraCijena(null)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-gray-500 dark:text-[#7d7498] border border-gray-200 dark:border-[#3a3158] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all"
                >
                  Nazad na stavke
                </button>
                <button
                  onClick={() => nastaviNakonProvjereCijena(provjeraCijena.stampaj)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Cijene su provjerene — sačuvaj
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Upozorenje — upis dogovorenih cijena nakon čuvanja računa nije uspio */}
      {dogovorenaCijenaGreska &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDogovorenaCijenaGreska(null);
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[460px] overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: "#f59e0b" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  Dogovoreni rabati nisu sačuvani
                </span>
              </div>
              <div className="px-6 py-5">
                <p className="text-sm text-gray-700 dark:text-[#c5bfd8]">
                  {dogovorenaCijenaGreska}
                </p>
              </div>
              <div className="px-6 pb-5">
                <button
                  onClick={() => setDogovorenaCijenaGreska(null)}
                  className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Razumijem
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Upozorenje — nakon uvoza sa terena, tražena cijena (prijedlog komercijaliste)
          se razlikuje od cijene koja je stvarno stavljena na račun. Informativno,
          operater ništa ne mora mijenjati. */}
      {trazeneCijenePoruka &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setTrazeneCijenePoruka(null);
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[460px] overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: "#f59e0b" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  Predložena tražena cijena sa terena
                </span>
              </div>
              <div className="px-6 py-5">
                <p className="text-xs text-gray-500 dark:text-[#7d7498] mb-3">
                  Komercijalista je predložio drugačiju cijenu za sljedeće
                  proizvode. Cijena na računu NIJE promijenjena — provjeri i po
                  potrebi izmijeni ručno.
                </p>
                <p className="text-sm text-gray-700 dark:text-[#c5bfd8] whitespace-pre-line">
                  {trazeneCijenePoruka}
                </p>
              </div>
              <div className="px-6 pb-5">
                <button
                  onClick={() => setTrazeneCijenePoruka(null)}
                  className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Razumijem
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Uvoz sa terena — cijene ispod nabavne, operater odlučuje za svaku stavku.
          Skriveno dok je otvoren modal za izmjenu stavke. */}
      {uvozIspodNabavne.length > 0 &&
        !artikalZaUnos &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[620px] max-h-[80vh] flex flex-col overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3 flex-shrink-0"
                style={{ background: "#f59e0b" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  Cijena ispod nabavne
                </span>
              </div>
              <div className="px-6 py-4 overflow-y-auto">
                <p className="text-xs text-gray-500 dark:text-[#7d7498] mb-3">
                  Za sljedeće proizvode iz uvoza cijena je ispod nabavne. Odaberi
                  da li je unosiš takvu ili je ispravljaš.
                </p>
                <div className="space-y-2">
                  {uvozIspodNabavne.map((r) => (
                    <div
                      key={r.sifra_proizvoda}
                      className="flex items-center gap-3 py-2 border-b border-gray-100 dark:border-[#2d2648]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-gray-800 dark:text-[#ede9f6] truncate">
                          {r.naziv_proizvoda}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-[#7d7498]">
                          {r.izvor === "dogovorena" ? "Dogovorena" : "VPC"}:{" "}
                          <b className="text-red-500">
                            {r.cijena.toFixed(2)} KM
                          </b>{" "}
                          · Nabavna: {r.nabavna.toFixed(3)} KM
                        </div>
                      </div>
                      <button
                        onClick={() => handleIspraviUvozIspodNabavne(r)}
                        className="flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-700 dark:text-[#c5bfd8] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all"
                      >
                        Ispravi
                      </button>
                      <button
                        onClick={() => handleUnesiUvozIspodNabavne(r)}
                        className="flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:brightness-110"
                        style={{ background: "#f59e0b" }}
                      >
                        Unesi ipak
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Obavještenje (nedovoljno stanje, zabrana prelaza na podgrupu usluga) —
          iznad modala za unos stavke */}
      {obavjestenje &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[10001] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setObavjestenje(null);
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[460px] max-h-[80vh] flex flex-col overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3 flex-shrink-0"
                style={{ background: "#ef4444" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  {obavjestenje.naslov}
                </span>
              </div>
              <div className="px-6 py-5 overflow-y-auto">
                <p className="text-sm text-gray-700 dark:text-[#c5bfd8]">
                  {obavjestenje.poruka}
                </p>
                {obavjestenje.lista && obavjestenje.lista.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {obavjestenje.lista.map((s, i) => (
                      <li
                        key={`${s}-${i}`}
                        className="text-sm font-semibold text-gray-800 dark:text-[#ede9f6]"
                      >
                        • {s}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="px-6 pb-5 flex-shrink-0">
                <button
                  autoFocus
                  onClick={() => setObavjestenje(null)}
                  className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Razumijem
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Ručni unos — potvrda cijene ispod nabavne, iznad modala za unos stavke */}
      {potvrdaIspodNabavne &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[460px] overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: "#f59e0b" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  Cijena ispod nabavne
                </span>
              </div>
              <div className="px-6 py-5 space-y-1">
                {potvrdaIspodNabavne.map((p) => (
                  <p
                    key={p}
                    className="text-sm text-gray-700 dark:text-[#c5bfd8]"
                  >
                    {p}
                  </p>
                ))}
              </div>
              <div className="px-6 pb-5 flex gap-3">
                <button
                  autoFocus
                  onClick={() => setPotvrdaIspodNabavne(null)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Vrati se na unos
                </button>
                <button
                  onClick={() => {
                    setPotvrdaIspodNabavne(null);
                    handlePotvrdiStavku();
                  }}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: "#f59e0b" }}
                >
                  Unesi ipak
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal unos cijena — nivelisanje */}
      {artikalZaCijenu &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setArtikalZaCijenu(null);
                setNovaVpc("");
                setNovaMpc("");
              }
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[576px] overflow-hidden">
              {/* Header */}
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: PRIMARY }}
              >
                <Package size={18} className="text-white flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-white text-base truncate">
                    {artikalZaCijenu.naziv_proizvoda}
                  </div>
                  <div className="text-white/70 text-xs mt-0.5">
                    Šifra: {artikalZaCijenu.sifra_proizvoda} · Kol:{" "}
                    {Number(artikalZaCijenu.kolicina_proizvoda).toFixed(3)}{" "}
                    {artikalZaCijenu.jm}
                  </div>
                </div>
              </div>

              <div className="px-6 py-5 space-y-4">
                <p className="text-sm text-gray-500 dark:text-[#7d7498]">
                  Unesite novu{" "}
                  <b className="text-gray-700 dark:text-[#c5bfd8]">VPC</b> ili{" "}
                  <b className="text-gray-700 dark:text-[#c5bfd8]">MPC</b> —
                  druga cijena se računa automatski{" "}
                  <span className="text-xs">(VPC × 1.17 = MPC)</span>.
                </p>

                <div className="grid grid-cols-2 gap-4">
                  {/* VPC */}
                  <div>
                    <label className="block text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                      VPC (KM)
                      <span className="ml-2 text-xs font-normal text-gray-400">
                        trenutno:{" "}
                        {typeof artikalZaCijenu.vpc === "number"
                          ? artikalZaCijenu.vpc.toFixed(2)
                          : artikalZaCijenu.vpc}
                      </span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={novaVpc}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNovaVpc(val);
                        const num = parseFloat(val);
                        if (!isNaN(num) && num > 0)
                          setNovaMpc(
                            (Math.round(num * 1.17 * 100) / 100).toFixed(2),
                          );
                        else setNovaMpc("");
                      }}
                      autoFocus
                      className={inputClass}
                    />
                  </div>

                  {/* MPC */}
                  <div>
                    <label className="block text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                      MPC (KM)
                      <span className="ml-2 text-xs font-normal text-gray-400">
                        trenutno:{" "}
                        {typeof artikalZaCijenu.mpc === "number"
                          ? artikalZaCijenu.mpc.toFixed(2)
                          : artikalZaCijenu.mpc}
                      </span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={novaMpc}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNovaMpc(val);
                        const num = parseFloat(val);
                        if (!isNaN(num) && num > 0)
                          setNovaVpc(
                            (Math.round((num / 1.17) * 100) / 100).toFixed(2),
                          );
                        else setNovaVpc("");
                      }}
                      className={inputClass}
                    />
                  </div>
                </div>

                {/* Preview + razlike */}
                {novaVpc &&
                  novaMpc &&
                  parseFloat(novaVpc) > 0 &&
                  (() => {
                    const kol = Number(artikalZaCijenu.kolicina_proizvoda) || 0;
                    const staraVpc =
                      typeof artikalZaCijenu.vpc === "number"
                        ? artikalZaCijenu.vpc
                        : parseFloat(String(artikalZaCijenu.vpc)) || 0;
                    const staraMpc =
                      typeof artikalZaCijenu.mpc === "number"
                        ? artikalZaCijenu.mpc
                        : parseFloat(String(artikalZaCijenu.mpc)) || 0;
                    const nVpc = parseFloat(novaVpc) || 0;
                    const nMpc = parseFloat(novaMpc) || 0;
                    const difVpcFin = (nVpc - staraVpc) * kol;
                    const difMpcFin = (nMpc - staraMpc) * kol;
                    const difVpcPct =
                      staraVpc !== 0 ? ((nVpc - staraVpc) / staraVpc) * 100 : 0;
                    const difMpcPct =
                      staraMpc !== 0 ? ((nMpc - staraMpc) / staraMpc) * 100 : 0;
                    const clr = (v: number) =>
                      v > 0 ? "#22c55e" : v < 0 ? "#ef4444" : undefined;
                    const fmt = (v: number) =>
                      (v >= 0 ? "+" : "") + v.toFixed(2);
                    const fmtPct = (v: number) =>
                      (v >= 0 ? "+" : "") + v.toFixed(2) + "%";
                    return (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between rounded-xl bg-[#f4f1f9] dark:bg-[#1e1a2d] px-4 py-3 text-sm">
                          <span className="text-gray-500 dark:text-[#7d7498]">
                            Nova VPC:{" "}
                            <b className="text-gray-700 dark:text-[#c5bfd8]">
                              {novaVpc} KM
                            </b>
                          </span>
                          <span className="text-gray-400">→</span>
                          <span className="text-gray-500 dark:text-[#7d7498]">
                            Nova MPC:{" "}
                            <b style={{ color: PRIMARY }}>{novaMpc} KM</b>
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-xl border border-gray-100 dark:border-[#2d2648] px-4 py-2.5 space-y-0.5">
                            <div className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878] font-semibold">
                              VPC razlika
                            </div>
                            <div className="flex items-center justify-between">
                              <span
                                className="text-sm font-bold"
                                style={{ color: clr(difVpcFin) }}
                              >
                                {fmt(difVpcFin)} KM
                              </span>
                              <span
                                className="text-xs font-semibold"
                                style={{ color: clr(difVpcPct) }}
                              >
                                {fmtPct(difVpcPct)}
                              </span>
                            </div>
                            <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                              {kol.toFixed(3)} × {fmt(nVpc - staraVpc)} KM
                            </div>
                          </div>
                          <div className="rounded-xl border border-gray-100 dark:border-[#2d2648] px-4 py-2.5 space-y-0.5">
                            <div className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-[#5f5878] font-semibold">
                              MPC razlika
                            </div>
                            <div className="flex items-center justify-between">
                              <span
                                className="text-sm font-bold"
                                style={{ color: clr(difMpcFin) }}
                              >
                                {fmt(difMpcFin)} KM
                              </span>
                              <span
                                className="text-xs font-semibold"
                                style={{ color: clr(difMpcPct) }}
                              >
                                {fmtPct(difMpcPct)}
                              </span>
                            </div>
                            <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                              {kol.toFixed(3)} × {fmt(nMpc - staraMpc)} KM
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {nivelacijaGreska && (
                  <div className="text-xs font-medium text-red-500">
                    {nivelacijaGreska}
                  </div>
                )}
              </div>

              <div className="flex gap-3 px-6 pb-5">
                <button
                  onClick={() => {
                    setArtikalZaCijenu(null);
                    setNovaVpc("");
                    setNovaMpc("");
                    setNivelacijaGreska(null);
                  }}
                  disabled={nivelacijaLoading}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#261f38] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all disabled:opacity-40"
                >
                  Odustani
                </button>
                <button
                  disabled={
                    !novaVpc ||
                    !novaMpc ||
                    parseFloat(novaVpc) <= 0 ||
                    nivelacijaLoading
                  }
                  onClick={handleSacuvajNivelaciju}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-40"
                  style={{ background: ACCENT }}
                >
                  {nivelacijaLoading && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  Sačuvaj
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal unos količine */}
      {artikalZaUnos &&
        (() => {
          // Usluga na računu usluga — osnovni VPC unosi operater (vpcRucni),
          // inače kataloški.
          const rucniVpc = jeRucniVpc(artikalZaUnos);
          const vpcKatalog = rucniVpc
            ? parseFloat(vpcRucni) || 0
            : typeof artikalZaUnos.vpc === "number"
              ? artikalZaUnos.vpc
              : parseFloat(String(artikalZaUnos.vpc)) || 0;
          const nabavna =
            typeof artikalZaUnos.nabavna_cijena === "number"
              ? artikalZaUnos.nabavna_cijena
              : parseFloat(String(artikalZaUnos.nabavna_cijena)) || 0;

          const brojVpc1 = parseFloat(vpc1) || 0;
          const brojVpc2 = parseFloat(vpc2) || 0;
          const brojVpc3 = parseFloat(vpc3) || 0;

          // Baza za svaki nivo — prethodni nivo (ili katalog VPC za nivo 1). Rabat N je
          // uvijek razlika između baze i VPC-a tog nivoa: Rabat1 = VPC vs VPC1,
          // Rabat2 = VPC1 vs VPC2, Rabat3 = VPC2 vs VPC3.
          const bazaVpc1 = vpcKatalog;
          const bazaVpc2 = brojVpc1;
          const bazaVpc3 = brojVpc2;

          // Da li VPC1 trenutno odgovara dogovorenoj (posebnoj) cijeni ovog partnera
          // za ovaj artikal — koristi se samo za vizuelno obilježavanje polja
          // crvenim okvirom; ako operater ručno promijeni VPC1, okvir nestaje.
          const rabatKupcaZaUnos = odabraniPartner
            ? rabatPoArtiklu.get(String(artikalZaUnos.sifra_proizvoda))
            : undefined;
          const dogovorenaVpcAktivna =
            rabatKupcaZaUnos != null &&
            Math.abs(
              brojVpc1 - cijenaPoRabatu(vpcKatalog, rabatKupcaZaUnos),
            ) < 0.005;

          const izracunajVpcIzRabata = (baza: number, rab: string) => {
            const r = parseFloat(rab);
            if (baza <= 0 || rab === "" || isNaN(r)) return "";
            return (baza * (1 - r / 100)).toFixed(2);
          };
          const izracunajRabatIzVpc = (baza: number, vpcVrijednost: string) => {
            const v = parseFloat(vpcVrijednost);
            if (baza <= 0 || vpcVrijednost === "" || isNaN(v)) return "";
            return (((baza - v) / baza) * 100).toFixed(2);
          };

          // Promjena bilo kojeg VPC-a ili Rabata "gura" izmjenu naniže kroz naredne
          // nivoe (npr. promjena Rabata 1 mijenja VPC1, pa onda i VPC2/VPC3 jer se
          // oni računaju iz svog rabata i (sad izmijenjene) baze iznad).
          const primijeniVpc3 = (novaVpc2: string) => {
            const broj2 = parseFloat(novaVpc2);
            if (isNaN(broj2)) return;
            setVpc3(izracunajVpcIzRabata(broj2, rab3));
          };
          const primijeniVpc2 = (novaVpc1: string) => {
            const broj1 = parseFloat(novaVpc1);
            if (isNaN(broj1)) return;
            const novaVpc2 = izracunajVpcIzRabata(broj1, rab2);
            setVpc2(novaVpc2);
            primijeniVpc3(novaVpc2);
          };

          // Promjena osnovnog VPC-a (samo račun usluga) — VPC1 ga prati uz
          // zadržan Rabat 1, pa dalje VPC2/VPC3.
          const onVpcRucniChange = (val: string) => {
            setVpcRucni(val);
            const n = parseFloat(val);
            if (isNaN(n)) return;
            const rabat1 = rab1 === "" ? "0.00" : rab1;
            if (rab1 === "") setRab1(rabat1);
            const noviVpc1 = izracunajVpcIzRabata(n, rabat1);
            setVpc1(noviVpc1);
            primijeniVpc2(noviVpc1);
          };

          const onVpc1Change = (val: string) => {
            setVpc1(val);
            setRab1(izracunajRabatIzVpc(bazaVpc1, val));
            primijeniVpc2(val);
          };
          const onRab1Change = (val: string) => {
            setRab1(val);
            const noviVpc1 = izracunajVpcIzRabata(bazaVpc1, val);
            setVpc1(noviVpc1);
            primijeniVpc2(noviVpc1);
          };
          const onVpc2Change = (val: string) => {
            setVpc2(val);
            setRab2(izracunajRabatIzVpc(bazaVpc2, val));
            primijeniVpc3(val);
          };
          const onRab2Change = (val: string) => {
            setRab2(val);
            const noviVpc2 = izracunajVpcIzRabata(bazaVpc2, val);
            setVpc2(noviVpc2);
            primijeniVpc3(noviVpc2);
          };
          const onVpc3Change = (val: string) => {
            setVpc3(val);
            setRab3(izracunajRabatIzVpc(bazaVpc3, val));
          };
          const onRab3Change = (val: string) => {
            setRab3(val);
            setVpc3(izracunajVpcIzRabata(bazaVpc3, val));
          };

          const greske: string[] = [];
          if (vpc1 !== "" && brojVpc1 > vpcKatalog)
            greske.push("VPC 1 ne može biti veći od VPC-a");
          if (vpc2 !== "" && brojVpc2 > brojVpc1)
            greske.push("VPC 2 ne može biti veći od VPC 1");
          if (vpc3 !== "" && brojVpc3 > brojVpc2)
            greske.push("VPC 3 ne može biti veći od VPC 2");
          // Ispod nabavne ne blokira unos — "Dodaj" traži potvrdu operatera.
          const upozorenjaNabavna = porukeIspodNabavne();

          return ReactDOM.createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center"
              style={{ background: "rgba(0,0,0,0.45)" }}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) {
                  setArtikalZaUnos(null);
                  setKolicina("");
                  setVpc1("");
                  setRab1("");
                  setVpc2("");
                  setRab2("");
                  setVpc3("");
                  setRab3("");
                  setUrejivanjeSifra(null);
                }
              }}
            >
              <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[680px] overflow-hidden">
                <div
                  className="px-6 py-4 flex items-center gap-3 border-b border-gray-100 dark:border-[#2d2648]"
                  style={{ background: PRIMARY }}
                >
                  <Package size={18} className="text-white flex-shrink-0" />
                  <span className="font-bold text-white text-base truncate">
                    {artikalZaUnos.naziv_proizvoda}
                  </span>
                  {urejivanjeSifra === artikalZaUnos.sifra_proizvoda && (
                    <span className="ml-auto flex-shrink-0 px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold uppercase tracking-wide">
                      Izmjena
                    </span>
                  )}
                </div>
                <div className="px-6 py-5 space-y-4">
                  <div className="flex justify-between text-sm text-gray-500 dark:text-[#7d7498]">
                    <span>
                      Šifra:{" "}
                      <b className="text-gray-700 dark:text-[#c5bfd8]">
                        {artikalZaUnos.sifra_proizvoda}
                      </b>
                    </span>
                    {rucniVpc ? (
                      <label className="flex items-center gap-1.5">
                        VPC:
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={vpcRucni}
                          onChange={(e) => onVpcRucniChange(e.target.value)}
                          onFocus={(e) => e.target.select()}
                          onMouseUp={(e) => e.preventDefault()}
                          onBlur={() => {
                            const n = parseFloat(vpcRucni);
                            onVpcRucniChange(!isNaN(n) ? n.toFixed(2) : "0.00");
                          }}
                          className={`w-24 px-2 py-1 text-sm font-bold text-right border-2 rounded-lg bg-white dark:bg-[#1e1a2d] focus:outline-none ${bezStrelicaClass}`}
                          style={{ color: PRIMARY, borderColor: PRIMARY }}
                        />
                        KM
                      </label>
                    ) : (
                      <span>
                        VPC:{" "}
                        <b style={{ color: PRIMARY }}>
                          {vpcKatalog.toFixed(2)} KM
                        </b>
                      </span>
                    )}
                    <span>
                      Nabavna (test):{" "}
                      <b className="text-gray-700 dark:text-[#c5bfd8]">
                        {nabavna.toFixed(5)} KM
                      </b>
                    </span>
                    <span>
                      JM:{" "}
                      <b className="text-gray-700 dark:text-[#c5bfd8]">
                        {artikalZaUnos.jm}
                      </b>
                    </span>
                  </div>

                  <div>
                    <div className="text-[10px] font-semibold text-gray-400 dark:text-[#7d7498] uppercase tracking-wide mb-2">
                      Cijene i rabati
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                          VPC 1
                          {dogovorenaVpcAktivna && (
                            <span className="px-1.5 py-0.5 rounded-full bg-red-500/10 text-red-500 text-[9px] font-bold uppercase tracking-wide">
                              Dogovorena cijena
                            </span>
                          )}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={vpc1}
                          onChange={(e) => onVpc1Change(e.target.value)}
                          onBlur={() => {
                            const n = parseFloat(vpc1);
                            onVpc1Change(
                              !isNaN(n) ? n.toFixed(2) : vpcKatalog.toFixed(2),
                            );
                          }}
                          className={`${inputClass} ${bezStrelicaClass}`}
                          style={
                            dogovorenaVpcAktivna
                              ? { borderColor: "#ef4444", borderWidth: 2 }
                              : undefined
                          }
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                          Rabat 1 (%)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={rab1}
                          onChange={(e) => onRab1Change(e.target.value)}
                          onFocus={(e) => e.target.select()}
                          onMouseUp={(e) => e.preventDefault()}
                          onBlur={() => {
                            const n = parseFloat(rab1);
                            if (!isNaN(n)) onRab1Change(n.toFixed(2));
                          }}
                          className={`${inputClass} ${bezStrelicaClass}`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                          VPC 2
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={vpc2}
                          onChange={(e) => onVpc2Change(e.target.value)}
                          onBlur={() => {
                            const n = parseFloat(vpc2);
                            onVpc2Change(
                              !isNaN(n) ? n.toFixed(2) : bazaVpc2.toFixed(2),
                            );
                          }}
                          className={`${inputClass} ${bezStrelicaClass}`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                          Rabat 2 (%)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={rab2}
                          onChange={(e) => onRab2Change(e.target.value)}
                          onFocus={(e) => e.target.select()}
                          onMouseUp={(e) => e.preventDefault()}
                          onBlur={() => {
                            const n = parseFloat(rab2);
                            if (!isNaN(n)) onRab2Change(n.toFixed(2));
                          }}
                          className={`${inputClass} ${bezStrelicaClass}`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                          VPC 3
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={vpc3}
                          onChange={(e) => onVpc3Change(e.target.value)}
                          onBlur={() => {
                            const n = parseFloat(vpc3);
                            onVpc3Change(
                              !isNaN(n) ? n.toFixed(2) : bazaVpc3.toFixed(2),
                            );
                          }}
                          className={`${inputClass} ${bezStrelicaClass}`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                          Rabat 3 (%)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={rab3}
                          onChange={(e) => onRab3Change(e.target.value)}
                          onFocus={(e) => e.target.select()}
                          onMouseUp={(e) => e.preventDefault()}
                          onBlur={() => {
                            const n = parseFloat(rab3);
                            if (!isNaN(n)) onRab3Change(n.toFixed(2));
                          }}
                          className={`${inputClass} ${bezStrelicaClass}`}
                        />
                      </div>
                    </div>
                    {greske.length > 0 && (
                      <div className="mt-2 space-y-0.5">
                        {greske.map((g) => (
                          <div
                            key={g}
                            className="text-xs font-medium text-red-500"
                          >
                            {g}
                          </div>
                        ))}
                      </div>
                    )}
                    {upozorenjaNabavna.length > 0 && (
                      <div className="mt-2 space-y-0.5">
                        {upozorenjaNabavna.map((u) => (
                          <div
                            key={u}
                            className="text-xs font-medium text-amber-600 dark:text-amber-400"
                          >
                            {u}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    className="rounded-xl px-4 py-3"
                    style={{ background: `${ACCENT}26` }}
                  >
                    <label className="block text-sm font-semibold text-gray-600 dark:text-[#c5bfd8] mb-1.5">
                      Količina ({artikalZaUnos.jm})
                    </label>
                    <input
                      type="number"
                      min="0.001"
                      step="any"
                      value={kolicina}
                      onChange={(e) => {
                        const val = e.target.value;
                        const [cioDio, decimalniDio] = val.split(".");
                        // Skraćuje (ne odbija) unos preko 3 decimale — odbijanje
                        // ne bi vratilo DOM input na prethodnu vrijednost jer se
                        // state ne bi promijenio, pa bi korisnik i dalje vidio
                        // (i mogao poslati) broj sa više decimala nego što
                        // stanje zapravo pamti.
                        setKolicina(
                          decimalniDio !== undefined
                            ? `${cioDio}.${decimalniDio.slice(0, 3)}`
                            : val,
                        );
                      }}
                      onKeyDown={(e) =>
                        e.key === "Enter" &&
                        greske.length === 0 &&
                        pokusajPotvrdiStavku()
                      }
                      autoFocus
                      className={`${inputClass} ${bezStrelicaClass}`}
                    />
                  </div>
                  {kolicina &&
                    parseFloat(kolicina.replace(",", ".")) > 0 &&
                    (() => {
                      const kol = parseFloat(kolicina.replace(",", ".")) || 0;
                      // Osnova (brojVpc3) je aktivna cijena nakon kaskade — prati VPC1/2/3
                      // ako su uneseni, inače ostaje na kataloškom VPC-u.
                      const vrednost = kol * brojVpc3;
                      const pdv = vrednost * STOPA_PDV;
                      return (
                        <div className="flex justify-between text-sm rounded-xl bg-[#f4f1f9] dark:bg-[#1e1a2d] px-4 py-3">
                          <span className="text-gray-500 dark:text-[#7d7498]">
                            Ukupno
                          </span>
                          <span
                            className="font-bold text-base"
                            style={{ color: PRIMARY }}
                          >
                            {(vrednost + pdv).toFixed(2)} KM
                          </span>
                        </div>
                      );
                    })()}
                </div>
                <div className="flex gap-2 px-5 pb-4">
                  <button
                    onClick={() => {
                      setArtikalZaUnos(null);
                      setKolicina("");
                      setVpc1("");
                      setRab1("");
                      setVpc2("");
                      setRab2("");
                      setVpc3("");
                      setRab3("");
                      setUrejivanjeSifra(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#261f38] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all"
                  >
                    Odustani
                  </button>
                  <button
                    onClick={pokusajPotvrdiStavku}
                    disabled={
                      !kolicina ||
                      parseFloat(kolicina.replace(",", ".")) <= 0 ||
                      greske.length > 0
                    }
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all disabled:opacity-40"
                    style={{ background: ACCENT }}
                  >
                    Dodaj
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          );
        })()}

      {/* Modal pregleda partnera — full screen */}
      {pokaziModal &&
        ReactDOM.createPortal(
          <div className="fixed inset-0 z-[9999] flex flex-col bg-white dark:bg-[#1a1528]">
            {/* Header */}
            <div
              className="flex items-center gap-4 px-6 py-3 flex-shrink-0"
              style={{ background: PRIMARY }}
            >
              <Users size={18} className="text-white flex-shrink-0" />
              <span className="font-bold text-white text-base whitespace-nowrap">
                Pregled partnera
              </span>
              <span className="text-white/60 text-sm whitespace-nowrap">
                ({modalRezultati.length})
              </span>
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50" />
                <input
                  type="text"
                  placeholder="Pretraži po nazivu, JIB-u, gradu..."
                  value={pretragaModal}
                  onChange={(e) => setPretragaModal(e.target.value)}
                  autoFocus
                  className="w-full pl-9 pr-4 py-2 text-sm rounded-xl bg-white/15 text-white placeholder:text-white/40 border border-white/20 focus:outline-none focus:bg-white/20"
                />
              </div>
              <button
                onClick={() => {
                  setPokazuiModal(false);
                  setPretragaModal("");
                }}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-all flex-shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Tabela */}
            <div className="flex-1 overflow-auto">
              {loading ? (
                <div className="flex items-center justify-center h-full gap-3 text-gray-400">
                  <Loader2 size={20} className="animate-spin" />
                  <span className="text-sm">Učitavanje...</span>
                </div>
              ) : modalRezultati.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-2 text-gray-400 dark:text-[#5f5878]">
                  <User size={32} />
                  <span className="text-sm">Nema rezultata</span>
                </div>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="sticky top-0 z-10 bg-[#f4f1f9] dark:bg-[#1e1a2d] text-gray-500 dark:text-[#7d7498]">
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-12">
                        ID
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648]">
                        Naziv partnera
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-28">
                        JIB
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-28">
                        PIB
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648]">
                        Adresa
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-32">
                        Grad
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-14">
                        PTT
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-24">
                        Država
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-16">
                        Valuta
                      </th>
                      <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648]">
                        Radnik
                      </th>
                      <th className="text-center px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-10">
                        Lok.
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalRezultati.map((p, i) => (
                      <tr
                        key={p.sifra_partnera}
                        onClick={() => {
                          void primeniOdabirPartnera(p);
                          setPokazuiModal(false);
                          setPretragaModal("");
                        }}
                        className={`cursor-pointer border-b border-gray-100 dark:border-[#2a2340] transition-colors hover:bg-[#ede8f5] dark:hover:bg-[#2d2648] ${
                          i % 2 === 0
                            ? "bg-white dark:bg-[#1a1528]"
                            : "bg-[#faf9fc] dark:bg-[#1e1a2d]"
                        } ${odabraniPartner?.sifra_partnera === p.sifra_partnera ? "!bg-[#e0d9f0] dark:!bg-[#2d2648] font-semibold" : ""}`}
                      >
                        <td className="px-3 py-1.5 text-gray-500 dark:text-[#7d7498] font-mono">
                          {p.sifra_partnera}
                        </td>
                        <td className="px-3 py-1.5 font-medium text-gray-800 dark:text-[#ede9f6] max-w-[200px]">
                          <div className="truncate">{p.naziv_partnera}</div>
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8] font-mono">
                          {p.jib || "—"}
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8] font-mono">
                          {p.pib || "—"}
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8] max-w-[160px]">
                          <div className="truncate">
                            {p.adresa_partnera || "—"}
                          </div>
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8]">
                          {p.naziv_grada || "—"}
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8]">
                          {p.ptt || "—"}
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8]">
                          {p.naziv_drzave || "—"}
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8]">
                          {p.dogovorena_valuta || "—"}
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8] max-w-[130px]">
                          <div className="truncate">
                            {p.naziv_radnika || "—"}
                          </div>
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          {p.broj_poslovnica > 0 && (
                            <span
                              className="inline-flex items-center justify-center w-5 h-5 rounded-full text-white"
                              style={{ background: ACCENT }}
                              title={`${p.broj_poslovnica} poslovnih jedinica`}
                            >
                              <MapPin size={9} />
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>,
          document.body,
        )}

      {/* Modal izbora poslovne jedinice — kad izabrani partner ima više izdvojenih
          lokacija (npr. hotel + restoran), operater bira koja se štampa na računu. */}
      {pokaziModalPoslovnaJedinica &&
        odabraniPartner &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setPokazuiModalPoslovnaJedinica(false);
                setNapomenaUvezeneNarudzbe(null);
              }
            }}
          >
            <div
              className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border-2 w-[420px] max-h-[80vh] flex flex-col overflow-hidden"
              style={{ borderColor: PRIMARY }}
            >
              <div
                className="px-4 py-3 flex items-center justify-between flex-shrink-0"
                style={{ background: PRIMARY }}
              >
                <div className="flex items-center gap-2 text-white font-semibold text-sm">
                  <Building2 size={15} />
                  Izaberi poslovnu jedinicu
                </div>
                <button
                  onClick={() => {
                    setPokazuiModalPoslovnaJedinica(false);
                    setNapomenaUvezeneNarudzbe(null);
                  }}
                  className="text-white/80 hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="px-4 py-2 text-xs text-gray-500 dark:text-[#9e96b8] border-b border-gray-100 dark:border-[#2d2648]">
                Partner{" "}
                <span className="font-semibold">
                  {odabraniPartner.naziv_partnera}
                </span>{" "}
                {(odabraniPartner.dodatne_lokacije?.length ?? 0) > 1
                  ? "ima više poslovnih jedinica — izaberi koja ide na ovaj račun."
                  : "izaberi poslovnu jedinicu koja ide na ovaj račun."}
              </div>
              {napomenaUvezeneNarudzbe && (
                <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-400/10 px-3 py-2">
                  <StickyNote
                    size={16}
                    className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                      Napomena komercijaliste (sa terena)
                    </div>
                    <div className="text-xs font-semibold text-amber-900 dark:text-amber-200 break-words">
                      {napomenaUvezeneNarudzbe}
                    </div>
                  </div>
                </div>
              )}
              <div className="overflow-y-auto p-2 flex flex-col gap-1">
                <button
                  onClick={() => {
                    setOdabranaPoslovnaJedinica(null);
                    setPokazuiModalPoslovnaJedinica(false);
                    setNapomenaUvezeneNarudzbe(null);
                  }}
                  className={`text-left px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    !odabranaPoslovnaJedinica
                      ? "text-white border-transparent"
                      : "border-gray-200 dark:border-[#3a3158] text-gray-700 dark:text-[#c5bfd8] hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648]"
                  }`}
                  style={
                    !odabranaPoslovnaJedinica
                      ? { background: ACCENT }
                      : undefined
                  }
                >
                  Bez poslovne jedinice (glavni partner)
                </button>
                {(odabraniPartner.dodatne_lokacije ?? []).map((lok) => (
                  <button
                    key={lok.sifra}
                    onClick={() => {
                      setOdabranaPoslovnaJedinica(lok);
                      setPokazuiModalPoslovnaJedinica(false);
                      setNapomenaUvezeneNarudzbe(null);
                    }}
                    className={`text-left px-3 py-2 rounded-xl text-xs border transition-all ${
                      odabranaPoslovnaJedinica?.sifra === lok.sifra
                        ? "text-white border-transparent"
                        : "border-gray-200 dark:border-[#3a3158] text-gray-700 dark:text-[#c5bfd8] hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648]"
                    }`}
                    style={
                      odabranaPoslovnaJedinica?.sifra === lok.sifra
                        ? { background: PRIMARY }
                        : undefined
                    }
                  >
                    <div className="font-semibold">
                      {lok.naziv_lokacije ?? "-"}
                    </div>
                    <div className="text-[10px] opacity-80 truncate">
                      {[lok.adresa_lokacije, lok.naziv_grada]
                        .filter(Boolean)
                        .join(", ")}
                      {lok.JIB ? ` · JIB: ${lok.JIB}` : ""}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal stavki ranijeg računa (iz istorije) */}
      {pokaziModalStavkiRacuna &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setPokazuiModalStavkiRacuna(false);
                setOdabraniRacunIstorija(null);
              }
            }}
          >
            <div
              className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border-2 w-[850px] max-h-[80vh] flex flex-col overflow-hidden"
              style={{ borderColor: ACCENT }}
            >
              <div
                className="px-6 py-4 flex items-center gap-3 flex-shrink-0"
                style={{ background: PRIMARY }}
              >
                <History size={18} className="text-white flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-white text-base truncate">
                    {odabraniRacunIstorija
                      ? formatOznakaRacuna(odabraniRacunIstorija)
                      : "Stavke računa"}
                  </div>
                  <div className="text-white/70 text-xs mt-0.5">
                    {odabraniRacunIstorija &&
                      formatDatumRacuna(odabraniRacunIstorija.datum_racuna)}
                  </div>
                </div>
                <button
                  onClick={() => {
                    setPokazuiModalStavkiRacuna(false);
                    setOdabraniRacunIstorija(null);
                  }}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-all flex-shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-auto">
                {loadingStavkeIstorijeRacuna ? (
                  <div className="flex items-center justify-center py-10 gap-2 text-gray-400">
                    <Loader2 size={16} className="animate-spin" />
                    <span className="text-sm">Učitavanje...</span>
                  </div>
                ) : stavkeIstorijeRacuna.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-2 text-gray-400 dark:text-[#5f5878]">
                    <Package
                      size={24}
                      className="text-gray-300 dark:text-[#3a3158]"
                    />
                    <span className="text-sm">Nema stavki za ovaj račun</span>
                  </div>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="sticky top-0 z-10 bg-[#f4f1f9] dark:bg-[#1e1a2d] text-gray-500 dark:text-[#7d7498]">
                        <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-16">
                          Šifra
                        </th>
                        <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648]">
                          Naziv proizvoda
                        </th>
                        <th className="text-left px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-14">
                          JM
                        </th>
                        <th className="text-right px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-20">
                          Količina
                        </th>
                        <th className="text-right px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-24">
                          Cij. sa rab.
                        </th>
                        <th className="text-right px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-24">
                          Prod. cijena
                        </th>
                        <th className="text-right px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-24">
                          VPC vrijed.
                        </th>
                        <th className="text-right px-3 py-2 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-28">
                          Prod. vrijed.
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {stavkeIstorijeRacuna.map((s, i) => (
                        <tr
                          key={`${s.sifra_proizvoda}-${i}`}
                          className={`border-b border-gray-100 dark:border-[#2a2340] ${i % 2 === 0 ? "bg-white dark:bg-[#1a1528]" : "bg-[#faf9fc] dark:bg-[#1e1a2d]"}`}
                        >
                          <td className="px-3 py-1.5 text-gray-500 dark:text-[#7d7498] font-mono">
                            {s.sifra_proizvoda}
                          </td>
                          <td className="px-3 py-1.5 font-medium text-gray-800 dark:text-[#ede9f6]">
                            {s.naziv_proizvoda}
                          </td>
                          <td className="px-3 py-1.5 text-gray-600 dark:text-[#c5bfd8]">
                            {s.jm}
                          </td>
                          <td className="px-3 py-1.5 text-right text-gray-700 dark:text-[#c5bfd8]">
                            {Number(s.kolicina).toFixed(3)}
                          </td>
                          <td className="px-3 py-1.5 text-right text-gray-700 dark:text-[#c5bfd8]">
                            {Number(s.cijena_sa_rab).toFixed(2)}
                          </td>
                          <td className="px-3 py-1.5 text-right text-gray-700 dark:text-[#c5bfd8]">
                            {Number(s.prodajna_cijena).toFixed(2)}
                          </td>
                          <td className="px-3 py-1.5 text-right text-gray-700 dark:text-[#c5bfd8]">
                            {Number(s.vpc_vrednost).toFixed(2)}
                          </td>
                          <td
                            className="px-3 py-1.5 text-right font-semibold"
                            style={{ color: PRIMARY }}
                          >
                            {Number(s.prodajna_vrednost).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal završenih narudžbi (uvoz stavki sa terena) */}
      {pokaziModalNarudzbe &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setPokazuiModalNarudzbe(false);
                setOdabraniKupacNarudzbe(null);
              }
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[560px] max-h-[80vh] flex flex-col overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3 flex-shrink-0"
                style={{ background: PRIMARY }}
              >
                <ClipboardCheck
                  size={18}
                  className="text-white flex-shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-white text-base truncate">
                    Završene narudžbe
                  </div>
                  <div className="text-white/70 text-xs mt-0.5">
                    {odabraniTeren
                      ? `Teren: ${odabraniTeren.naziv_dana}`
                      : "Izaberite teren da biste vidjeli narudžbe"}
                  </div>
                </div>
                <button
                  onClick={() => {
                    setPokazuiModalNarudzbe(false);
                    setOdabraniKupacNarudzbe(null);
                  }}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-all flex-shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto">
                {loadingNarudzbe ? (
                  <div className="flex items-center justify-center py-10 gap-2 text-gray-400">
                    <Loader2 size={16} className="animate-spin" />
                    <span className="text-sm">Učitavanje...</span>
                  </div>
                ) : !odabraniTeren ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-2 text-gray-400 dark:text-[#5f5878]">
                    <ClipboardCheck
                      size={24}
                      className="text-gray-300 dark:text-[#3a3158]"
                    />
                    <span className="text-sm">Prvo izaberite teren</span>
                  </div>
                ) : zavrseneNarudzbe.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-2 text-gray-400 dark:text-[#5f5878]">
                    <ClipboardCheck
                      size={24}
                      className="text-gray-300 dark:text-[#3a3158]"
                    />
                    <span className="text-sm">
                      Nema završenih narudžbi za ovaj teren
                    </span>
                  </div>
                ) : (
                  zavrseneNarudzbe.map((k) => {
                    const vecUneseno = k.stampano !== 0;
                    const prosireno =
                      odabraniKupacNarudzbe?.sifra_kupca === k.sifra_kupca &&
                      odabraniKupacNarudzbe?.referentni_broj ===
                        k.referentni_broj;
                    return (
                      <div
                        key={`${k.sifra_kupca}-${k.referentni_broj}`}
                        className="border-b border-gray-50 dark:border-[#2a2340] last:border-b-0"
                      >
                        <button
                          onClick={() => {
                            if (!vecUneseno)
                              setOdabraniKupacNarudzbe(prosireno ? null : k);
                          }}
                          disabled={vecUneseno}
                          className={`w-full flex items-center gap-2 px-4 py-2.5 text-left transition-all ${
                            vecUneseno
                              ? "opacity-50 cursor-not-allowed"
                              : "hover:bg-[#f4f1f9] dark:hover:bg-[#2d2648]"
                          }`}
                        >
                          <div
                            className="w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center"
                            style={{ background: PRIMARY }}
                          >
                            <User size={12} style={{ color: ACCENT }} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-gray-800 dark:text-[#ede9f6] truncate">
                              {k.naziv_kupca}
                            </div>
                            <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                              Šifra: {k.sifra_kupca}
                              {k.referentni_broj &&
                                ` · Ref: ${k.referentni_broj}`}
                              {" · "}
                              {k.proizvodi.length}{" "}
                              {k.proizvodi.length === 1
                                ? "proizvod"
                                : "proizvoda"}
                              {k.nacin_placanja && ` · ${k.nacin_placanja}`}
                            </div>
                          </div>
                          {vecUneseno ? (
                            <span className="flex items-center gap-1 flex-shrink-0 text-[10px] font-semibold text-gray-400 dark:text-[#5f5878]">
                              <Lock size={12} />
                              Već uneseno
                            </span>
                          ) : (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUvezNarudzbu(k);
                              }}
                              className="flex-shrink-0 p-1 -m-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                              title="Uvezi u račun"
                            >
                              <Download size={14} style={{ color: PRIMARY }} />
                            </span>
                          )}
                        </button>

                        {prosireno && (
                          <div className="bg-[#faf9fc] dark:bg-[#1e1a2d] px-4 py-2">
                            {k.proizvodi.length === 0 ? (
                              <div className="flex items-center justify-center gap-1.5 py-4 text-gray-400 dark:text-[#5f5878]">
                                <Package
                                  size={16}
                                  className="text-gray-300 dark:text-[#3a3158]"
                                />
                                <span className="text-xs">Nema proizvoda</span>
                              </div>
                            ) : (
                              <table className="w-full text-xs border-collapse">
                                <thead>
                                  <tr className="text-gray-500 dark:text-[#7d7498]">
                                    <th className="text-left px-2 py-1.5 font-semibold border-b border-gray-200 dark:border-[#2d2648]">
                                      Naziv proizvoda
                                    </th>
                                    <th className="text-left px-2 py-1.5 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-14">
                                      JM
                                    </th>
                                    <th className="text-right px-2 py-1.5 font-semibold border-b border-gray-200 dark:border-[#2d2648] w-20">
                                      Količina
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {k.proizvodi.map((p, i) => (
                                    <tr
                                      key={`${p.sifra_proizvoda}-${i}`}
                                      className={`border-b border-gray-100 dark:border-[#2a2340] last:border-b-0 ${i % 2 === 0 ? "bg-white dark:bg-[#1a1528]" : "bg-[#faf9fc] dark:bg-[#1e1a2d]"}`}
                                    >
                                      <td className="px-2 py-1.5 font-medium text-gray-800 dark:text-[#ede9f6]">
                                        {p.naziv_proizvoda}
                                        {p.napomena && (
                                          <div className="text-[10px] text-gray-400 dark:text-[#5f5878]">
                                            {p.napomena}
                                          </div>
                                        )}
                                      </td>
                                      <td className="px-2 py-1.5 text-gray-600 dark:text-[#c5bfd8]">
                                        {p.jm}
                                      </td>
                                      <td className="px-2 py-1.5 text-right font-semibold text-gray-700 dark:text-[#c5bfd8]">
                                        {p.kolicina.toFixed(3)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                            <button
                              onClick={() => handleUvezNarudzbu(k)}
                              className="mt-2 w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold text-white transition-all hover:brightness-110"
                              style={{ background: ACCENT }}
                            >
                              <Download size={12} />
                              Uvezi u račun
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Potvrda — promjena na podgrupu koja ne obračunava PDV briše sve trenutno uneseno */}
      {podgrupaZaPotvrdu &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) handleOtkaziPromjenuGrupe();
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[440px] overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: "#f59e0b" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  Promjena grupe — bez PDV-a
                </span>
              </div>
              <div className="px-6 py-5">
                <p className="text-sm text-gray-700 dark:text-[#c5bfd8]">
                  Podgrupa <b>{podgrupaZaPotvrdu.opis_podgrupe}</b> ne
                  obračunava PDV. Promjena na ovu podgrupu će obrisati sve
                  unesene stavke (partner ostaje). Da li želiš da nastaviš?
                </p>
              </div>
              <div className="flex gap-3 px-6 pb-5">
                <button
                  onClick={handleOtkaziPromjenuGrupe}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#261f38] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all"
                >
                  Ne
                </button>
                <button
                  onClick={handlePotvrdiPromjenuGrupe}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Da
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Nema dovoljno robe na stanju — erp.racuni_unos je odbio unos */}
      {greskaNedovoljnogStanja &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget)
                setGreskaNedovoljnogStanja(null);
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[560px] max-w-[90vw] overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: "#dc2626" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  Nema dovoljno robe na stanju
                </span>
              </div>
              <div className="px-6 py-5">
                <p className="text-sm text-gray-700 dark:text-[#c5bfd8] mb-4">
                  Račun nije sačuvan jer za sljedeće proizvode nema dovoljno
                  robe na stanju. Izbaci ih sa računa ili smanji količinu, pa
                  pokušaj ponovo.
                </p>
                <div className="rounded-xl border border-gray-200 dark:border-[#3a3158] overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 dark:bg-[#1e1a2d] text-gray-500 dark:text-[#8b83a3] text-xs uppercase">
                        <th className="text-left px-3 py-2 font-semibold">
                          Proizvod
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          Na stanju
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          Traženo
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          Nedostaje
                        </th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {greskaNedovoljnogStanja.map((r) => (
                        <tr
                          key={r.sifra_proizvoda}
                          className="border-t border-gray-100 dark:border-[#2d2648]"
                        >
                          <td className="text-left px-3 py-2 text-gray-800 dark:text-[#ede9f6]">
                            <div className="font-medium">
                              {r.naziv_proizvoda}
                            </div>
                            <div className="text-xs text-gray-400 dark:text-[#6f6789]">
                              Šifra {r.sifra_proizvoda}
                            </div>
                          </td>
                          <td className="text-right px-3 py-2 text-gray-700 dark:text-[#c5bfd8]">
                            {r.stanje.toFixed(3)} {r.jm}
                          </td>
                          <td className="text-right px-3 py-2 text-gray-700 dark:text-[#c5bfd8]">
                            {r.trazeno.toFixed(3)} {r.jm}
                          </td>
                          <td className="text-right px-3 py-2 font-semibold text-red-600">
                            {r.nedostaje.toFixed(3)} {r.jm}
                          </td>
                          <td className="text-right px-3 py-2">
                            <button
                              onClick={() =>
                                handleUkloniStavkuIzGreskeStanja(
                                  r.sifra_proizvoda,
                                )
                              }
                              className="text-xs font-semibold text-red-600 hover:underline whitespace-nowrap"
                            >
                              Ukloni
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="flex gap-3 px-6 pb-5">
                <button
                  onClick={() => setGreskaNedovoljnogStanja(null)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  U redu
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Potvrda prije čuvanja — ovaj račun se čuva bez PDV-a */}
      {pokaziPotvrduBezPdv &&
        ReactDOM.createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: "rgba(0,0,0,0.45)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setPokazuiPotvrduBezPdv(false);
            }}
          >
            <div className="bg-white dark:bg-[#261f38] rounded-2xl shadow-2xl border border-gray-100 dark:border-[#2d2648] w-[440px] overflow-hidden">
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: "#f59e0b" }}
              >
                <AlertTriangle size={20} className="text-white flex-shrink-0" />
                <span className="font-bold text-white text-base">
                  Račun bez PDV-a
                </span>
              </div>
              <div className="px-6 py-5">
                <p className="text-sm text-gray-700 dark:text-[#c5bfd8]">
                  Podgrupa <b>{odabranaPodgrupa?.opis_podgrupe}</b> ne
                  obračunava PDV — ovaj račun će biti sačuvan i fiskalizovan{" "}
                  <b>bez PDV-a</b>. Da li želiš da nastaviš?
                </p>
              </div>
              <div className="flex gap-3 px-6 pb-5">
                <button
                  onClick={() => setPokazuiPotvrduBezPdv(false)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#261f38] hover:bg-gray-50 dark:hover:bg-[#2d2648] transition-all"
                >
                  Ne
                </button>
                <button
                  onClick={handlePotvrdiCuvanjeBezPdv}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:brightness-110"
                  style={{ background: PRIMARY }}
                >
                  Da, sačuvaj
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
