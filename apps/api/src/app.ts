// Builds the Express app from its dependencies, so tests can run it without opening a port.
import type { PrismaClient } from "@prisma/client";
import express from "express";
import type { Config } from "./config.js";
import { errorHandler } from "./errors.js";

export type Deps = { config: Config; db: PrismaClient };

export function createApp({ db }: Deps) {
  const app = express();
  app.disable("x-powered-by");
  // One proxy (Caddy) sits in front, so the client address comes from its header.
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "200kb" }));

  app.get("/api/health", async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);
  return app;
}
