import { istDate, WatchSpec } from "@ta/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { venuePageUrl } from "../src/core/links.js";
import { createPageLoader } from "../src/pages.js";
import { createNotify } from "../src/worker/notify.js";
import { createScheduler } from "../src/worker/scheduler.js";
import { emptyDb } from "./db.js";
import { startFakeSite } from "./fake-bms.js";
import { theatrePage } from "./fixtures.js";
import { config, db } from "./helpers.js";

let site: Awaited<ReturnType<typeof startFakeSite>>;
beforeAll(async () => {
  site = await startFakeSite();
});
beforeEach(async () => {
  await emptyDb(db);
  site.pages.clear();
  site.hits.length = 0;
});
afterAll(async () => {
  site.close();
  await db.$disconnect();
});

const today = istDate();
const path = new URL(
  venuePageUrl("http://x", { city: "hyderabad", slug: "s", code: "SMPL", date: today }),
).pathname;

async function setup() {
  const user = await db.user.create({ data: { email: "a@example.com", passwordHash: "x" } });
  const spec = WatchSpec.parse({
    name: "w",
    theatres: [{ code: "SMPL", name: "S", slug: "s" }],
    dates: [today],
    options: [{}],
    interval: 100,
  });
  const watches = await Promise.all(
    ["one", "two"].map((name) => db.watch.create({ data: { userId: user.id, name, spec } })),
  );
  // Noon in India, so moving the clock forward never reaches the next day.
  let clock = Date.parse(`${today}T12:00:00+05:30`);
  const scheduler = createScheduler({
    db,
    pages: createPageLoader({ ...config, FETCH_MODE: "fetch" }),
    notify: createNotify(db, async () => {}),
    base: site.url,
    failAlertAfter: 3,
    now: () => clock,
    random: () => 0.5,
  });
  const run = async (seconds: number) => {
    clock += seconds * 1000;
    await scheduler.tick();
  };
  const key = `bms|venue|SMPL|${today}`;
  const page = () => db.pageTarget.findUnique({ where: { key } });
  return { scheduler, run, page, watches, key, clock: () => clock };
}

const ok = () => theatrePage({ date: today, movies: [] });

describe("scheduler", () => {
  it("staggers the first load, then repeats on the interval, sharing the page", async () => {
    site.pages.set(path, ok());
    const { run, page } = await setup();
    await run(0);
    await run(10);
    expect(site.hits).toHaveLength(0);
    await run(10);
    expect(site.hits).toHaveLength(1);
    await run(50);
    expect(site.hits).toHaveLength(1);
    await run(50);
    expect(site.hits).toHaveLength(2);
    expect(await page()).toMatchObject({ fails: 0, lastError: null });
  });

  it("loads at once on request, and not at all when paused", async () => {
    site.pages.set(path, ok());
    const { scheduler, run, watches } = await setup();
    scheduler.checkNow(watches[0]?.id as string);
    await run(0);
    expect(site.hits).toHaveLength(1);

    await db.watch.updateMany({ data: { enabled: false } });
    await run(500);
    expect(site.hits).toHaveLength(1);
  });

  it("warns once at the threshold and starts over after a recovery", async () => {
    const { run, page } = await setup();
    const fail = async (times: number) => {
      for (let i = 0; i < times; i++) await run(200);
    };
    await run(0);
    await fail(2);
    expect(await db.alert.count()).toBe(0);
    await fail(3);
    expect(await page()).toMatchObject({ fails: 5, warned: true });
    expect(await db.alert.findMany()).toMatchObject([{ kind: "health" }]);

    site.pages.set(path, ok());
    await run(200);
    expect(await page()).toMatchObject({ fails: 0, warned: false });
    site.pages.clear();
    await fail(3);
    expect(await db.alert.count()).toBe(2);
  });
});
