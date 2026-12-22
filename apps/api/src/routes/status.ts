// What a watch is doing right now, worked out from its pages, open dates and alerted shows.

import type { PrismaClient, Watch } from "@prisma/client";
import type { WatchSpec, WatchStatus } from "@ta/shared";
import { istDate } from "../core/dates.js";
import { planTargets } from "../core/planner.js";

/** A page that failed this many times in a row shows as an error. */
const ERROR_AFTER = 3;

export async function watchStatus(
  db: PrismaClient,
  watch: Watch,
  base: string,
): Promise<WatchStatus> {
  const spec = watch.spec as WatchSpec;
  const today = istDate();
  const targets = planTargets([{ id: watch.id, spec }], { base, today });
  const [pages, open, alertedShows] = await Promise.all([
    db.pageTarget.findMany({ where: { key: { in: targets.map((t) => t.key) } } }),
    db.dateState.findMany({ where: { watchId: watch.id, open: true, day: { gte: today } } }),
    db.seenShow.count({ where: { watchId: watch.id, notified: true } }),
  ]);
  const openDays = [...new Set(open.map((d) => d.day))].sort();
  const checks = pages.flatMap((p) => (p.lastCheck ? [p.lastCheck.getTime()] : []));
  const errors = [
    ...new Set(pages.filter((p) => p.fails >= ERROR_AFTER).map((p) => p.lastError ?? "")),
  ];
  const finished = spec.site === "bookmyshow" && spec.dates.every((d) => d < today);

  const state = !watch.enabled
    ? "paused"
    : finished
      ? "finished"
      : errors.length > 0
        ? "error"
        : watch.lastMatchAt
          ? "matched"
          : spec.site === "bookmyshow" && checks.length > 0 && openDays.length === 0
            ? "waiting"
            : "checking";

  return {
    state,
    lastCheck: checks.length ? new Date(Math.max(...checks)).toISOString() : null,
    openDays,
    pages: targets.length,
    alertedShows,
    errors,
  };
}
