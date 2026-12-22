import { Router } from "express";
import * as RucController from "../controllers/ruc.controller.js";

const router = Router();

router.get("/po-racunima", RucController.getRucPoRacunima);
router.get("/po-proizvodima", RucController.getRucPoProizvodima);
router.get("/kretanje-proizvoda", RucController.getKretanjeProizvoda);

export default router;
