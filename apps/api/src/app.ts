// Builds the Express app from its dependencies, so tests can run it without opening a port.
import type { PrismaClient } from "@prisma/client";
import cookieParser from "cookie-parser";
import express from "express";
import type { SendResetMail } from "./auth/mail.js";
import { authRoutes } from "./auth/routes.js";
import type { Config } from "./config.js";
import { errorHandler } from "./errors.js";
import { createPageLoader, type PageLoader } from "./pages.js";
import { accountRoutes } from "./routes/account.js";
import { editorRoutes } from "./routes/editor.js";
import { watchRoutes } from "./routes/watches.js";
import { sameOriginOnly, securityHeaders } from "./security.js";
import { serveWeb } from "./web.js";
import type { SendPush } from "./worker/deliver.js";

export type Deps = {
  config: Config;
  db: PrismaClient;
  /** Replaced in tests; the real one is built from config. */
  sendResetMail?: SendResetMail;
  /** Shared with the worker, so both stay inside one load budget. */
  pages?: PageLoader;
  /** Makes a watch's pages due now. Provided by the worker. */
  checkNow?: (watchId: string) => void;
  /** When the worker will next load a page. */
  nextDueAt?: (key: string) => number | null;
  /** Replaced in tests; null switches browser alerts off. */
  sendPush?: SendPush | null;
};

export function createApp(deps: Deps) {
  const { db } = deps;
  const app = express();
  app.disable("x-powered-by");
  // One proxy (Caddy) sits in front, so the client address comes from its header.
  app.set("trust proxy", 1);
  app.use(securityHeaders(deps.config.NODE_ENV === "production"));
  app.use("/api", sameOriginOnly);
  app.use(express.json({ limit: "200kb" }));
  app.use(cookieParser());

  app.get("/api/health", async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  });

  app.use("/api/auth", authRoutes(deps));
  app.use("/api/watches", watchRoutes(deps));
  app.use("/api/me", accountRoutes(deps));
  app.use("/api", editorRoutes({ ...deps, pages: deps.pages ?? createPageLoader(deps.config) }));

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  if (deps.config.WEB_DIR) app.use(serveWeb(deps.config.WEB_DIR));
  app.use(errorHandler);
  return app;
}
