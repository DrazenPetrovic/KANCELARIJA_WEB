-- Dopuna praznog opisa u ziralni.nalog_blagajni (isplate unesene bez opisa).
-- Opis je određen po istoriji istog dobavljača.

START TRANSACTION;

-- Polog pazara (KARPAS, broj_racuna = Nova Banka izvod)
UPDATE ziralni.nalog_blagajni
SET opis = 'Polog pazara'
WHERE sifra IN (1089, 1090) AND (opis = '' OR opis IS NULL);

-- Reprezentacija: SISTEMS (124x), BALDY (18x), MALA STANICA IPP (3x), VIA FERRATA (2x)
UPDATE ziralni.nalog_blagajni
SET opis = 'Reprezentacija'
WHERE sifra IN (
  1070, 1071, 1072, 1073, 1074, 1075, 1076, 1077, 1078, 1079, 1080, 1081,
  1084, 1085, 1086,
  1091, 1092,
  1093, 1094, 1095, 1096, 1097, 1098, 1099, 1100,
  1103, 1104, 1105,
  1106, 1107, 1108, 1109
) AND (opis = '' OR opis IS NULL);

-- Bez istorije kod dobavljača — provjeriti prije otkomentarisanja:
-- 1082, 1083  SOKO s.p.          (vjerovatno Reprezentacija, kao SOKO S&N)
-- 1087        MALA STANICA s.p.  (vjerovatno Reprezentacija, kao MALA STANICA IPP)
-- 1088        SECOND HAND BOUTIQUE /s.p.Danijel P. (45.00 KM) — nepoznato
-- UPDATE ziralni.nalog_blagajni SET opis = 'Reprezentacija'
-- WHERE sifra IN (1082, 1083, 1087) AND (opis = '' OR opis IS NULL);
-- UPDATE ziralni.nalog_blagajni SET opis = '???' WHERE sifra = 1088 AND (opis = '' OR opis IS NULL);

COMMIT;
