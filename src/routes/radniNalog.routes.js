import { Router } from "express";
import * as RadniNalogController from "../controllers/radniNalog.controller.js";

const router = Router();

router.get("/magacin-1", RadniNalogController.getMagacin1);
router.get("/magacin-2", RadniNalogController.getMagacin2);
router.get("/unos-podaci", RadniNalogController.getUnosPodaci);
router.post("/prenos",RadniNalogController.prenosMagacin1Magacin2);
router.post("/unos-magacin-1", RadniNalogController.unosMagacin1);
router.get("/pregled/rn-m1", RadniNalogController.getPregledRnM1);
router.get("/pregled/m1-m2", RadniNalogController.getPregledM1M2);
router.get("/zatvoreni",RadniNalogController.getZatvoreniRadniNalozi);
router.get("/zatvoreni/:sifra", RadniNalogController.getZatvoreniRadniNalogDetalji);

export default router;
