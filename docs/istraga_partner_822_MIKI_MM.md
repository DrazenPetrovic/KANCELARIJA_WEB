# Partner 822, MIKI M&M / s.p. Đurić Dragan: razlika u početnom stanju 2027

**Status:** otvoreno, uzrok nije nađen (02.01.2027). Ništa nije ispravljano.

## Razlika

| | Iznos (KM) |
|---|---|
| Početno stanje 2027 (`ziralni` i `erp`) | 20.262,31 |
| Izračunato iz kopije `ziralni_2026` | 20.718,74 |
| **Razlika** | **456,43** |

Po kopiji 2026 kupac duguje 456,43 KM **više** nego što je preneseno u 2027.

Računica: računi 2026 + početno stanje 2026 − uplate (vrste 0, 1, 6) + isplate i korekcije (vrste 5, 10, 12).

## Šta je poznato

- To je jedini kupac sa razlikom. Kod svih ostalih prenos se slaže.
- Ukupan iznos kod dobavljača slaže se u cent.
- Ne postoji jedan račun ili uplata od tačno 456,43 KM kod ovog partnera u `ziralni_2026`.

## Mogući uzroci (nije potvrđeno)

Podaci su vjerovatno promijenjeni između transfera i pravljenja kopije:

1. Račun je naknadno dodat ili mu je promijenjen iznos.
2. Uplata je naknadno obrisana, smanjena ili prebačena na drugu vrstu.
3. Razlika je zbir više manjih promjena.

## Upiti za istragu (samo čitaju)

```sql
-- 1) Računi, zadnji uneseni prvi
SELECT sifra_tabele, broj_racuna, vrsta_racuna_novi, datum_racuna, vreme,
       ukupno, storniran_racun, napomena
FROM ziralni_2026.racun_gl
WHERE sifra_kupca = 822
ORDER BY vreme DESC;

-- 2) Uplate, zadnje unesene prve
SELECT sifra_uplate, vrsta_uplate, datum_uplate, vreme_uplate,
       uplaceno, sifra_veze, sifra_blagajne, napomena
FROM ziralni_2026.uplate
WHERE sifra_partnera = 822
ORDER BY vreme_uplate DESC;

-- 3) Zbir uplata po vrsti (vrste van 0, 1, 5, 6, 10, 12 ne ulaze u stanje kupca)
SELECT vrsta_uplate, COUNT(*) AS broj, SUM(uplaceno) AS ukupno
FROM ziralni_2026.uplate
WHERE sifra_partnera = 822
GROUP BY vrsta_uplate;
```

Prvo pogledati dokumente iz zadnjih dana decembra 2026. i uporediti ih sa karticom i izvodima iz banke.

## Kad se utvrdi tačan iznos

- **Tačno je 20.262,31:** početno stanje ostaje, ispravlja se samo ako treba evidencija za 2026.
- **Tačno je 20.718,74:** ispraviti `duguje` u obje tabele: `ziralni.pocetno_stanje_partnera` i `erp.partneri_pocetno_stanje` (godina 2027).

## Zaključak istrage

_Upisati uzrok, datum i šta je ispravljeno._
