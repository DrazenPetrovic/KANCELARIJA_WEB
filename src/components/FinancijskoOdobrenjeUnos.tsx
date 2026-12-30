import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Search, X } from "lucide-react";

// Financijsko odobrenje dobavljača (Ulazi) — npr. 2% na godišnji promet.
// Umanjuje dug prema dobavljaču u kartici partnera, a stanje se ne dira.
// Upisuje se kao KO: kalkulacija_gl u minusu + jedna stavka u kalkulacija_po
// (proizvod 2000, količina -1). Vidi docs/kalkulacija_financijsko_odobrenje.sql.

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

const inputClass =
  "w-full px-3 py-2.5 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] bg-white dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6] disabled:opacity-50";
const bezStrelica =
  "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";
const labelClass =
  "block text-xs font-semibold text-gray-600 dark:text-[#a89fc2] mb-1";
const karticaClass =
  "bg-white dark:bg-[#261f38] rounded-2xl border border-gray-100 dark:border-[#2d2648] shadow-sm p-5 space-y-3";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const formatBroj = (v: number) =>
  v.toLocaleString("bs-BA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const formatDatumDMY = (iso: string) => {
  const [g, m, d] = iso.split("-");
  return g && m && d ? `${d}.${m}.${g}` : null;
};

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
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

const Naslov = ({ children }: { children: React.ReactNode }) => (
  <span
    className="block text-xs font-bold uppercase tracking-wider"
    style={{ color: PRIMARY }}
  >
    {children}
  </span>
);

export function FinancijskoOdobrenjeUnos() {
  const [partneri, setPartneri] = useState<Partner[]>([]);
  const [drzave, setDrzave] = useState<Drzava[]>([]);
  const [ucitavanje, setUcitavanje] = useState(true);

  const [partner, setPartner] = useState<Partner | null>(null);
  const [pretraga, setPretraga] = useState("");
  const [lista, setLista] = useState(false);
  const [oznacen, setOznacen] = useState(0);

  const [brojDokumenta, setBrojDokumenta] = useState("");
  const [datum, setDatum] = useState("");
  const [valuta, setValuta] = useState("");
  // Valuta prati datum dokumenta dok je operater ne promijeni.
  const [valutaRucno, setValutaRucno] = useState(false);
  const [iznos, setIznos] = useState("");
  // Sa PDV-om se unosi sa dokumenta, ne računa se.
  const [iznosSaPdv, setIznosSaPdv] = useState("");
  const [saPdv, setSaPdv] = useState(false);

  const [potvrda, setPotvrda] = useState(false);
  const [upis, setUpis] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);
  const [uspjeh, setUspjeh] = useState<string | null>(null);
  // KUF broj zadnjeg odobrenja — operater ga upisuje na dokument.
  const [kufRezultat, setKufRezultat] = useState<{
    kuf: number | null;
    brojDokumenta: string;
    dobavljac: string;
  } | null>(null);
  const [prikazanKuf, setPrikazanKuf] = useState(false);

  const partnerRef = useRef<HTMLInputElement>(null);
  const brojRef = useRef<HTMLInputElement>(null);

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
      dohvati<Partner>(
        "/api/partneri/lista-sve",
        "Greška pri učitavanju partnera",
      ),
      dohvati<Drzava>("/api/partneri/drzave", "Greška pri učitavanju država"),
    ])
      .then(([p, d]) => {
        setPartneri(p.filter((x) => Number(x.aktivan ?? 1) === 1));
        setDrzave(d);
      })
      .catch((err) =>
        setGreska(err instanceof Error ? err.message : "Nepoznata greška"),
      )
      .finally(() => setUcitavanje(false));
  }, []);

  useEffect(() => {
    if (!potvrda) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPotvrda(false);
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [potvrda]);

  const jeInoPartner = (p: Partner | null) => {
    if (!p?.drzava) return false;
    const d = drzave.find((x) => x.naziv_drzave === p.drzava);
    return !!d && Number(d.sifra_drzave) !== SIFRA_DRZAVE_BIH;
  };
  const uPdv = (p: Partner | null) => Number(p?.pdv_obveznik ?? 0) === 1;
  const jeIno = jeInoPartner(partner);
  // PDV može iskazati samo domaći dobavljač u sistemu PDV-a.
  const mozePdv = !!partner && !jeIno && uPdv(partner);

  const filtrirani = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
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
  }, [partneri, pretraga]);

  const osnovica = round2(parseFloat(iznos) || 0);
  const imaPdv = mozePdv && saPdv;
  const ukupno = imaPdv ? round2(parseFloat(iznosSaPdv) || 0) : osnovica;
  const pdv = Math.max(0, round2(ukupno - osnovica));

  const odaberi = (p: Partner) => {
    setPartner(p);
    setPretraga(p.naziv);
    setLista(false);
    setSaPdv(!jeInoPartner(p) && uPdv(p));
    setGreska(null);
    setUspjeh(null);
    setTimeout(() => brojRef.current?.focus(), 0);
  };

  const ponisti = () => {
    setPartner(null);
    setPretraga("");
    setBrojDokumenta("");
    setDatum("");
    setValuta("");
    setValutaRucno(false);
    setIznos("");
    setIznosSaPdv("");
    setSaPdv(false);
    setGreska(null);
  };

  const provjeri = () => {
    if (upis) return;
    setUspjeh(null);
    if (!partner) return setGreska("Izaberite partnera.");
    if (!brojDokumenta.trim()) return setGreska("Unesite broj dokumenta.");
    if (!datum) return setGreska("Unesite datum dokumenta.");
    if (!valuta) return setGreska("Unesite datum valute.");
    if (valuta < datum)
      return setGreska("Datum valute ne može biti prije datuma dokumenta.");
    if (!(osnovica > 0)) return setGreska("Unesite iznos bez PDV-a.");
    if (imaPdv && !(ukupno > 0)) return setGreska("Unesite iznos sa PDV-om.");
    if (imaPdv && ukupno <= osnovica)
      return setGreska("Iznos sa PDV-om mora biti veći od iznosa bez PDV-a.");
    setGreska(null);
    setPotvrda(true);
  };

  const upisi = async () => {
    if (!partner || upis) return;
    setPotvrda(false);
    setUpis(true);
    setGreska(null);
    try {
      const res = await fetch(
        `${API_URL}/api/kalkulacije/financijsko-odobrenje`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            sifra_dobavljaca: partner.partner_id,
            broj_racuna: brojDokumenta.trim(),
            datum_kalkulacije: datum,
            valuta,
            ukupno_km: osnovica,
            ukupno_pdv: pdv,
          }),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success)
        throw new Error(json?.error || `Greška pri upisu (HTTP ${res.status})`);
      const sifra = json.data?.sifra_kalkulacije;
      const kuf = Number(json.data?.kuf_broj);
      setKufRezultat({
        kuf: Number.isFinite(kuf) && kuf > 0 ? kuf : null,
        brojDokumenta: brojDokumenta.trim(),
        dobavljac: partner.naziv,
      });
      setPrikazanKuf(true);
      setUspjeh(
        `Odobrenje je upisano${sifra ? ` (KO br. ${sifra})` : ""}: ${partner.naziv}, ${formatBroj(ukupno)} KM.`,
      );
      ponisti();
    } catch (err) {
      setGreska(
        `Odobrenje NIJE upisano: ${err instanceof Error ? err.message : "Nepoznata greška"}`,
      );
    } finally {
      setUpis(false);
    }
  };

  const zakljucano = !partner || upis;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      {potvrda && partner && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50"
          onMouseDown={() => setPotvrda(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#261f38] border border-gray-100 dark:border-[#2d2648] shadow-2xl p-6 space-y-4"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-gray-800 dark:text-[#ede9f6]">
              Upis financijskog odobrenja
            </h3>
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-xl bg-[#f4f1f9] dark:bg-[#1c1828] px-3 py-2.5 text-sm text-gray-700 dark:text-[#c5bfd8]">
              <span>Dobavljač:</span>
              <b>{partner.naziv}</b>
              <span>Dokument:</span>
              <b>
                {brojDokumenta.trim()} · {formatDatumDMY(datum)}
              </b>
              <span>Bez PDV-a:</span>
              <b className="tabular-nums">{formatBroj(osnovica)} KM</b>
              <span>PDV:</span>
              <b className="tabular-nums">{formatBroj(pdv)} KM</b>
              <span>Dug se umanjuje za:</span>
              <b className="tabular-nums">{formatBroj(ukupno)} KM</b>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPotvrda(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8]"
              >
                Odustani
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => void upisi()}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
                style={{ background: PRIMARY }}
              >
                Upiši
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KUF broj nakon upisa — operater ga upisuje na dokument */}
      {prikazanKuf && kufRezultat && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#261f38] border border-gray-100 dark:border-[#2d2648] shadow-2xl p-6 space-y-4 text-center">
            <h3 className="text-lg font-bold text-gray-800 dark:text-[#ede9f6]">
              Odobrenje je upisano
            </h3>
            {kufRezultat.kuf !== null ? (
              <>
                <p className="text-sm text-gray-600 dark:text-[#c5bfd8]">
                  Upišite na dokument <b>{kufRezultat.brojDokumenta}</b>{" "}
                  dobavljača <b>{kufRezultat.dobavljac}</b>:
                </p>
                <div
                  className="rounded-2xl border-2 py-4"
                  style={{ borderColor: PRIMARY }}
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-[#9e96b8]">
                    KUF broj
                  </div>
                  <div
                    className="text-5xl font-bold tabular-nums"
                    style={{ color: PRIMARY }}
                  >
                    {kufRezultat.kuf}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-red-600 dark:text-red-400">
                KUF broj nije vraćen. Odobrenje je ipak upisano.
              </p>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => {
                setPrikazanKuf(false);
                setTimeout(() => partnerRef.current?.focus(), 0);
              }}
              className="w-full px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
              style={{ background: PRIMARY }}
            >
              U redu
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={karticaClass}>
          <Naslov>Partner (dobavljač)</Naslov>
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              ref={partnerRef}
              type="text"
              value={pretraga}
              disabled={ucitavanje || upis}
              placeholder={
                ucitavanje
                  ? "Učitavanje partnera..."
                  : "Naziv, šifra, JIB ili PIB partnera..."
              }
              onChange={(e) => {
                setPretraga(e.target.value);
                setPartner(null);
                setLista(true);
                setOznacen(0);
              }}
              onFocus={() => {
                if (!partner) setLista(true);
              }}
              onBlur={() => setTimeout(() => setLista(false), 150)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setLista(true);
                  setOznacen((i) => Math.min(i + 1, filtrirani.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setOznacen((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const p = filtrirani[oznacen];
                  if (p && !partner) odaberi(p);
                } else if (e.key === "Escape") {
                  setLista(false);
                }
              }}
              className={`${inputClass} pl-9 pr-9`}
            />
            {pretraga && !upis && (
              <button
                type="button"
                tabIndex={-1}
                title="Ukloni izabranog partnera"
                onClick={() => {
                  setPartner(null);
                  setPretraga("");
                  setTimeout(() => partnerRef.current?.focus(), 0);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={15} />
              </button>
            )}
            {lista && !partner && filtrirani.length > 0 && (
              <div className="absolute z-30 mt-1 w-full max-h-72 overflow-y-auto rounded-xl border border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#1c1828] shadow-xl">
                {filtrirani.map((p, i) => (
                  <button
                    key={p.partner_id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      odaberi(p);
                    }}
                    onMouseEnter={() => setOznacen(i)}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${
                      i === oznacen ? "bg-purple-50 dark:bg-[#2d2648]" : ""
                    } text-gray-700 dark:text-[#c5bfd8]`}
                  >
                    <span className="truncate">
                      <span className="font-mono text-xs text-gray-400 mr-2">
                        {p.partner_id}
                      </span>
                      {p.naziv}
                    </span>
                    <span className="flex-shrink-0 text-xs text-gray-500 dark:text-[#9e96b8]">
                      {[p.grad, p.drzava].filter(Boolean).join(", ")}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {partner && (
            <div className="rounded-xl px-3 py-2.5 bg-[#f4f1f9] dark:bg-[#1c1828] space-y-1.5 text-sm text-gray-700 dark:text-[#c5bfd8]">
              <div className="flex flex-wrap gap-1.5">
                <Znacka
                  tekst={jeIno ? "INO partner" : "Domaći partner"}
                  boja={jeIno ? INO_BOJA : PRIMARY}
                />
                <Znacka
                  tekst={uPdv(partner) ? "U sistemu PDV" : "Nije u sistemu PDV"}
                  boja={uPdv(partner) ? ACCENT : "#6b7280"}
                />
              </div>
              <div>
                {[partner.adresa, partner.grad, partner.drzava]
                  .filter(Boolean)
                  .join(", ") || "—"}
              </div>
              <div className="tabular-nums">
                JIB: <b>{partner.jib || "—"}</b> · PIB:{" "}
                <b>{partner.pib || "—"}</b>
              </div>
            </div>
          )}
        </div>

        <div className={karticaClass}>
          <Naslov>Podaci o odobrenju</Naslov>
          <Field label="Broj dokumenta">
            <input
              ref={brojRef}
              type="text"
              maxLength={100}
              value={brojDokumenta}
              disabled={zakljucano}
              onChange={(e) => setBrojDokumenta(e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Datum dokumenta">
              <DatumPolje
                value={datum}
                disabled={zakljucano}
                onChange={(v) => {
                  setDatum(v);
                  if (!valutaRucno) setValuta(v);
                }}
              />
            </Field>
            <Field label="Datum valute">
              <DatumPolje
                value={valuta}
                disabled={zakljucano}
                onChange={(v) => {
                  setValuta(v);
                  setValutaRucno(true);
                }}
              />
            </Field>
          </div>
          <Field label="PDV">
            {jeIno ? (
              // INO dobavljač nema PDV-a, pa nema ni izbora.
              <div className="px-3 py-2.5 rounded-xl text-sm font-semibold bg-[#f4f1f9] dark:bg-[#1c1828] text-gray-600 dark:text-[#c5bfd8]">
                Bez PDV-a (INO)
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {[false, true].map((v) => {
                  const aktivno = (mozePdv && saPdv) === v;
                  return (
                    <button
                      key={String(v)}
                      type="button"
                      disabled={zakljucano || (v && !mozePdv)}
                      onClick={() => setSaPdv(v)}
                      className={`px-2 py-2 rounded-xl text-sm font-semibold border-2 transition-all disabled:opacity-50 ${
                        aktivno
                          ? "text-white"
                          : "text-gray-600 dark:text-[#c5bfd8] border-gray-200 dark:border-[#3a3158]"
                      }`}
                      style={
                        aktivno
                          ? { background: PRIMARY, borderColor: PRIMARY }
                          : {}
                      }
                    >
                      {v ? "Sa PDV-om" : "Bez PDV-a"}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Iznos bez PDV-a (KM)">
              <input
                type="number"
                step="0.01"
                min="0"
                value={iznos}
                disabled={zakljucano}
                onChange={(e) => setIznos(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    provjeri();
                  }
                }}
                className={`${inputClass} ${bezStrelica} text-right tabular-nums`}
              />
            </Field>
            {imaPdv && (
              <Field label="Iznos sa PDV-om (KM)">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={iznosSaPdv}
                  disabled={zakljucano}
                  onChange={(e) => setIznosSaPdv(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      provjeri();
                    }
                  }}
                  className={`${inputClass} ${bezStrelica} text-right tabular-nums`}
                />
              </Field>
            )}
          </div>
        </div>
      </div>

      <div className={karticaClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm tabular-nums text-gray-600 dark:text-[#c5bfd8]">
            Bez PDV-a {formatBroj(osnovica)} · PDV {formatBroj(pdv)} ·{" "}
            <b className="text-base text-gray-800 dark:text-[#ede9f6]">
              Dug se umanjuje za {formatBroj(ukupno)} KM
            </b>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-[#9e96b8]">
              Samo financijski: stanje i nabavne cijene se ne mijenjaju.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={ponisti}
              disabled={upis}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] disabled:opacity-50"
            >
              Poništi
            </button>
            <button
              type="button"
              onClick={provjeri}
              disabled={upis}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: ACCENT }}
            >
              {upis && <Loader2 size={15} className="animate-spin" />}
              Upiši odobrenje
            </button>
          </div>
        </div>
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
        {kufRezultat && (
          <button
            type="button"
            onClick={() => setPrikazanKuf(true)}
            title="Prikaži KUF broj zadnjeg odobrenja"
            className="text-xs text-gray-500 dark:text-[#9e96b8] hover:underline"
          >
            Zadnje odobrenje: {kufRezultat.dobavljac} · dok.{" "}
            {kufRezultat.brojDokumenta} · KUF{" "}
            <b style={{ color: PRIMARY }}>{kufRezultat.kuf ?? "?"}</b>
          </button>
        )}
      </div>
    </div>
  );
}
