// Settings, history and page health for the logged-in user.
import { z } from "zod";

export const SettingsBody = z.object({
  name: z.string().trim().max(80, "Name is too long").optional(),
  ntfyTopic: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{0,64}$/, "A topic may only use letters, digits, - and _ (up to 64)")
    .optional(),
});

/** The shape of `PushSubscription.toJSON()` in the browser. */
export const PushSubscriptionBody = z.object({
  endpoint: z.url({ protocol: /^https$/, error: "Not a valid push address" }).max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export const UnsubscribeBody = z.object({ endpoint: z.string().min(1) });

export type Settings = {
  email: string;
  name: string | null;
  ntfyTopic: string | null;
  push: { available: boolean; publicKey: string | null; devices: number };
};

export type AlertItem = {
  id: string;
  kind: "shows" | "date" | "health" | "test";
  title: string;
  body: string;
  url: string | null;
  /** Channels that accepted it, for example "ntfy,push". Empty if none did. */
  delivered: string;
  createdAt: string;
  watchName: string | null;
};

export type PageHealth = {
  key: string;
  url: string;
  date: string;
  lastCheck: string | null;
  lastOk: string | null;
  fails: number;
  lastError: string | null;
  shows: number;
  /** Seconds until the next check, when the worker knows. */
  nextIn: number | null;
};
