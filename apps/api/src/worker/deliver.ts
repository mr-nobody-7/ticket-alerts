// Sends a stored alert to the user's phone (ntfy) and browsers (Web Push), and records which
// channels accepted it.
import { Agent } from "node:https";
import type { Alert, PrismaClient, PushSubscription } from "@prisma/client";
import webpush from "web-push";
import type { Config } from "../config.js";
import { publicLookup } from "../public-url.js";

export type SendPush = (subscription: PushSubscription, payload: string) => Promise<void>;

/** Null when no VAPID keys are configured: browser alerts are then switched off. */
export function createPushSender(config: Config): SendPush | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = config;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return null;
  const vapidDetails = {
    subject: VAPID_SUBJECT,
    publicKey: VAPID_PUBLIC_KEY,
    privateKey: VAPID_PRIVATE_KEY,
  };
  // The address comes from the browser, so it is checked again at the moment of connecting.
  const agent = new Agent({ lookup: publicLookup });
  return async ({ endpoint, p256dh, auth }, payload) => {
    await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
      vapidDetails,
      agent,
      TTL: 3600,
      urgency: "high",
      timeout: 10_000,
    });
  };
}

async function sendNtfy(server: string, topic: string, alert: Alert) {
  const res = await fetch(server, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      topic,
      title: alert.title,
      message: alert.body,
      // 5 can ring through Do Not Disturb; health warnings are quieter.
      priority: alert.kind === "health" ? 3 : 5,
      ...(alert.url && {
        click: alert.url,
        actions: [{ action: "view", label: "Book now", url: alert.url }],
      }),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`ntfy answered HTTP ${res.status}`);
}

export function createDeliver(
  db: PrismaClient,
  config: Config,
  sendPush = createPushSender(config),
) {
  return async (alert: Alert) => {
    const user = await db.user.findUnique({
      where: { id: alert.userId },
      include: { pushSubscriptions: true },
    });
    if (!user) return;
    const delivered: string[] = [];

    if (user.ntfyTopic) {
      try {
        await sendNtfy(config.NTFY_SERVER, user.ntfyTopic, alert);
        delivered.push("ntfy");
      } catch (error) {
        console.error("ntfy delivery failed:", error);
      }
    }

    if (sendPush && user.pushSubscriptions.length > 0) {
      const payload = JSON.stringify({ title: alert.title, body: alert.body, url: alert.url });
      const results = await Promise.all(
        user.pushSubscriptions.map(async (subscription) => {
          try {
            await sendPush(subscription, payload);
            return true;
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            // The browser dropped this subscription; it will never work again.
            if (status === 404 || status === 410)
              await db.pushSubscription.deleteMany({ where: { id: subscription.id } });
            else console.error("Web Push delivery failed:", error);
            return false;
          }
        }),
      );
      if (results.some(Boolean)) delivered.push("push");
    }

    const channels = delivered.join(",");
    await db.alert.update({ where: { id: alert.id }, data: { delivered: channels } });
    return channels;
  };
}

const RETRY_AFTER_MS = 2 * 60_000;
const GIVE_UP_AFTER_MS = 60 * 60_000;

/** Sends alerts nothing accepted, for example after an ntfy outage or a restart mid-send. */
export async function retryUndelivered(
  db: PrismaClient,
  deliver: (alert: Alert) => Promise<unknown>,
  now = Date.now(),
) {
  const alerts = await db.alert.findMany({
    where: {
      delivered: "",
      kind: { not: "test" },
      createdAt: { gt: new Date(now - GIVE_UP_AFTER_MS), lt: new Date(now - RETRY_AFTER_MS) },
      user: { OR: [{ ntfyTopic: { not: null } }, { pushSubscriptions: { some: {} } }] },
    },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  for (const alert of alerts)
    await deliver(alert).catch((error) => console.error("Delivery failed:", error));
}
