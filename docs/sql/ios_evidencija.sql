-- Evidencija izvoda otvorenih stavki (IOS) — praćenje štampe, slanja i povrata.
--
-- Status:
--   1 = ODŠTAMPAN           (nije poslan; ponovna štampa osvježava isti red i token)
--   2 = POSLAN              (skeniran pri slanju; zaključan, više se ne mijenja)
--   3 = VRAĆEN - SAGLASAN
--   4 = VRAĆEN - OSPOREN    (osporeni_iznos + napomena_povrata)
--   5 = PREĆUTNO USAGLAŠEN  (istekao rok bez odgovora)
--   6 = ZAMIJENJEN          (poslan pa ponovo izdat — vidi zamijenjen_sa_ios_id)
--
-- Token (barkod Code128): IOS-<godina>-<redni_broj 6 cifara>, npr. IOS-2026-000123.
-- Redni broj se dodjeljuje po godini (MAX + 1 u proceduri unosa).

CREATE TABLE erp.ios_evidencija (
  ios_id               INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  godina               SMALLINT      NOT NULL,
  redni_broj           INT UNSIGNED  NOT NULL,
  token                VARCHAR(20)   GENERATED ALWAYS AS
                         (CONCAT('IOS-', godina, '-', LPAD(redni_broj, 6, '0'))) STORED,

  partner_id           INT UNSIGNED  NOT NULL,
  na_dan               DATE          NOT NULL,
  mjesto               VARCHAR(100)  NULL,
  rok_dana             SMALLINT      NOT NULL DEFAULT 8,

  -- Snimak stanja u trenutku (zadnje) štampe — kartica se kasnije mijenja.
  ukupno_duguje        DECIMAL(15,2) NOT NULL DEFAULT 0,
  ukupno_potrazuje     DECIMAL(15,2) NOT NULL DEFAULT 0,
  saldo                DECIMAL(15,2) NOT NULL DEFAULT 0,
  stavke_json          JSON          NULL,

  status               TINYINT       NOT NULL DEFAULT 1,

  -- Štampa
  datum_kreiranja      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  operater_kreiranja   VARCHAR(100)  NULL,
  datum_zadnje_stampe  DATETIME      NULL,
  operater_stampe      VARCHAR(100)  NULL,
  broj_stampanja       SMALLINT      NOT NULL DEFAULT 1,

  -- Slanje (skeniranje pri pakovanju u kovertu)
  datum_slanja         DATETIME      NULL,
  operater_slanja      VARCHAR(100)  NULL,

  -- Povrat (skeniranje vraćenog primjerka)
  datum_povrata        DATETIME      NULL,
  operater_povrata     VARCHAR(100)  NULL,
  osporeni_iznos       DECIMAL(15,2) NULL,
  napomena_povrata     VARCHAR(500)  NULL,

  -- Zamjena: stari (poslani) IOS pokazuje na novi koji ga je zamijenio.
  zamijenjen_sa_ios_id INT UNSIGNED  NULL,

  -- Najviše jedan neposlan (status 1) IOS po partneru: kolona je NULL za sve
  -- ostale statuse, a UNIQUE dozvoljava više NULL vrijednosti.
  otvoren_partner_id   INT UNSIGNED  GENERATED ALWAYS AS
                         (IF(status = 1, partner_id, NULL)) STORED,

  PRIMARY KEY (ios_id),
  UNIQUE KEY uq_ios_godina_broj (godina, redni_broj),
  UNIQUE KEY uq_ios_token (token),
  UNIQUE KEY uq_ios_otvoren_partner (otvoren_partner_id),
  KEY ix_ios_partner (partner_id),
  KEY ix_ios_status (status),
  KEY ix_ios_na_dan (na_dan),
  CONSTRAINT fk_ios_zamijenjen
    FOREIGN KEY (zamijenjen_sa_ios_id) REFERENCES erp.ios_evidencija (ios_id),
  CONSTRAINT chk_ios_status CHECK (status BETWEEN 1 AND 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
