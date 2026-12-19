import { Router } from "express";
import * as TroskoviController from "../controllers/troskovi.controller.js";

const router = Router();

router.get("/pregled", TroskoviController.getPregledTroskova);
router.get("/opisi",TroskoviController.getOpisiTroska);
router.post("/opisi", TroskoviController.unosOpisaTroska);
router.get("/kontni-plan", TroskoviController.getKontniPlan);
router.post("/unos", TroskoviController.unosTroska);

export default router;
