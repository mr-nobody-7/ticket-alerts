// Turns one loaded page into alerts for each watch that needs it, exactly once each.

import type { Alert, Prisma, PrismaClient, Watch } from "@prisma/client";
import type { Show, WatchSpec } from "@ta/shared";
import { matchGenericPage } from "../core/adapters/generic.js";
import { dateOpenAlert, showsAlert } from "../core/alert-text.js";
import { istDate } from "../core/dates.js";
import { hasSeats, matchShow } from "../core/matcher.js";
import type { Target } from "../core/planner.js";
import { showKey } from "../core/show-key.js";
import type { Loaded } from "../pages.js";
import type { Deliver } from "./notify.js";

type Tx = Prisma.TransactionClient;
type Found = {
  key: string;
  avail: number;
  qualifies: boolean;
  data: Prisma.InputJsonValue;
  show?: Show;
};

/** Records what was seen and returns the items that have not been alerted yet. */
async function remember(tx: Tx, watch: Watch, spec: WatchSpec, found: Found[]) {
  const rows = await tx.seenShow.findMany({
    where: { watchId: watch.id, showKey: { in: found.map((f) => f.key) } },
  });
  const seen = new Map(rows.map((r) => [r.showKey, r]));
  const fresh: Found[] = [];

  for (const item of found) {
    const row = seen.get(item.key);
    const freedUp = row && spec.alertReopen && row.avail < spec.minAvailability;
    const alert = item.qualifies && (!row?.notified || freedUp);
    if (alert) fresh.push(item);
    const state = { avail: item.avail, notified: Boolean(row?.notified || alert), data: item.data };
    await tx.seenShow.upsert({
      where: { watchId_showKey: { watchId: watch.id, showKey: item.key } },
      create: { watchId: watch.id, showKey: item.key, ...state },
      update: { ...state, lastSeen: new Date() },
    });
  }
  return fresh;
}

/** Stores whether each watched date is open and returns those that just changed to open. */
async function trackDates(tx: Tx, watch: Watch, spec: WatchSpec, target: Target, loaded: Loaded) {
  if (loaded.kind === "generic") return [];
  const { dates, servedDate } = loaded.result;
  const opened: string[] = [];
  for (const day of spec.dates.filter((d) => d >= istDate())) {
    // A date the page does not list at all is not open yet.
    const open = dates[day] ?? servedDate === day;
    const before = await tx.dateState.findMany({ where: { watchId: watch.id, day } });
    // The first sighting is recorded silently: only closed -> open is news.
    // This page must itself have been seen closed; another theatre's history says nothing about it.
    const sawClosed = before.some((s) => s.scope === target.scope);
    if (open && sawClosed && !before.some((s) => s.open)) opened.push(day);
    await tx.dateState.upsert({
      where: { watchId_scope_day: { watchId: watch.id, scope: target.scope, day } },
      create: { watchId: watch.id, scope: target.scope, day, open },
      update: { open },
    });
  }
  return opened;
}

async function handle(tx: Tx, watch: Watch, target: Target, loaded: Loaded) {
  const spec = watch.spec as WatchSpec;
  const alerts: Alert[] = [];
  const add = async (
    kind: "shows" | "date",
    text: { title: string; body: string; url: string | null },
  ) =>
    alerts.push(
      await tx.alert.create({ data: { userId: watch.userId, watchId: watch.id, kind, ...text } }),
    );

  const opened = await trackDates(tx, watch, spec, target, loaded);
  if (opened.length > 0 && spec.alertDateOpen) {
    const url = target.url.replace(/\d{8}$/, (opened[0] as string).replaceAll("-", ""));
    await add("date", { ...dateOpenAlert(watch.name, opened), url });
  }

  const found = new Map<string, Found>();
  if (loaded.kind === "generic") {
    if (!spec.generic) return alerts;
    const result = matchGenericPage(loaded.html, spec.generic);
    const avail = result.matched ? 3 : 0;
    found.set("page", { key: "page", avail, qualifies: result.matched, data: result });
  } else {
    for (const show of loaded.result.shows) {
      if (!matchShow(show, spec).matched) continue;
      const key = showKey(show);
      // Two screens can share a time; keep the one with the most seats.
      if ((found.get(key)?.avail ?? -1) >= show.avail) continue;
      found.set(key, { key, avail: show.avail, qualifies: hasSeats(show, spec), data: show, show });
    }
  }

  const fresh = await remember(tx, watch, spec, [...found.values()]);
  if (fresh.length === 0) return alerts;
  const shows = fresh.flatMap((f) => f.show ?? []);
  await add(
    "shows",
    loaded.kind === "generic"
      ? {
          title: `Page changed: ${watch.name}`,
          body: matchGenericPage(loaded.html, spec.generic as NonNullable<WatchSpec["generic"]>)
            .excerpt,
          url: target.url,
        }
      : showsAlert(watch.name, shows),
  );
  await tx.watch.update({ where: { id: watch.id }, data: { lastMatchAt: new Date() } });
  return alerts;
}

export function createProcessor(db: PrismaClient, deliver: Deliver) {
  // One page at a time: two pages of the same watch must not both announce the same date.
  let queue: Promise<unknown> = Promise.resolve();

  return async (target: Target, loaded: Loaded, watches: Watch[]) => {
    const work = queue.then(async () => {
      const alerts: Alert[] = [];
      for (const watch of watches) {
        try {
          // The "already alerted" marks and the alert record are saved together or not at all.
          alerts.push(...(await db.$transaction((tx) => handle(tx, watch, target, loaded))));
        } catch (error) {
          console.error(`Could not process watch ${watch.id}:`, error);
        }
      }
      return alerts;
    });
    queue = work;
    for (const alert of await work)
      await deliver(alert).catch((error) => console.error("Delivery failed:", error));
  };
}
