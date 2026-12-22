// End to end against the fake site: scheduler, adapters, matcher, dedup and alert records.
import { WatchSpec } from "@ta/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { istDate } from "../src/core/dates.js";
import { venuePageUrl } from "../src/core/links.js";
import { createPageLoader } from "../src/pages.js";
import { createNotify } from "../src/worker/notify.js";
import { createProcessor } from "../src/worker/process.js";
import { createScheduler } from "../src/worker/scheduler.js";
import { emptyDb } from "./db.js";
import { startFakeSite } from "./fake-bms.js";
import { type FixtureShow, theatrePage } from "./fixtures.js";
import { config, db } from "./helpers.js";

let site: Awaited<ReturnType<typeof startFakeSite>>;
beforeAll(async () => {
  site = await startFakeSite();
});
beforeEach(async () => {
  await emptyDb(db);
  site.pages.clear();
});
afterAll(async () => {
  site.close();
  await db.$disconnect();
});

const today = istDate();
const later = istDate(new Date(Date.now() + 3 * 86_400_000));
const pathFor = (date: string) =>
  new URL(venuePageUrl("http://x", { city: "hyderabad", slug: "s", code: "SMPL", date })).pathname;

const movies = (shows: FixtureShow[]) => [
  { title: "Sample Movie", eventCode: "ET1", language: "English", format: "IMAX", shows },
];
/** `later` is closed: the site answers its address with today's page. */
const closed = () => {
  const html = theatrePage({
    date: today,
    dates: { [today]: true, [later]: false },
    movies: movies([{ time: "10:00" }]),
  });
  site.pages.set(pathFor(later), html);
};
const open = (shows: FixtureShow[]) =>
  site.pages.set(
    pathFor(later),
    theatrePage({ date: later, dates: { [today]: true, [later]: true }, movies: movies(shows) }),
  );

async function setup(extra: object = {}) {
  const user = await db.user.create({ data: { email: "a@example.com", passwordHash: "x" } });
  const spec = WatchSpec.parse({
    name: "Sample night",
    theatres: [{ code: "SMPL", name: "S", slug: "s" }],
    dates: [later],
    options: [{ formats: ["imax"] }],
    interval: 60,
    ...extra,
  });
  const watch = await db.watch.create({ data: { userId: user.id, name: spec.name, spec } });
  const delivered: string[] = [];
  const deliver = async (a: { title: string }) => void delivered.push(a.title);
  let clock = Date.now();
  const scheduler = createScheduler({
    db,
    pages: createPageLoader({ ...config, FETCH_MODE: "fetch" }),
    notify: createNotify(db, deliver),
    onPage: createProcessor(db, deliver),
    base: site.url,
    failAlertAfter: 5,
    now: () => clock,
    random: () => 0.5,
  });
  const check = async () => {
    scheduler.checkNow(watch.id);
    clock += 1000;
    await scheduler.tick();
    return delivered.splice(0);
  };
  return { watch, check };
}

describe("alerts", () => {
  it("waits, announces the opening once, then only real changes", async () => {
    closed();
    const { watch, check } = await setup();
    expect(await check()).toEqual([]);
    expect(await check()).toEqual([]);

    open([{ time: "19:00" }, { time: "22:00", avail: 0 }]);
    expect(await check()).toEqual(["Bookings opened: Sample night", "1 show: Sample night"]);
    expect(await check()).toEqual([]);

    // The sold-out show frees up, and it was never alerted.
    open([{ time: "19:00" }, { time: "22:00" }]);
    expect(await check()).toEqual(["1 show: Sample night"]);

    // An alerted show sells out and frees up again.
    open([{ time: "19:00", avail: 0 }, { time: "22:00" }]);
    expect(await check()).toEqual([]);
    open([{ time: "19:00", avail: 2 }, { time: "22:00" }]);
    expect(await check()).toEqual(["1 show: Sample night"]);

    const stored = await db.alert.findMany({ orderBy: { createdAt: "asc" } });
    expect(stored).toHaveLength(4);
    expect(stored[1]?.body).toContain("Sample Movie");
    expect(stored[1]?.url).toContain(later.replaceAll("-", ""));
    expect((await db.watch.findUnique({ where: { id: watch.id } }))?.lastMatchAt).not.toBeNull();
  });

  it("stays quiet about reopened shows and dates when switched off", async () => {
    closed();
    const { check } = await setup({ alertReopen: false, alertDateOpen: false });
    await check();
    open([{ time: "19:00" }]);
    expect(await check()).toEqual(["1 show: Sample night"]);
    open([{ time: "19:00", avail: 0 }]);
    await check();
    open([{ time: "19:00" }]);
    expect(await check()).toEqual([]);
  });

  it("is not fooled by a sold-out screen at the same time", async () => {
    open([{ time: "19:00" }, { time: "19:00", avail: 0 }]);
    const { check } = await setup();
    expect(await check()).toEqual(["1 show: Sample night"]);
  });

  it("does not call a second theatre's first sighting an opening", async () => {
    closed();
    const theatres = [
      { code: "SMPL", name: "S", slug: "s" },
      { code: "OTHR", name: "O", slug: "o" },
    ];
    const other = venuePageUrl("http://x", {
      city: "hyderabad",
      slug: "o",
      code: "OTHR",
      date: later,
    });
    // Only the first theatre's page exists on the first check.
    const { check } = await setup({ theatres });
    await check();

    site.pages.set(new URL(other).pathname, theatrePage({ date: later, movies: movies([]) }));
    expect(await check()).toEqual([]);
  });

  it("does not call an already open date news on first sight", async () => {
    open([{ time: "19:00" }]);
    const { check } = await setup();
    expect(await check()).toEqual(["1 show: Sample night"]);
  });
});
