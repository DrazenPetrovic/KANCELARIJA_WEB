import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { env } from "./config/env.js";
import { citajGodinu } from "./config/godine.js";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import preglediRoutes from "./routes/pregledi.routes.js";
import kliseRoutes from "./routes/klise.routes.js";
import narudzbeRoutes from "./routes/narudzbe.routes.js";
import terenRoutes from "./routes/teren.routes.js";
import artikliRoutes from "./routes/artikli.routes.js";
import proizvodiRoutes from "./routes/proizvodi.routes.js";
import partneriRoutes from "./routes/partneri.routes.js";
import tradeOrdersRoutes from "./routes/trade-orders.routes.js";
import gradoviRoutes from "./routes/gradovi.routes.js";
import radniciRoutes from "./routes/radnici.routes.js";
import nivelacijeRoutes from "./routes/nivelacije.routes.js";
import racuniRoutes from "./routes/racuni.routes.js";
import mjesecniPrihodiRoutes from "./routes/mjesecniPrihodi.routes.js";
import preglediRazniRoutes from "./routes/preglediRazni.routes.js";
import izvodiRoutes from "./routes/izvodi.routes.js";
import bankeRoutes from "./routes/banke.routes.js";
import blagajnaRoutes from "./routes/blagajna.routes.js";
import karticeRoutes from "./routes/kartice.routes.js";
import kalkulacijeRoutes from "./routes/kalkulacije.routes.js";
import trgovackeKnjigeRoutes from "./routes/trgovackeKnjige.routes.js";
import backupRoutes from "./routes/backup.routes.js";
import poslovanjeRoutes from "./routes/poslovanje.routes.js";
import radniNalogRoutes from "./routes/radniNalog.routes.js";
import iosRoutes from "./routes/ios.routes.js";
import troskoviRoutes from "./routes/troskovi.routes.js";
import rucRoutes from "./routes/ruc.routes.js";
import magaciniRoutes from "./routes/magacini.routes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const createApp = () => {
  const app = express();

  if (env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    }),
  );
  app.use(express.json());
  app.use(cookieParser());

  app.use("/api", healthRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/pregledi", preglediRoutes);
  app.use("/api/klise", kliseRoutes);
  app.use("/api/narudzbe", narudzbeRoutes);
  app.use("/api/teren", terenRoutes);
  app.use("/api/artikli", artikliRoutes);
  app.use("/api/proizvodi", proizvodiRoutes);
  app.use("/api/partneri", partneriRoutes);
  app.use("/api/trade-orders", tradeOrdersRoutes);
  app.use("/api/gradovi", gradoviRoutes);
  app.use("/api/radnici", radniciRoutes);
  app.use("/api/nivelacije", nivelacijeRoutes);
  app.use("/api/racuni", racuniRoutes);
  app.use("/api/mjesecni-prihodi", citajGodinu, mjesecniPrihodiRoutes);
  app.use("/api/pregledi-razni", citajGodinu, preglediRazniRoutes);
  app.use("/api/izvodi", izvodiRoutes);
  app.use("/api/banke", bankeRoutes);
  app.use("/api/blagajna", blagajnaRoutes);
  app.use("/api/kartice", karticeRoutes);
  app.use("/api/kalkulacije", kalkulacijeRoutes);
  app.use("/api/trgovacke-knjige", citajGodinu, trgovackeKnjigeRoutes);
  app.use("/api/backup", backupRoutes);
  app.use("/api/poslovanje", poslovanjeRoutes);
  app.use("/api/radni-nalog", radniNalogRoutes);
  app.use("/api/ios", iosRoutes);
  app.use("/api/troskovi", troskoviRoutes);
  app.use("/api/ruc", rucRoutes);
  app.use("/api/magacini", magaciniRoutes);

  // Serviranje frontenda u produkciji
  if (env.NODE_ENV === "production") {
    const distPath = path.join(__dirname, "../dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  return app;
};
