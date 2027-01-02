import { Router } from "express";
import * as MagaciniController from "../controllers/magacini.controller.js";

const router = Router();

router.get("/lager/:magacin", MagaciniController.getLager);
router.get("/prenosi-2-3", MagaciniController.getPrenosi23);

export default router;
