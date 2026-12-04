import { Router } from "express";
import * as IosController from "../controllers/ios.controller.js";
import { verifyToken } from "../middleware/auth.js";

const router = Router();

router.get("/pregled", IosController.pregled);
router.post("/unos", verifyToken, IosController.unos);
router.post("/azuriranje", verifyToken, IosController.azuriranje);

export default router;
