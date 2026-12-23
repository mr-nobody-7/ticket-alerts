// Removes rows nothing will read again, so a small server's database does not grow for ever.
import type { PrismaClient } from "@prisma/client";
import { istDate } from "../core/dates.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function cleanUp(db: PrismaClient, now = new Date()) {
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS);
  await db.$transaction([
    // Used refresh tokens stay until they expire: a replayed one is how theft is noticed.
    db.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.passwordReset.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.dateState.deleteMany({ where: { day: { lt: istDate(now) } } }),
    // Far older than any date that can still be watched, so nothing is alerted twice.
    db.seenShow.deleteMany({ where: { lastSeen: { lt: daysAgo(60) } } }),
    db.pageTarget.deleteMany({ where: { lastCheck: { lt: daysAgo(30) } } }),
    db.alert.deleteMany({ where: { createdAt: { lt: daysAgo(180) } } }),
  ]);
}
