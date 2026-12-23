// /api/watches. Every query includes the user id from the token, so one user can never reach
// another's watch: it looks like it does not exist.

import type { PrismaClient, Watch } from "@prisma/client";
import { WatchSpec } from "@ta/shared";
import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../app.js";
import { requireUser } from "../auth/session.js";
import { istDate } from "../core/dates.js";
import { planTargets } from "../core/planner.js";
import { HttpError } from "../errors.js";
import { perUser } from "../security.js";
import { watchStatus } from "./status.js";

// Enough for a household; stops one account from taking the whole load budget.
export const MAX_WATCHES = 30;

const EnabledBody = z.object({ enabled: z.boolean() });

/**
 * Drops state about pages or words the watch no longer has. Otherwise an old theatre's open date
 * would hide the new one's opening, and a changed word watch would never alert again.
 */
function forgetStale(db: PrismaClient, watchId: string, before: WatchSpec, after: WatchSpec) {
  const source = (s: WatchSpec) =>
    JSON.stringify([s.city, s.movie?.eventCode, s.theatres.map((t) => t.code).sort()]);
  const stale = [];
  if (source(before) !== source(after)) {
    const pages = planTargets([{ id: watchId, spec: after }], { base: "", today: istDate() });
    const scope = { notIn: pages.map((p) => p.scope) };
    stale.push(db.dateState.deleteMany({ where: { watchId, scope } }));
  }
  if (JSON.stringify(before.generic) !== JSON.stringify(after.generic))
    stale.push(db.seenShow.deleteMany({ where: { watchId, showKey: "page" } }));
  return stale;
}

export function watchRoutes({ db, config, checkNow = () => {} }: Deps) {
  const router = Router();
  router.use(requireUser(config));

  const present = async (watch: Watch) => ({
    id: watch.id,
    name: watch.name,
    enabled: watch.enabled,
    spec: watch.spec,
    lastMatchAt: watch.lastMatchAt,
    status: await watchStatus(db, watch, config.BMS_BASE),
  });

  const own = async (id: string, userId: string) => {
    const watch = await db.watch.findFirst({ where: { id, userId } });
    if (!watch) throw new HttpError(404, "Watch not found");
    return watch;
  };

  router.get("/", async (_req, res) => {
    const watches = await db.watch.findMany({
      where: { userId: res.locals.userId },
      orderBy: { createdAt: "desc" },
    });
    res.json(await Promise.all(watches.map(present)));
  });

  router.post("/", async (req, res) => {
    const spec = WatchSpec.parse(req.body);
    const count = await db.watch.count({ where: { userId: res.locals.userId } });
    if (count >= MAX_WATCHES)
      throw new HttpError(400, `You can keep up to ${MAX_WATCHES} watches. Delete one first.`);
    const watch = await db.watch.create({
      data: { userId: res.locals.userId, name: spec.name, spec },
    });
    checkNow(watch.id);
    res.status(201).json(await present(watch));
  });

  router.get("/:id", async (req, res) => {
    res.json(await present(await own(req.params.id, res.locals.userId)));
  });

  router.put("/:id", async (req, res) => {
    const spec = WatchSpec.parse(req.body);
    const before = await own(req.params.id, res.locals.userId);
    const { id } = before;
    const [watch] = await db.$transaction([
      db.watch.update({ where: { id }, data: { name: spec.name, spec } }),
      ...forgetStale(db, id, before.spec as WatchSpec, spec),
    ]);
    checkNow(id);
    res.json(await present(watch));
  });

  router.patch("/:id/enabled", async (req, res) => {
    const { enabled } = EnabledBody.parse(req.body);
    const { id } = await own(req.params.id, res.locals.userId);
    const watch = await db.watch.update({ where: { id }, data: { enabled } });
    if (enabled) checkNow(id);
    res.json(await present(watch));
  });

  router.post("/:id/check", perUser(20, 5), async (req, res) => {
    const { id } = await own(String(req.params.id), res.locals.userId);
    checkNow(id);
    res.json({ ok: true });
  });

  router.post("/:id/reset", async (req, res) => {
    const { id } = await own(req.params.id, res.locals.userId);
    await db.$transaction([
      db.seenShow.deleteMany({ where: { watchId: id } }),
      db.dateState.deleteMany({ where: { watchId: id } }),
      db.watch.update({ where: { id }, data: { lastMatchAt: null } }),
    ]);
    checkNow(id);
    res.json({ ok: true });
  });

  router.delete("/:id", async (req, res) => {
    const { id } = await own(req.params.id, res.locals.userId);
    await db.watch.delete({ where: { id } });
    res.status(204).end();
  });

  return router;
}
