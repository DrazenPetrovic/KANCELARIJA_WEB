import { Router } from "express";
import * as KalkulacijeController from "../controllers/kalkulacije.controller.js";

const router = Router();

router.get("/pojedinacna", KalkulacijeController.getKalkulacijaPojedinacna);
router.get("/glavni", KalkulacijeController.getKalkulacijeGlavni);
router.get("/stavke", KalkulacijeController.getKalkulacijeStavke);
router.get(
  "/zavisni-troskovi",
  KalkulacijeController.getKalkulacijeZavisniTroskovi,
);
router.get(
  "/zavisni-troskovi/vrste",
  KalkulacijeController.getZavisanTrosakVrste,
);
router.get(
  "/zadnja-cijena/:sifraProizvoda",
  KalkulacijeController.getZadnjaCijenaProizvoda,
);
router.post("/unos", KalkulacijeController.unosKalkulacije);
router.post("/storno", KalkulacijeController.stornoKalkulacije);
router.post("/storno-stavke", KalkulacijeController.stornoStavkiKalkulacije);
router.post(
  "/financijsko-odobrenje",
  KalkulacijeController.unosFinancijskogOdobrenja,
);

export default router;
