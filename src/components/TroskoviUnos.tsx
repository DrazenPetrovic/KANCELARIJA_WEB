import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";

// Unos troškova (Ulazi) — računi koji ne idu na stanje (internet,
// gorivo, servis, usluge...). Jedan račun = jedan red u ziralni.kuf; opis se
// bira iz šifarnika ziralni.kuf_troskovi (novi opis se prvo doda u šifarnik).
// Nakon upisa operater dobija KUF broj koji upisuje na račun, kao kod
// kalkulacije. Procedure: docs/kalkulacija_troskovi.sql.

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const ACCENT = "#8FC74A";
const INO_BOJA = "#b45309";
const SIFRA_DRZAVE_BIH = 1;

interface Partner {
  partner_id: number;
  naziv: string;
  jib: string | null;
  pib: string | null;
  pdv_obveznik: number | string | null;
  adresa: string | null;
  grad: string | null;
  drzava: string | null;
  aktivan: number | string | null;
}

interface Drzava {
  sifra_drzave: number;
  naziv_drzave: string;
}

// Red iz erp.kalkulacija_troskovi_opis_troska_pregled.
interface OpisTroska {
  sif_tabele: number;
  opis_troska: string;
  koto_knjizenja: string | null;
}

// ziralni.kuf.vrsta_pdv
const VRSTE_PDV = [
  { kod: 0, naziv: "Domaći", boja: PRIMARY },
  { kod: 1, naziv: "Inostrani", boja: INO_BOJA },
  { kod: 2, naziv: "Ino + vrijednost", boja: INO_BOJA },
] as const;

// Isti šifarnik kao u KalkulacijaUnos / Kuf.tsx.
const TIP_DOKUMENTA = [
  { sifra: "01", naziv: "Ulazne fakture za robu i usluge iz zemlje" },
  { sifra: "02", naziv: "Ulazna faktura za vlastitu potrošnju" },
  { sifra: "03", naziv: "Ulazna faktura – avansna (Dati avansi)" },
  { sifra: "04", naziv: "JCI (Uvoz)" },
  {
    sifra: "05",
    naziv: "Ostalo (Fakture za usluge primljene iz inostranstva itd)",
  },
];

const inputClass =
  "w-full px-3 py-2.5 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] bg-white dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6] disabled:opacity-50";
const bezStrelica =
  "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";
const labelClass =
  "block text-xs font-semibold text-gray-600 dark:text-[#a89fc2] mb-1";
const karticaClass =
  "bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-5 space-y-3";
const nedostajeClass =
  "!border-red-500 dark:!border-red-500 ring-[3px] ring-red-500";

const broj = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const formatBroj = (v: number) =>
  v.toLocaleString("bs-BA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
// PDV sadržan u iznosu sa PDV-om (17%).
const pdvIzUkupnog = (uk: number) => round2((uk * 17) / 117);

const formatDatumDMY = (iso: string) => {
  const [g, m, d] = iso.split("-");
  return g && m && d ? `${d}.${m}.${g}` : null;
};

function Field({
  label,
  children,
  className,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className={labelClass}>{label}</label>
      {children}
    </div>
  );
}

// Datum dd.MM.yyyy — klik bilo gdje u polju otvara kalendar.
function DatumPolje({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      className={`relative ${disabled ? "" : "cursor-pointer"}`}
      onClick={() => {
        const i = ref.current;
        if (!i || disabled) return;
        if (typeof i.showPicker === "function") i.showPicker();
        else i.focus();
      }}
    >
      <input
        ref={ref}
        type="date"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        style={{ color: "transparent" }}
        className={`${inputClass} ${disabled ? "" : "cursor-pointer"}`}
      />
      <div
        className={`absolute inset-0 flex items-center px-3 text-sm tabular-nums pointer-events-none ${
          value
            ? "text-gray-800 dark:text-[#ede9f6]"
            : "text-gray-400 dark:text-[#6f6890]"
        } ${disabled ? "opacity-50" : ""}`}
      >
        {formatDatumDMY(value) ?? "dd.mm.gggg"}
      </div>
    </div>
  );
}

const Znacka = ({ tekst, boja }: { tekst: string; boja: string }) => (
  <span
    className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold text-white"
    style={{ background: boja }}
  >
    {tekst}
  </span>
);

const izborDugmeClass = (aktivno: boolean) =>
  `px-3 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all disabled:opacity-50 ${
    aktivno
      ? "text-white"
      : "text-gray-600 dark:text-[#c5bfd8] border-gray-200 dark:border-[#3a3158]"
  }`;

// Pretraga sa padajućom listom (partner, opis troška).
function Pretraga<T>({
  stavke,
  izabrana,
  tekst,
  setTekst,
  onIzbor,
  onPonisti,
  kljuc,
  prikaz,
  desno,
  placeholder,
  disabled,
  inputRef,
}: {
  stavke: T[];
  izabrana: boolean;
  tekst: string;
  setTekst: (v: string) => void;
  onIzbor: (s: T) => void;
  onPonisti: () => void;
  kljuc: (s: T) => string | number;
  prikaz: (s: T) => React.ReactNode;
  desno?: (s: T) => React.ReactNode;
  placeholder: string;
  disabled?: boolean;
  inputRef?: React.RefObject<HTMLInputElement>;
}) {
  const [otvorena, setOtvorena] = useState(false);
  const [oznacen, setOznacen] = useState(0);
  return (
    <div className="relative">
      <Search
        size={15}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
      />
      <input
        ref={inputRef}
        type="text"
        value={tekst}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => {
          setTekst(e.target.value);
          setOtvorena(true);
          setOznacen(0);
        }}
        onFocus={() => {
          if (!izabrana) setOtvorena(true);
        }}
        onBlur={() => setTimeout(() => setOtvorena(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOtvorena(true);
            setOznacen((i) => Math.min(i + 1, stavke.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setOznacen((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            const s = stavke[oznacen];
            if (s && !izabrana) {
              onIzbor(s);
              setOtvorena(false);
            }
          } else if (e.key === "Escape") {
            setOtvorena(false);
          }
        }}
        className={`${inputClass} pl-9 pr-9`}
      />
      {tekst && !disabled && (
        <button
          type="button"
          tabIndex={-1}
          onClick={onPonisti}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
        >
          <X size={15} />
        </button>
      )}
      {otvorena && !izabrana && stavke.length > 0 && (
        <div className="absolute z-30 mt-1 w-full max-h-72 overflow-y-auto rounded-xl border border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#1c1828] shadow-xl">
          {stavke.map((s, i) => (
            <button
              key={kljuc(s)}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onIzbor(s);
                setOtvorena(false);
              }}
              onMouseEnter={() => setOznacen(i)}
              className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${
                i === oznacen ? "bg-purple-50 dark:bg-[#2d2648]" : ""
              } text-gray-700 dark:text-[#c5bfd8]`}
            >
              <span className="truncate">{prikaz(s)}</span>
              {desno && (
                <span className="flex-shrink-0 text-xs text-gray-500 dark:text-[#9e96b8]">
                  {desno(s)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Red iz erp.kontni_plan_pregled.
interface Konto {
  sifra_tabele: number;
  konto: string;
  naziv: string;
  nivo: number | string;
  za_izbor: number | string;
}

// Izbor konta iz kontnog plana. Noseća konta (1-3 cifre) se vide radi
// orijentacije, ali se biraju samo konta sa najmanje 4 cifre.
function KontoIzbor({
  value,
  onChange,
}: {
  value: Konto | null;
  onChange: (k: Konto | null) => void;
}) {
  const [konta, setKonta] = useState<Konto[]>([]);
  const [ucitavanje, setUcitavanje] = useState(true);
  const [greska, setGreska] = useState<string | null>(null);
  const [tekst, setTekst] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/api/troskovi/kontni-plan`, { credentials: "include" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success)
          throw new Error(json?.error || "Greška pri učitavanju kontnog plana");
        setKonta(json.data ?? []);
      })
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setUcitavanje(false));
  }, []);

  const moze = (k: Konto) => Number(k.za_izbor) === 1;

  // Pretraga po početku konta ili dijelu naziva; uz pogođena konta se
  // prikazuju i njihova noseća konta, da se vidi gdje pripadaju.
  const prikazana = useMemo(() => {
    const q = tekst.trim().toLowerCase();
    if (!q) return konta;
    const pogodjena = konta.filter(
      (k) => k.konto.startsWith(q) || k.naziv?.toLowerCase().includes(q),
    );
    const kljucevi = new Set<string>();
    for (const k of pogodjena) {
      kljucevi.add(k.konto);
      for (let i = 1; i < k.konto.length; i++)
        kljucevi.add(k.konto.slice(0, i));
    }
    return konta.filter((k) => kljucevi.has(k.konto)).slice(0, 500);
  }, [konta, tekst]);

  if (value)
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 border-2 border-[#785E9E] bg-[#f4f1f9] dark:bg-[#1c1828]">
        <span className="text-sm text-gray-800 dark:text-[#ede9f6]">
          <b className="font-mono mr-2">{value.konto}</b>
          {value.naziv}
        </span>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="text-gray-400 hover:text-gray-600"
          title="Promijeni konto"
        >
          <X size={15} />
        </button>
      </div>
    );

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
        />
        <input
          type="text"
          value={tekst}
          disabled={ucitavanje}
          placeholder={
            ucitavanje ? "Učitavanje kontnog plana..." : "Konto ili naziv..."
          }
          onChange={(e) => setTekst(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            const prvi = prikazana.find(moze);
            if (prvi) onChange(prvi);
          }}
          className={`${inputClass} pl-9`}
        />
      </div>
      {greska ? (
        <p className="text-xs text-red-600 dark:text-red-400">{greska}</p>
      ) : (
        <div className="max-h-64 overflow-y-auto rounded-xl border border-gray-200 dark:border-[#3a3158]">
          {!ucitavanje && prikazana.length === 0 && (
            <p className="px-3 py-3 text-xs text-gray-400">Nema konta.</p>
          )}
          {prikazana.map((k) => {
            const izbor = moze(k);
            return (
              <button
                key={k.sifra_tabele}
                type="button"
                disabled={!izbor}
                onClick={() => onChange(k)}
                style={{ paddingLeft: 12 + (Number(k.nivo) - 1) * 14 }}
                title={izbor ? undefined : "Noseće konto — ne može se izabrati"}
                className={`flex w-full gap-2 pr-3 py-1.5 text-left text-sm ${
                  izbor
                    ? "text-gray-700 dark:text-[#c5bfd8] hover:bg-purple-50 dark:hover:bg-[#2d2648]"
                    : "font-bold text-gray-400 dark:text-[#6f6890] bg-gray-50 dark:bg-[#1c1828] cursor-default"
                }`}
              >
                <span className="font-mono w-14 flex-shrink-0">{k.konto}</span>
                <span className="truncate">{k.naziv}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Modal za novi opis troška (upis u ziralni.kuf_troskovi).
function NoviOpisModal({
  pocetniTekst,
  onDodat,
  onZatvori,
}: {
  pocetniTekst: string;
  onDodat: (o: OpisTroska) => void;
  onZatvori: () => void;
}) {
  const [opis, setOpis] = useState(pocetniTekst);
  const [konto, setKonto] = useState<Konto | null>(null);
  const [cuvanje, setCuvanje] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);

  const sacuvaj = async () => {
    if (!opis.trim()) return setGreska("Unesite opis troška.");
    if (!konto) return setGreska("Izaberite konto knjiženja.");
    setCuvanje(true);
    setGreska(null);
    try {
      const res = await fetch(`${API_URL}/api/troskovi/opisi`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          opis_troska: opis.trim(),
          koto_knjizenja: konto.konto,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success)
        throw new Error(json?.error || `Greška (HTTP ${res.status})`);
      const d = json.data ?? {};
      onDodat({
        sif_tabele: Number(d.sif_tabele),
        opis_troska: d.opis_troska ?? opis.trim(),
        koto_knjizenja: d.koto_knjizenja ?? konto.konto,
      });
    } catch (err) {
      setGreska(err instanceof Error ? err.message : "Nepoznata greška");
    } finally {
      setCuvanje(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#261f38] border border-gray-100 dark:border-[#2d2648] shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-800 dark:text-[#ede9f6]">
            Novi opis troška
          </h3>
          <button
            type="button"
            onClick={onZatvori}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-[#2d2648]"
          >
            <X size={18} />
          </button>
        </div>
        <Field label="Opis troška">
          <input
            autoFocus
            type="text"
            maxLength={100}
            value={opis}
            onChange={(e) => setOpis(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void sacuvaj()}
            className={inputClass}
          />
        </Field>
        <Field label="Konto knjiženja">
          <KontoIzbor value={konto} onChange={setKonto} />
        </Field>
        {greska && (
          <div className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400">
            <AlertTriangle size={15} className="flex-shrink-0" />
            {greska}
          </div>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onZatvori}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8]"
          >
            Odustani
          </button>
          <button
            type="button"
            disabled={cuvanje}
            onClick={() => void sacuvaj()}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: PRIMARY }}
          >
            {cuvanje && <Loader2 size={15} className="animate-spin" />}
            Dodaj opis
          </button>
        </div>
      </div>
    </div>
  );
}

export function TroskoviUnos() {
  const [partneri, setPartneri] = useState<Partner[]>([]);
  const [drzave, setDrzave] = useState<Drzava[]>([]);
  const [opisi, setOpisi] = useState<OpisTroska[]>([]);
  const [ucitavanje, setUcitavanje] = useState(true);

  // Partner
  const [partner, setPartner] = useState<Partner | null>(null);
  const [partnerTekst, setPartnerTekst] = useState("");

  // Račun
  const [brojRacuna, setBrojRacuna] = useState("");
  const [datumRacuna, setDatumRacuna] = useState("");
  const [tipDokumenta, setTipDokumenta] = useState("01");
  const [opis, setOpis] = useState<OpisTroska | null>(null);
  const [opisTekst, setOpisTekst] = useState("");
  const [dodatniOpis, setDodatniOpis] = useState("");
  const [noviOpisModal, setNoviOpisModal] = useState(false);

  // Iznosi. Iskazani PDV se sam računa (17/117 od ukupnog) dok ga operater
  // ne promijeni; ulazni PDV prati iskazani dok se ne promijeni.
  const [ukupno, setUkupno] = useState("");
  const [iskazaniUnos, setIskazaniUnos] = useState("");
  const [iskazaniRucno, setIskazaniRucno] = useState(false);
  const [ulazniUnos, setUlazniUnos] = useState("");
  const [ulazniRucno, setUlazniRucno] = useState(false);
  const [vrstaPdv, setVrstaPdv] = useState<0 | 1 | 2>(0);

  const [greska, setGreska] = useState<string | null>(null);
  const [uspjeh, setUspjeh] = useState<string | null>(null);
  const [pokusano, setPokusano] = useState(false);
  const [upis, setUpis] = useState(false);
  const [potvrda, setPotvrda] = useState<{
    naslov: string;
    poruka: React.ReactNode;
    dugme: string;
    akcija: () => void;
  } | null>(null);
  const [kufRezultat, setKufRezultat] = useState<{
    sifra: number | null;
    kuf: number | null;
    dobavljac: string;
    brojRacuna: string;
  } | null>(null);
  // Modal sa KUF brojem; kufRezultat ostaje i poslije zatvaranja, kao
  // podsjetnik ispod dugmadi do sljedećeg upisa.
  const [prikazanKuf, setPrikazanKuf] = useState(false);

  const partnerRef = useRef<HTMLInputElement>(null);
  const brojRef = useRef<HTMLInputElement>(null);
  const ukupnoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dohvati = async <T,>(putanja: string, poruka: string) => {
      const res = await fetch(`${API_URL}${putanja}`, {
        credentials: "include",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || poruka);
      return (json?.data ?? []) as T[];
    };
    Promise.all([
      dohvati<Partner>("/api/partneri/lista-sve", "Greška pri učitavanju partnera"),
      dohvati<Drzava>("/api/partneri/drzave", "Greška pri učitavanju država"),
      dohvati<OpisTroska>(
        "/api/troskovi/opisi",
        "Greška pri učitavanju opisa troška",
      ),
    ])
      .then(([p, d, o]) => {
        setPartneri(p.filter((x) => Number(x.aktivan ?? 1) === 1));
        setDrzave(d);
        setOpisi(o);
      })
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setUcitavanje(false));
  }, []);

  useEffect(() => {
    if (!potvrda) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPotvrda(null);
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [potvrda]);

  const jeInoPartner = (p: Partner | null) => {
    if (!p?.drzava) return false;
    const d = drzave.find((x) => x.naziv_drzave === p.drzava);
    return !!d && Number(d.sifra_drzave) !== SIFRA_DRZAVE_BIH;
  };
  const jeIno = jeInoPartner(partner);
  const uSistemuPdv = Number(partner?.pdv_obveznik ?? 0) === 1;
  // PDV se predlaže samo za domaćeg dobavljača u sistemu PDV.
  const predloziPdv = !!partner && !jeIno && uSistemuPdv;

  const partneriFiltrirani = useMemo(() => {
    const q = partnerTekst.trim().toLowerCase();
    const l = q
      ? partneri.filter(
          (p) =>
            String(p.partner_id) === q ||
            p.naziv?.toLowerCase().includes(q) ||
            (p.jib && p.jib.includes(q)) ||
            (p.pib && p.pib.includes(q)),
        )
      : partneri;
    return l.slice(0, 60);
  }, [partneri, partnerTekst]);

  const opisiFiltrirani = useMemo(() => {
    const q = opisTekst.trim().toLowerCase();
    return q
      ? opisi.filter(
          (o) =>
            o.opis_troska?.toLowerCase().includes(q) ||
            (o.koto_knjizenja ?? "").startsWith(q),
        )
      : opisi;
  }, [opisi, opisTekst]);

  // Iznosi
  const ukupnoBroj = round2(broj(ukupno));
  const iskazaniAuto = predloziPdv ? pdvIzUkupnog(ukupnoBroj) : 0;
  const iskazani = iskazaniRucno ? round2(broj(iskazaniUnos)) : iskazaniAuto;
  const ulazni = ulazniRucno ? round2(broj(ulazniUnos)) : iskazani;
  const osnovica = round2(ukupnoBroj - iskazani);
  const upozorenjePdv =
    iskazani > 0 &&
    ukupnoBroj > 0 &&
    Math.abs(iskazani - pdvIzUkupnog(ukupnoBroj)) > 0.02
      ? `Iskazani PDV nije 17% od ukupnog (očekivano ${formatBroj(pdvIzUkupnog(ukupnoBroj))}).`
      : null;

  const ponistiSve = () => {
    setPartner(null);
    setPartnerTekst("");
    setBrojRacuna("");
    setDatumRacuna("");
    setTipDokumenta("01");
    setOpis(null);
    setOpisTekst("");
    setDodatniOpis("");
    setUkupno("");
    setIskazaniUnos("");
    setIskazaniRucno(false);
    setUlazniUnos("");
    setUlazniRucno(false);
    setVrstaPdv(0);
    setPokusano(false);
    setGreska(null);
  };

  const odaberiPartnera = (p: Partner) => {
    setPartner(p);
    setPartnerTekst(p.naziv);
    setVrstaPdv(jeInoPartner(p) ? 1 : 0);
    setGreska(null);
    setUspjeh(null);
    setTimeout(() => brojRef.current?.focus(), 0);
  };

  const odaberiOpis = (o: OpisTroska) => {
    setOpis(o);
    setOpisTekst(o.opis_troska);
    setTimeout(() => ukupnoRef.current?.focus(), 0);
  };

  const imaUnesenihPodataka =
    !!brojRacuna.trim() ||
    !!datumRacuna ||
    !!opis ||
    !!dodatniOpis.trim() ||
    ukupnoBroj > 0;

  // Promjena partnera briše unos (uz potvrdu ako ima šta da se izgubi).
  const promijeniPartnera = (nastavak: () => void) => {
    if (!partner) return nastavak();
    const izvrsi = () => {
      ponistiSve();
      nastavak();
      setTimeout(() => partnerRef.current?.focus(), 0);
    };
    if (!imaUnesenihPodataka) return izvrsi();
    setPotvrda({
      naslov: "Promjena partnera",
      poruka:
        "Promjenom ili brisanjem partnera biće obrisani svi uneseni podaci računa. Nastaviti?",
      dugme: "Obriši i promijeni",
      akcija: izvrsi,
    });
  };

  const nedostajePartner = pokusano && !partner;
  const nedostajeRacun =
    pokusano && (!brojRacuna.trim() || !datumRacuna || !opis);
  const nedostajeIznos =
    pokusano &&
    (!(ukupnoBroj > 0) ||
      iskazani < 0 ||
      iskazani > ukupnoBroj ||
      ulazni < 0 ||
      ulazni > iskazani);

  const pripremiPodatke = () => ({
    sifra_dobavljaca: partner!.partner_id,
    broj_racuna: brojRacuna.trim(),
    datum_racuna: datumRacuna,
    sifra_opisa: opis!.sif_tabele,
    dodatni_opis_troska: dodatniOpis.trim(),
    ukupno: ukupnoBroj,
    iskazani_pdv: iskazani,
    ulazni_pdv: ulazni,
    vrsta_pdv: vrstaPdv,
    tip_dokumenta_el_kuf: tipDokumenta,
  });

  const upisi = () => {
    if (upis) return;
    setUspjeh(null);
    setPokusano(true);
    if (!partner) return setGreska("Izaberite partnera.");
    if (!brojRacuna.trim()) return setGreska("Unesite broj računa.");
    if (!datumRacuna) return setGreska("Unesite datum računa.");
    if (!opis) return setGreska("Izaberite opis troška iz liste.");
    if (!(ukupnoBroj > 0)) return setGreska("Unesite ukupan iznos računa.");
    if (iskazani < 0 || iskazani > ukupnoBroj)
      return setGreska("Iskazani PDV mora biti između 0 i ukupnog iznosa.");
    if (ulazni < 0 || ulazni > iskazani)
      return setGreska("Ulazni PDV ne može biti veći od iskazanog.");
    setGreska(null);
    setPotvrda({
      naslov: "Upis troška u KUF",
      poruka: (
        <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-xl bg-[#f4f1f9] dark:bg-[#1c1828] px-3 py-2.5">
          <span className="text-gray-500 dark:text-[#9e96b8]">Dobavljač:</span>
          <b>{partner.naziv}</b>
          <span className="text-gray-500 dark:text-[#9e96b8]">Račun:</span>
          <b>
            {brojRacuna.trim()} · {formatDatumDMY(datumRacuna)}
          </b>
          <span className="text-gray-500 dark:text-[#9e96b8]">Opis:</span>
          <b>{opis.opis_troska}</b>
          <span className="text-gray-500 dark:text-[#9e96b8]">Ukupno:</span>
          <b className="tabular-nums">{formatBroj(ukupnoBroj)} KM</b>
          <span className="text-gray-500 dark:text-[#9e96b8]">PDV:</span>
          <b className="tabular-nums">
            iskazani {formatBroj(iskazani)} · ulazni {formatBroj(ulazni)}
          </b>
        </div>
      ),
      dugme: "Upiši",
      akcija: () => void izvrsiUpis(),
    });
  };

  const izvrsiUpis = async () => {
    setUpis(true);
    setGreska(null);
    try {
      const res = await fetch(`${API_URL}/api/troskovi/unos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ podaci_json: JSON.stringify(pripremiPodatke()) }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success)
        throw new Error(json?.error || `Greška pri upisu (HTTP ${res.status})`);
      const kuf = Number(json.data?.kuf_broj);
      setKufRezultat({
        sifra: json.data?.sifra_kuf ?? null,
        kuf: Number.isFinite(kuf) && kuf > 0 ? kuf : null,
        dobavljac: partner?.naziv ?? "",
        brojRacuna: brojRacuna.trim(),
      });
      setPrikazanKuf(true);
      ponistiSve();
      setUspjeh("Trošak je upisan u KUF.");
    } catch (err) {
      setGreska(
        `Trošak NIJE upisan: ${err instanceof Error ? err.message : "Nepoznata greška"}`,
      );
    } finally {
      setUpis(false);
    }
  };

  return (
    <div className="space-y-4">
      {potvrda && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50"
          onMouseDown={() => setPotvrda(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#261f38] border border-gray-100 dark:border-[#2d2648] shadow-2xl p-6 space-y-4"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-[#ede8f5] dark:bg-[#312a50]">
                <AlertTriangle size={20} style={{ color: PRIMARY }} />
              </div>
              <h3 className="text-lg font-bold text-gray-800 dark:text-[#ede9f6]">
                {potvrda.naslov}
              </h3>
            </div>
            <div className="text-sm text-gray-600 dark:text-[#c5bfd8]">
              {potvrda.poruka}
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPotvrda(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8]"
              >
                Odustani
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  const { akcija } = potvrda;
                  setPotvrda(null);
                  akcija();
                }}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
                style={{ background: PRIMARY }}
              >
                {potvrda.dugme}
              </button>
            </div>
          </div>
        </div>
      )}

      {noviOpisModal && (
        <NoviOpisModal
          pocetniTekst={opis ? "" : opisTekst.trim()}
          onZatvori={() => setNoviOpisModal(false)}
          onDodat={(o) => {
            setOpisi((prev) =>
              [...prev, o].sort((a, b) =>
                a.opis_troska.localeCompare(b.opis_troska, "bs"),
              ),
            );
            setNoviOpisModal(false);
            odaberiOpis(o);
          }}
        />
      )}

      {/* KUF broj nakon upisa — operater ga upisuje na račun */}
      {prikazanKuf && kufRezultat && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#261f38] border border-gray-100 dark:border-[#2d2648] shadow-2xl p-6 space-y-4 text-center">
            <div className="flex items-center justify-center gap-2 text-green-600 dark:text-green-400 font-semibold">
              <CheckCircle2 size={20} />
              Trošak je upisan u KUF
            </div>
            {kufRezultat.kuf !== null ? (
              <>
                <div className="text-sm text-gray-600 dark:text-[#c5bfd8]">
                  Upišite na račun <b>{kufRezultat.brojRacuna}</b> dobavljača{" "}
                  <b>{kufRezultat.dobavljac}</b>:
                </div>
                <div
                  className="rounded-2xl py-4 text-white"
                  style={{ background: PRIMARY }}
                >
                  <div className="text-xs font-bold uppercase tracking-widest opacity-80">
                    KUF broj
                  </div>
                  <div className="text-6xl font-extrabold tabular-nums">
                    {kufRezultat.kuf}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm text-left bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400">
                <AlertTriangle size={15} className="flex-shrink-0" />
                KUF broj nije vraćen. Trošak je ipak upisan.
              </div>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => {
                setPrikazanKuf(false);
                setTimeout(() => partnerRef.current?.focus(), 0);
              }}
              className="w-full px-5 py-3 rounded-xl text-sm font-semibold text-white"
              style={{ background: ACCENT }}
            >
              Upisao sam — nastavi
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[500px_minmax(0,1fr)] gap-4">
        {/* Partner */}
        <div className={`${karticaClass} ${nedostajePartner ? nedostajeClass : ""}`}>
          <span
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: PRIMARY }}
          >
            Partner (dobavljač)
          </span>
          <Pretraga
            inputRef={partnerRef}
            stavke={partneriFiltrirani}
            izabrana={!!partner}
            tekst={partnerTekst}
            setTekst={(v) =>
              promijeniPartnera(() => {
                setPartnerTekst(v);
                setPartner(null);
              })
            }
            onIzbor={odaberiPartnera}
            onPonisti={() => promijeniPartnera(() => {})}
            kljuc={(p) => p.partner_id}
            prikaz={(p) => (
              <>
                <span className="font-mono text-xs text-gray-400 mr-2">
                  {p.partner_id}
                </span>
                {p.naziv}
              </>
            )}
            desno={(p) => [p.grad, p.drzava].filter(Boolean).join(", ")}
            placeholder={
              ucitavanje
                ? "Učitavanje partnera..."
                : "Naziv, šifra, JIB ili PIB partnera..."
            }
            disabled={ucitavanje}
          />
          {partner && (
            <div className="rounded-xl px-3 py-2.5 bg-[#f4f1f9] dark:bg-[#1c1828] space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Znacka
                  tekst={jeIno ? "INO partner" : "Domaći partner"}
                  boja={jeIno ? INO_BOJA : PRIMARY}
                />
                <Znacka
                  tekst={uSistemuPdv ? "U sistemu PDV" : "Nije u sistemu PDV"}
                  boja={uSistemuPdv ? ACCENT : "#6b7280"}
                />
              </div>
              <div className="text-sm text-gray-700 dark:text-[#c5bfd8]">
                {[partner.adresa, partner.grad, partner.drzava]
                  .filter(Boolean)
                  .join(", ") || "—"}
              </div>
              <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm tabular-nums text-gray-700 dark:text-[#c5bfd8]">
                <span className="text-gray-500 dark:text-[#9e96b8]">JIB:</span>
                <span className="font-semibold">{partner.jib || "—"}</span>
                <span className="text-gray-500 dark:text-[#9e96b8]">PIB:</span>
                <span className="font-semibold">{partner.pib || "—"}</span>
              </div>
            </div>
          )}
        </div>

        {/* Podaci o računu */}
        <div className={`${karticaClass} ${nedostajeRacun ? nedostajeClass : ""}`}>
          <span
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: PRIMARY }}
          >
            Podaci o računu troška
          </span>
          {!partner && (
            <p className="text-xs text-gray-500 dark:text-[#9e96b8]">
              Prvo izaberite partnera.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_2fr] gap-3">
            <Field label="Broj računa">
              <input
                ref={brojRef}
                type="text"
                maxLength={100}
                value={brojRacuna}
                disabled={!partner}
                onChange={(e) => setBrojRacuna(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Datum računa">
              <DatumPolje
                value={datumRacuna}
                disabled={!partner}
                onChange={setDatumRacuna}
              />
            </Field>
            <Field label="Tip dokumenta (KUF)">
              <select
                value={tipDokumenta}
                disabled={!partner}
                onChange={(e) => setTipDokumenta(e.target.value)}
                className={inputClass}
              >
                {TIP_DOKUMENTA.map((t) => (
                  <option key={t.sifra} value={t.sifra}>
                    {t.sifra} - {t.naziv}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field
            label={
              <span className="flex items-center justify-between">
                Opis troška
                <button
                  type="button"
                  disabled={!partner}
                  onClick={() => setNoviOpisModal(true)}
                  className="flex items-center gap-1 text-xs font-semibold disabled:opacity-40"
                  style={{ color: PRIMARY }}
                >
                  <Plus size={12} />
                  Novi opis
                </button>
              </span>
            }
          >
            <Pretraga
              stavke={opisiFiltrirani}
              izabrana={!!opis}
              tekst={opisTekst}
              setTekst={(v) => {
                setOpisTekst(v);
                setOpis(null);
              }}
              onIzbor={odaberiOpis}
              onPonisti={() => {
                setOpis(null);
                setOpisTekst("");
              }}
              kljuc={(o) => o.sif_tabele}
              prikaz={(o) => o.opis_troska}
              desno={(o) => o.koto_knjizenja ?? ""}
              placeholder="Pretraga opisa troška..."
              disabled={!partner}
            />
            {!opis && opisTekst.trim() && opisiFiltrirani.length === 0 && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                Nema tog opisa u šifarniku — dodajte ga preko „Novi opis”.
              </p>
            )}
          </Field>
          <Field label="Dodatni opis (opciono)">
            <textarea
              rows={2}
              value={dodatniOpis}
              disabled={!partner}
              onChange={(e) => setDodatniOpis(e.target.value)}
              placeholder="Pojašnjenje troška, npr. period ili vozilo"
              className={`${inputClass} resize-none`}
            />
          </Field>
        </div>

        {/* Iznos i PDV */}
        <div className={`${karticaClass} ${nedostajeIznos ? nedostajeClass : ""}`}>
          <span
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: PRIMARY }}
          >
            Iznos i PDV
          </span>
          <Field label="Ukupno sa PDV-om">
            <input
              ref={ukupnoRef}
              type="number"
              step="0.01"
              min="0"
              value={ukupno}
              disabled={!partner}
              onChange={(e) => setUkupno(e.target.value)}
              className={`${inputClass} ${bezStrelica} text-right tabular-nums`}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={
                <span className="flex items-center justify-between">
                  Iskazani PDV
                  {iskazaniRucno && (
                    <button
                      type="button"
                      onClick={() => setIskazaniRucno(false)}
                      className="text-xs font-semibold"
                      style={{ color: PRIMARY }}
                      title={predloziPdv ? "Vrati na 17% od ukupnog" : "Vrati na 0"}
                    >
                      auto
                    </button>
                  )}
                </span>
              }
            >
              <input
                type="number"
                step="0.01"
                min="0"
                value={
                  iskazaniRucno
                    ? iskazaniUnos
                    : ukupnoBroj > 0
                      ? iskazaniAuto.toFixed(2)
                      : ""
                }
                disabled={!partner}
                onChange={(e) => {
                  setIskazaniUnos(e.target.value);
                  setIskazaniRucno(true);
                }}
                className={`${inputClass} ${bezStrelica} text-right tabular-nums`}
              />
            </Field>
            <Field
              label={
                <span className="flex items-center justify-between">
                  Ulazni PDV
                  {ulazniRucno && (
                    <button
                      type="button"
                      onClick={() => setUlazniRucno(false)}
                      className="text-xs font-semibold"
                      style={{ color: PRIMARY }}
                      title="Vrati na iznos iskazanog PDV-a"
                    >
                      = iskazani
                    </button>
                  )}
                </span>
              }
            >
              <input
                type="number"
                step="0.01"
                min="0"
                value={
                  ulazniRucno
                    ? ulazniUnos
                    : ukupnoBroj > 0
                      ? iskazani.toFixed(2)
                      : ""
                }
                disabled={!partner}
                onChange={(e) => {
                  setUlazniUnos(e.target.value);
                  setUlazniRucno(true);
                }}
                className={`${inputClass} ${bezStrelica} text-right tabular-nums`}
              />
            </Field>
          </div>
          <p className="text-xs text-gray-500 dark:text-[#9e96b8]">
            Ulazni PDV je dio iskazanog koji se može odbiti — npr. gorivo za
            putničko vozilo: ulazni 0.
          </p>
          {upozorenjePdv && (
            <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700/50 dark:bg-amber-900/20 dark:text-amber-300">
              <AlertTriangle size={14} className="flex-shrink-0" />
              {upozorenjePdv}
            </div>
          )}
          <Field label="Vrsta PDV-a">
            <div className="grid grid-cols-3 gap-2">
              {VRSTE_PDV.map((v) => (
                <button
                  key={v.kod}
                  type="button"
                  disabled={!partner}
                  onClick={() => setVrstaPdv(v.kod)}
                  className={izborDugmeClass(vrstaPdv === v.kod)}
                  style={
                    vrstaPdv === v.kod
                      ? { background: v.boja, borderColor: v.boja }
                      : {}
                  }
                >
                  {v.naziv}
                </button>
              ))}
            </div>
          </Field>
        </div>

        {/* Pregled i upis */}
        <div className={`${karticaClass} flex flex-col`}>
          <span
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: PRIMARY }}
          >
            Pregled
          </span>
          <div className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm text-gray-700 dark:text-[#c5bfd8]">
            <span>Osnovica (bez PDV-a)</span>
            <span className="text-right tabular-nums font-semibold">
              {formatBroj(osnovica)}
            </span>
            <span>Iskazani PDV</span>
            <span className="text-right tabular-nums font-semibold">
              {formatBroj(iskazani)}
            </span>
            <span>Ulazni PDV (odbitni)</span>
            <span className="text-right tabular-nums font-semibold">
              {formatBroj(ulazni)}
            </span>
            <span className="pt-1.5 border-t border-gray-200 dark:border-[#453a68] font-bold text-gray-800 dark:text-[#ede9f6]">
              Ukupno za plaćanje
            </span>
            <span className="pt-1.5 border-t border-gray-200 dark:border-[#453a68] text-right tabular-nums text-lg font-extrabold text-gray-800 dark:text-[#ede9f6]">
              {formatBroj(ukupnoBroj)} KM
            </span>
          </div>

          <div className="flex-1" />

          {greska && (
            <div className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400">
              <AlertTriangle size={15} className="flex-shrink-0" />
              {greska}
            </div>
          )}
          {uspjeh && (
            <div className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400">
              <CheckCircle2 size={15} className="flex-shrink-0" />
              {uspjeh}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() =>
                partner || imaUnesenihPodataka
                  ? setPotvrda({
                      naslov: "Poništavanje unosa",
                      poruka: "Obrisati sve unesene podatke?",
                      dugme: "Poništi",
                      akcija: ponistiSve,
                    })
                  : undefined
              }
              className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8]"
            >
              Poništi
            </button>
            <button
              type="button"
              onClick={upisi}
              disabled={upis}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: ACCENT }}
            >
              {upis && <Loader2 size={15} className="animate-spin" />}
              Upiši trošak
            </button>
          </div>

          {/* Diskretan podsjetnik na KUF broj zadnjeg upisanog troška */}
          {kufRezultat && (
            <button
              type="button"
              onClick={() => setPrikazanKuf(true)}
              title="Prikaži KUF broj zadnjeg troška"
              className="self-end text-xs text-gray-500 dark:text-[#9e96b8] hover:underline"
            >
              Zadnji trošak: {kufRezultat.dobavljac} · rač.{" "}
              {kufRezultat.brojRacuna} · KUF{" "}
              <b style={{ color: PRIMARY }}>{kufRezultat.kuf ?? "?"}</b>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
