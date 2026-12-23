// Serves the static web export. Next writes both `login.html` and a `login/` folder, so a clean
// address has to be mapped to its .html file before the static handler sees the folder.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import express, { Router } from "express";

export function serveWeb(directory: string) {
  const root = resolve(directory);
  const router = Router();
  router.get(/^(\/[a-z-]+)+\/?$/, (req, res, next) => {
    const file = `${req.path.replace(/^\/|\/$/g, "")}.html`;
    if (!existsSync(join(root, file))) return next();
    res.sendFile(file, { root });
  });
  router.use(express.static(root));
  router.get(/.*/, (_req, res, next) => {
    if (!existsSync(join(root, "404.html"))) return next();
    res.status(404).sendFile("404.html", { root });
  });
  return router;
}
