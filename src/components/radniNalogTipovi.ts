// Zajednički tipovi za modul Radni nalog

// Podaci koje "Zatvoreni radni nalozi" šalju u "Unos u Magacin 1"
export interface UvozNalogaStavka {
  sifra_proizvoda: string;
  naziv_proizvoda: string;
  kolicina: number; // zbir prihvaćenih količina
  sifre_magacin: number[]; // sifra_tabele_magacin iz detalja
}

export interface UvozNaloga {
  sifra_naloga: number;
  sirovina: string; // naziv rolne / vrste papira
  sifra_sirovine: number | string;
  tezina_utrosena: number; // tezina_sirovine - tezina_sirovine_nakon_rada
  otpad: number;
  radnik: string;
  stavke: UvozNalogaStavka[];
}
