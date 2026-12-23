// Decides when each page is loaded. Pages are recomputed from the active watches on every tick,
// so creating, editing or pausing a watch needs no extra bookkeeping.

import type { PrismaClient, Watch } from "@prisma/client";
import type { MovieFormat, WatchSpec } from "@ta/shared";
import { istDate } from "../core/dates.js";
import { planTargets, type Target } from "../core/planner.js";
import type { Loaded, PageLoader } from "../pages.js";
import type { Notify } from "./notify.js";

export type SchedulerOptions = {
  db: PrismaClient;
  pages: PageLoader;
  notify: Notify;
  base: string;
  failAlertAfter: number;
  /** Called for every successful load with the watches that need the page. */
  onPage?: (target: Target, loaded: Loaded, watches: Watch[]) => Promise<void>;
  now?: () => number;
  random?: () => number;
};

const TICK_MS = 2000;
const PARALLEL = 2;

export function createScheduler(options: SchedulerOptions) {
  const { db, pages, notify, base, failAlertAfter } = options;
  const { onPage = async () => {}, now = Date.now, random = Math.random } = options;

  const nextDue = new Map<string, number>();
  const running = new Set<string>();
  const urgent = new Set<string>();
  const discovered = new Map<string, MovieFormat[]>();
  let ticking = false;
  let timer: NodeJS.Timeout | undefined;

  async function warn(target: Target, watches: Watch[], error: string) {
    // One warning per person, however many of their watches share the page.
    const owners = new Map(watches.map((w) => [w.userId, w]));
    for (const [userId, watch] of owners) {
      await notify({
        userId,
        watchId: watch.id,
        kind: "health",
        title: `Can't check "${watch.name}"`,
        body: `A page has failed ${failAlertAfter} times in a row: ${error}`,
        url: target.url,
      });
    }
  }

  async function run(target: Target, watches: Watch[]) {
    const { key } = target;
    const checked = new Date(now());
    try {
      const loaded = await pages.load(target);
      const shows = loaded.kind === "generic" ? 0 : loaded.result.shows.length;
      const health = { lastCheck: checked, lastOk: checked, fails: 0, lastError: null, shows };
      await db.pageTarget.upsert({
        where: { key },
        create: { key, ...health },
        update: { ...health, warned: false },
      });
      if (loaded.kind === "movie") {
        // The scope is "movie:<city>:<eventCode>".
        discovered.set(target.scope.split(":")[2] as string, loaded.result.formats);
      }
      // A problem in our own processing is not the page's fault, so it does not count against it.
      await onPage(target, loaded, watches).catch((error) =>
        console.error(`Could not process ${key}:`, error),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Check failed for ${key}: ${message}`);
      const health = { lastCheck: checked, lastError: message };
      const page = await db.pageTarget.upsert({
        where: { key },
        create: { key, ...health, fails: 1 },
        update: { ...health, fails: { increment: 1 } },
      });
      if (page.fails >= failAlertAfter && !page.warned) {
        await db.pageTarget.update({ where: { key }, data: { warned: true } });
        await warn(target, watches, message);
      }
    }
  }

  /** Starts the pages that are due. Resolves when the loads it started have finished. */
  async function tick(): Promise<void> {
    if (ticking) return;
    ticking = true;
    const started: Promise<void>[] = [];
    try {
      const watches = await db.watch.findMany({ where: { enabled: true } });
      const byId = new Map(watches.map((w) => [w.id, w]));
      const targets = planTargets(
        watches.map((w) => ({ id: w.id, spec: w.spec as WatchSpec })),
        { base, today: istDate(new Date(now())), discovered },
      );

      const live = new Set(targets.map((t) => t.key));
      for (const key of nextDue.keys()) if (!live.has(key)) nextDue.delete(key);
      for (const target of targets) {
        const forced = target.watchIds.some((id) => urgent.has(id));
        // A new page waits a random 1-30 s, so a restart does not load everything at once.
        if (forced) nextDue.set(target.key, now());
        else if (!nextDue.has(target.key))
          nextDue.set(target.key, now() + 1000 + random() * 29_000);
      }
      urgent.clear();

      const due = targets
        .filter((t) => !running.has(t.key) && (nextDue.get(t.key) as number) <= now())
        .sort((a, b) => (nextDue.get(a.key) as number) - (nextDue.get(b.key) as number))
        .slice(0, PARALLEL - running.size);

      for (const target of due) {
        running.add(target.key);
        // +-15% so loads do not fall into a regular pattern.
        nextDue.set(target.key, now() + target.interval * 1000 * (0.85 + random() * 0.3));
        const owners = target.watchIds.flatMap((id) => byId.get(id) ?? []);
        started.push(
          run(target, owners)
            .catch((error) => console.error("Could not record a check:", error))
            .finally(() => running.delete(target.key)),
        );
      }
    } finally {
      ticking = false;
    }
    await Promise.all(started);
  }

  return {
    tick,
    checkNow(watchId: string) {
      urgent.add(watchId);
    },
    nextDueAt: (key: string) => nextDue.get(key) ?? null,
    start() {
      timer = setInterval(
        () => void tick().catch((e) => console.error("Tick failed:", e)),
        TICK_MS,
      );
    },
    stop() {
      clearInterval(timer);
    },
  };
}
