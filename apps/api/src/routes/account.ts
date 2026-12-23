// /api/me: notification settings, alert history and the health of this user's pages.
import {
  type AlertItem,
  type PageHealth,
  PushSubscriptionBody,
  type Settings,
  SettingsBody,
  UnsubscribeBody,
  type WatchSpec,
} from "@ta/shared";
import { Router } from "express";
import type { Deps } from "../app.js";
import { requireUser } from "../auth/session.js";
import { istDate } from "../core/dates.js";
import { planTargets } from "../core/planner.js";
import { HttpError } from "../errors.js";
import { isPrivateHost } from "../public-url.js";
import { perUser } from "../security.js";
import { createDeliver, createPushSender } from "../worker/deliver.js";

export function accountRoutes(deps: Deps) {
  const { db, config, nextDueAt = () => null } = deps;
  const sendPush = deps.sendPush !== undefined ? deps.sendPush : createPushSender(config);
  const deliver = createDeliver(db, config, sendPush);
  const router = Router();
  router.use(requireUser(config));

  router.get("/settings", async (_req, res) => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: res.locals.userId },
      include: { _count: { select: { pushSubscriptions: true } } },
    });
    res.json({
      email: user.email,
      name: user.name,
      ntfyTopic: user.ntfyTopic,
      push: {
        available: Boolean(sendPush),
        publicKey: config.VAPID_PUBLIC_KEY ?? null,
        devices: user._count.pushSubscriptions,
      },
    } satisfies Settings);
  });

  router.put("/settings", async (req, res) => {
    const { name, ntfyTopic } = SettingsBody.parse(req.body);
    await db.user.update({
      where: { id: res.locals.userId },
      data: {
        ...(name !== undefined && { name: name || null }),
        ...(ntfyTopic !== undefined && { ntfyTopic: ntfyTopic || null }),
      },
    });
    res.json({ ok: true });
  });

  router.post("/test-alert", perUser(5, 10), async (_req, res) => {
    const userId: string = res.locals.userId;
    const user = await db.user.findUniqueOrThrow({
      where: { id: userId },
      include: { _count: { select: { pushSubscriptions: true } } },
    });
    if (!user.ntfyTopic && !(sendPush && user._count.pushSubscriptions > 0))
      throw new HttpError(400, "Set an ntfy topic or turn on browser alerts first");
    const alert = await db.alert.create({
      data: {
        userId,
        kind: "test",
        title: "Test alert",
        body: "Alerts from Ticket Alerts will look like this.",
        url: `${config.APP_URL}/activity`,
      },
    });
    const delivered = await deliver(alert);
    if (!delivered)
      throw new HttpError(502, "Could not deliver the test alert. Check the settings.");
    res.json({ delivered });
  });

  router.post("/push/subscribe", async (req, res) => {
    const { endpoint, keys } = PushSubscriptionBody.parse(req.body);
    // The server will send requests to this address, so it must be a public one.
    if (config.NODE_ENV !== "test" && (await isPrivateHost(new URL(endpoint).hostname)))
      throw new HttpError(400, "Not a valid push address");
    const data = { userId: res.locals.userId as string, ...keys };
    await db.pushSubscription.upsert({
      where: { endpoint },
      create: { endpoint, ...data },
      update: data,
    });
    res.status(201).json({ ok: true });
  });

  router.post("/push/unsubscribe", async (req, res) => {
    const { endpoint } = UnsubscribeBody.parse(req.body);
    await db.pushSubscription.deleteMany({ where: { endpoint, userId: res.locals.userId } });
    res.json({ ok: true });
  });

  router.get("/alerts", async (_req, res) => {
    const alerts = await db.alert.findMany({
      where: { userId: res.locals.userId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { watch: { select: { name: true } } },
    });
    res.json(
      alerts.map(({ watch, userId, watchId, ...alert }) => ({
        ...alert,
        kind: alert.kind as AlertItem["kind"],
        createdAt: alert.createdAt.toISOString(),
        watchName: watch?.name ?? null,
      })) satisfies AlertItem[],
    );
  });

  router.get("/pages", async (_req, res) => {
    const watches = await db.watch.findMany({
      where: { userId: res.locals.userId, enabled: true },
    });
    const targets = planTargets(
      watches.map((w) => ({ id: w.id, spec: w.spec as WatchSpec })),
      { base: config.BMS_BASE, today: istDate() },
    );
    const rows = await db.pageTarget.findMany({
      where: { key: { in: targets.map((t) => t.key) } },
    });
    const health = new Map(rows.map((r) => [r.key, r]));
    res.json(
      targets.map(({ key, url, date }) => {
        const row = health.get(key);
        const due = nextDueAt(key);
        return {
          key,
          url,
          date,
          lastCheck: row?.lastCheck?.toISOString() ?? null,
          lastOk: row?.lastOk?.toISOString() ?? null,
          fails: row?.fails ?? 0,
          lastError: row?.lastError ?? null,
          shows: row?.shows ?? 0,
          nextIn: due === null ? null : Math.max(0, Math.round((due - Date.now()) / 1000)),
        };
      }) satisfies PageHealth[],
    );
  });

  return router;
}
