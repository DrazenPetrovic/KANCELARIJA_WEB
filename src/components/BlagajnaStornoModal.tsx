import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { formatDatum, formatKM } from "./IzvodiPregled";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
const PRIMARY = "#785E9E";
const CRVENA = "#ef4444";
const MAX_REDOVA = 300;

// Storniranje gotovinske uplate — isključivo izborom iz liste
// (erp.blagajna_uplate_storno_pregled). Storno ide na otvorenu blagajnu, a
// procedura erp.blagajna_uplate_storno u istoj transakciji zabranjuje ponovno
// storniranje originala i vraća vezani račun u neplaćene.
// Potvrda traži rezultat slučajnog sabiranja da se storno ne uradi rutinski.

interface UplataZaStorno {
  sifra_uplate: number;
  vrsta_uplate: number | string | null;
  sifra_partnera: number | string | null;
  naziv_partnera: string | null;
  datum_uplate: string | null;
  uplaceno: number | string | null;
  sifra_veze: number | string | null;
  opis: string | null;
  napomena: string | null;
  sifra_blagajne: number | string;
  broj_racuna: number | string | null;
}

const nasumicno = (min: number, max: number) =>
  min + Math.floor(Math.random() * (max - min + 1));
const noviZadatak = () => ({ a: nasumicno(5, 19), b: nasumicno(5, 19) });

const imaRacun = (u: UplataZaStorno) =>
  Number(u.vrsta_uplate) === 1 && Number(u.sifra_veze) > 0;

const thCls =
  "sticky top-0 px-3 py-2 text-[10px] font-bold uppercase tracking-wide whitespace-nowrap text-white";

export function BlagajnaStornoModal({
  sifraBlagajne,
  onZatvori,
  onStornirano,
}: {
  sifraBlagajne: number | string;
  onZatvori: () => void;
  onStornirano: () => void;
}) {
  const [uplate, setUplate] = useState<UplataZaStorno[]>([]);
  const [loading, setLoading] = useState(true);
  const [greskaListe, setGreskaListe] = useState<string | null>(null);
  const [pretraga, setPretraga] = useState("");
  const [poruka, setPoruka] = useState<string | null>(null);

  const [izabrana, setIzabrana] = useState<UplataZaStorno | null>(null);
  const [zadatak, setZadatak] = useState(noviZadatak);
  const [odgovor, setOdgovor] = useState("");
  const [greska, setGreska] = useState<string | null>(null);
  const [slanje, setSlanje] = useState(false);

  const ucitaj = async () => {
    setLoading(true);
    setGreskaListe(null);
    try {
      const res = await fetch(`${API_URL}/api/blagajna/uplate-storno-pregled`, {
        credentials: "include",
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) {
        throw new Error(d.message || d.error || "Greška pri učitavanju uplata");
      }
      setUplate((d.data ?? []) as UplataZaStorno[]);
    } catch (e: unknown) {
      setUplate([]);
      setGreskaListe(
        e instanceof Error ? e.message : "Greška pri učitavanju uplata",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void ucitaj();
  }, []);

  const filtrirane = useMemo(() => {
    const q = pretraga.trim().toLowerCase();
    if (!q) return uplate;
    const qIznos = q.replace(",", ".");
    return uplate.filter(
      (u) =>
        String(u.sifra_uplate) === q ||
        String(u.sifra_blagajne) === q ||
        String(u.sifra_veze ?? "") === q ||
        (u.naziv_partnera ?? "").toLowerCase().includes(q) ||
        (u.opis ?? "").toLowerCase().includes(q) ||
        formatDatum(u.datum_uplate).includes(q) ||
        (Number(u.uplaceno) || 0).toFixed(2).startsWith(qIznos),
    );
  }, [uplate, pretraga]);

  const izaberi = (u: UplataZaStorno) => {
    setIzabrana(u);
    setZadatak(noviZadatak());
    setOdgovor("");
    setGreska(null);
    setPoruka(null);
  };

  const storniraj = async () => {
    if (!izabrana || slanje) return;
    if (Number(odgovor) !== zadatak.a + zadatak.b) {
      setGreska(
        "Rezultat nije tačan. Uplata NIJE stornirana — riješite novi zadatak.",
      );
      setZadatak(noviZadatak());
      setOdgovor("");
      return;
    }
    setSlanje(true);
    setGreska(null);
    try {
      const res = await fetch(`${API_URL}/api/blagajna/uplate-storno`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sifra_uplate: izabrana.sifra_uplate }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) {
        throw new Error(d.message || d.error || "Greška pri storniranju uplate");
      }
      setPoruka(
        `Stornirana uplata #${izabrana.sifra_uplate} — ${formatKM(izabrana.uplaceno)}` +
          (imaRacun(izabrana) ? ". Račun je vraćen u neplaćene." : "."),
      );
      setIzabrana(null);
      onStornirano();
      void ucitaj();
    } catch (e: unknown) {
      setGreska(
        e instanceof Error ? e.message : "Greška pri storniranju uplate",
      );
      setZadatak(noviZadatak());
      setOdgovor("");
    } finally {
      setSlanje(false);
    }
  };

  return (
    <>
      {/* Lista uplata */}
      <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 px-4">
        <div className="w-full max-w-5xl max-h-[85vh] flex flex-col rounded-2xl border border-gray-200 dark:border-[#3a3158] bg-white dark:bg-[#261f38] shadow-2xl overflow-hidden">
          <div
            className="px-4 py-2.5 flex items-center gap-3"
            style={{ background: CRVENA }}
          >
            <span className="flex-1 text-xs font-extrabold tracking-widest uppercase text-white">
              Storniranje gotovinske uplate ({filtrirane.length})
            </span>
            <button
              type="button"
              onClick={onZatvori}
              disabled={slanje}
              title="Zatvori"
              className="text-white/80 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-4 space-y-2 border-b border-gray-100 dark:border-[#2d2648]">
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#5f5878]"
              />
              <input
                type="text"
                value={pretraga}
                onChange={(e) => setPretraga(e.target.value)}
                autoFocus
                placeholder="Partner, opis, iznos, datum, šifra uplate ili broj blagajne..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-[#785E9E] bg-white dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6]"
              />
            </div>
            {poruka && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-green-700 dark:text-green-400">
                <CheckCircle2 size={14} />
                {poruka}
              </p>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-gray-400 dark:text-[#5f5878]">
              <Loader2
                size={18}
                className="animate-spin"
                style={{ color: PRIMARY }}
              />
              Učitavanje uplata...
            </div>
          ) : greskaListe ? (
            <div className="flex items-center justify-center gap-2 px-4 py-16 text-sm text-red-500">
              <AlertCircle size={15} />
              {greskaListe}
            </div>
          ) : filtrirane.length === 0 ? (
            <div className="px-3 py-8 text-center text-sm text-gray-400 dark:text-[#5f5878]">
              {uplate.length === 0
                ? "Nema uplata koje se mogu stornirati."
                : "Nema uplata za tu pretragu."}
            </div>
          ) : (
            <div className="flex-1 overflow-auto">
              <table className="table-auto w-full text-sm">
                <thead>
                  <tr>
                    {["Uplata", "Blagajna", "Datum", "Partner", "Opis"].map(
                      (n) => (
                        <th
                          key={n}
                          className={`${thCls} text-left`}
                          style={{ background: PRIMARY }}
                        >
                          {n}
                        </th>
                      ),
                    )}
                    <th
                      className={`${thCls} text-right`}
                      style={{ background: PRIMARY }}
                    >
                      Iznos
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtrirane.slice(0, MAX_REDOVA).map((u) => (
                    <tr
                      key={u.sifra_uplate}
                      onClick={() => izaberi(u)}
                      title="Klik za storniranje"
                      className="border-b border-gray-200 dark:border-[#3a3158] cursor-pointer text-gray-600 dark:text-[#c5bfd8] hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <td className="px-3 py-1 whitespace-nowrap">
                        {u.sifra_uplate}
                      </td>
                      <td className="px-3 py-1 whitespace-nowrap">
                        {u.sifra_blagajne}
                      </td>
                      <td className="px-3 py-1 whitespace-nowrap">
                        {formatDatum(u.datum_uplate)}
                      </td>
                      <td className="px-3 py-1 font-bold text-gray-800 dark:text-[#ede9f6]">
                        <span
                          className="block truncate max-w-[260px]"
                          title={u.naziv_partnera ?? undefined}
                        >
                          {u.naziv_partnera ?? `Partner #${u.sifra_partnera}`}
                        </span>
                      </td>
                      <td className="px-3 py-1">
                        <span
                          className="block truncate max-w-[280px]"
                          title={u.opis ?? undefined}
                        >
                          {u.opis || "–"}
                        </span>
                      </td>
                      <td
                        className="px-3 py-1 text-right font-bold whitespace-nowrap"
                        style={{ color: PRIMARY }}
                      >
                        {formatKM(u.uplaceno)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtrirane.length > MAX_REDOVA && (
                <p className="px-3 py-2 text-center text-xs text-gray-400 dark:text-[#5f5878]">
                  Prikazano prvih {MAX_REDOVA} — suzite pretragu za ostale.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Potvrda — namjerno nema Enter potvrde ni fokusa na dugmetu */}
      {izabrana && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-2xl border-2 border-red-500 bg-white dark:bg-[#261f38] shadow-2xl overflow-hidden">
            <div
              className="px-4 py-2.5 flex items-center gap-2 text-xs font-extrabold tracking-widest uppercase text-white"
              style={{ background: CRVENA }}
            >
              <AlertCircle size={15} />
              Potvrda storniranja
            </div>
            <div className="p-5 space-y-4">
              <div className="text-sm text-gray-600 dark:text-[#c5bfd8]">
                <p className="text-base font-bold text-gray-800 dark:text-[#ede9f6]">
                  {izabrana.naziv_partnera ??
                    `Partner #${izabrana.sifra_partnera}`}
                </p>
                <p>
                  Uplata #{izabrana.sifra_uplate} ·{" "}
                  {formatDatum(izabrana.datum_uplate)} · blagajna #
                  {izabrana.sifra_blagajne}
                </p>
                {izabrana.opis && <p>{izabrana.opis}</p>}
                <p className="mt-1 text-2xl font-extrabold text-red-500">
                  {formatKM(-Number(izabrana.uplaceno))}
                </p>
              </div>

              <ul className="px-3 py-2 rounded-xl text-xs list-disc list-inside bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400">
                <li>Storno se upisuje na otvorenu blagajnu #{sifraBlagajne}.</li>
                {imaRacun(izabrana) && (
                  <li>
                    Račun{" "}
                    {izabrana.broj_racuna != null
                      ? `br. ${izabrana.broj_racuna} `
                      : ""}
                    se vraća u NEPLAĆENE.
                  </li>
                )}
                <li>Ova uplata se više neće moći stornirati.</li>
              </ul>

              <div>
                <label
                  htmlFor="storno-odgovor"
                  className="block text-xs text-gray-500 dark:text-[#7d7498] mb-1"
                >
                  Za potvrdu upišite rezultat:
                </label>
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-extrabold whitespace-nowrap text-gray-800 dark:text-[#ede9f6]">
                    {zadatak.a} + {zadatak.b} =
                  </span>
                  <input
                    id="storno-odgovor"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    autoFocus
                    maxLength={3}
                    value={odgovor}
                    onChange={(e) => {
                      setOdgovor(e.target.value.replace(/\D/g, ""));
                      setGreska(null);
                    }}
                    disabled={slanje}
                    className="w-24 px-3 py-2 text-xl font-bold text-center border-2 border-gray-200 dark:border-[#3a3158] rounded-xl focus:outline-none focus:border-red-500 bg-white dark:bg-[#1c1828] text-gray-800 dark:text-[#ede9f6]"
                  />
                </div>
              </div>

              {greska && (
                <p className="flex items-center gap-1.5 text-xs text-red-500">
                  <AlertCircle size={13} className="flex-shrink-0" />
                  {greska}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIzabrana(null)}
                  disabled={slanje}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-gray-200 dark:border-[#3a3158] text-gray-600 dark:text-[#c5bfd8] hover:bg-gray-50 dark:hover:bg-[#2d2648] disabled:opacity-50"
                >
                  Odustani
                </button>
                <button
                  type="button"
                  onClick={() => void storniraj()}
                  disabled={slanje || odgovor === ""}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ background: CRVENA }}
                >
                  {slanje ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <RotateCcw size={13} />
                  )}
                  Storniraj uplatu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
