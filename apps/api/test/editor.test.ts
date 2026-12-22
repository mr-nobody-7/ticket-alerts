import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { istDate } from "../src/core/dates.js";
import { moviePageUrl, venuePageUrl } from "../src/core/links.js";
import { emptyDb } from "./db.js";
import { startFakeSite } from "./fake-bms.js";
import { moviePage, theatrePage } from "./fixtures.js";
import { config, db, signedIn } from "./helpers.js";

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
const later = istDate(new Date(Date.now() + 5 * 86_400_000));
const real = "https://in.bookmyshow.com";
const venue = { city: "hyderabad", slug: "sample", code: "SMPL" };
const path = (url: string) => new URL(url).pathname;

const agent = () => {
  const app = createApp({
    config: { ...config, BMS_BASE: site.url, FETCH_MODE: "fetch" },
    db,
  });
  return signedIn(app, "asha@example.com");
};

const show = { title: "Sample Movie", eventCode: "ET1", language: "English", format: "IMAX 3D" };
const venueHtml = theatrePage({
  date: today,
  dates: { [today]: true, [later]: false },
  movies: [{ ...show, shows: [{ time: "09:30" }, { time: "21:00", avail: 0 }] }],
});

describe("resolve", () => {
  it("describes a theatre link", async () => {
    site.pages.set(path(venuePageUrl(real, { ...venue, date: today })), venueHtml);
    const res = await (await agent())
      .post("/api/resolve")
      .send({ url: `${real}/cinemas/hyderabad/sample/buytickets/SMPL` })
      .expect(200);
    expect(res.body).toMatchObject({
      kind: "venue",
      theatre: { code: "SMPL", slug: "sample" },
      moviesNow: [{ title: "Sample Movie", formats: [{ eventCode: "ET1" }] }],
      dates: [
        { date: today, open: true },
        { date: later, open: false },
      ],
      suggestions: { languages: ["English"], formats: ["IMAX 3D"] },
    });
  });

  it("returns choices that can be saved as a watch", async () => {
    site.pages.set(path(venuePageUrl(real, { ...venue, date: today })), venueHtml);
    const user = await agent();
    const { body } = await user
      .post("/api/resolve")
      .send({ url: `${real}/cinemas/hyderabad/sample/buytickets/SMPL` })
      .expect(200);
    await user
      .post("/api/watches")
      .send({
        name: "w",
        city: body.city,
        theatres: [body.theatre],
        movie: body.moviesNow[0],
        dates: [later],
        options: [{}],
      })
      .expect(201);
  });

  it("describes a movie link", async () => {
    const movie = { city: "hyderabad", slug: "sample-movie", eventCode: "ET1", date: today };
    site.pages.set(
      path(moviePageUrl(real, movie)),
      moviePage({
        title: "Sample Movie",
        date: today,
        eventCode: "ET1",
        formats: [{ eventCode: "ET1", language: "English", format: "2D" }],
        venues: [{ code: "SMPL", name: "Sample Cinemas", shows: [{ time: "10:00" }] }],
      }),
    );
    const res = await (await agent())
      .post("/api/resolve")
      .send({ url: `${real}/movies/hyderabad/sample-movie/ET1` })
      .expect(200);
    expect(res.body).toMatchObject({
      kind: "movie",
      movie: { title: "Sample Movie", eventCode: "ET1", slug: "sample-movie" },
      theatres: [{ code: "SMPL", name: "Sample Cinemas" }],
    });
  });

  it("treats other sites as generic and rejects junk", async () => {
    const user = await agent();
    const res = await user.post("/api/resolve").send({ url: "https://example.com/x" }).expect(200);
    expect(res.body).toEqual({ kind: "generic", url: "https://example.com/x" });
    await user.post("/api/resolve").send({ url: "nonsense" }).expect(400);
    await user
      .post("/api/resolve")
      .send({ url: `${real}/explore` })
      .expect(400);
    await user
      .post("/api/resolve")
      .send({ url: `${real}/cinemas/hyderabad/x/buytickets/NONE` })
      .expect(502);
  });
});

describe("preview", () => {
  const spec = {
    name: "p",
    theatres: [{ code: venue.code, name: "Sample", slug: venue.slug }],
    dates: [today, later],
    options: [{ formats: ["imax"] }],
  };

  it("marks matches, gives reasons, reports closed dates and reuses the cache", async () => {
    site.pages.set(path(venuePageUrl(real, { ...venue, date: today })), venueHtml);
    // A closed date serves the nearest open one.
    site.pages.set(path(venuePageUrl(real, { ...venue, date: later })), venueHtml);
    const user = await agent();
    const res = await user.post("/api/preview").send(spec).expect(200);
    expect(res.body.pages.map((p: { state: string }) => p.state)).toEqual(["open", "not open"]);
    expect(res.body.matched).toBe(1);
    expect(res.body.shows).toMatchObject([
      { time: "09:30", matched: true, reason: "" },
      { time: "21:00", matched: false, reason: "Not enough seats left" },
    ]);

    await user.post("/api/preview").send(spec).expect(200);
    expect(site.hits).toHaveLength(2);
  });

  it("shows the open screen when a sold-out one shares its time", async () => {
    const movies = [{ ...show, shows: [{ time: "09:30" }, { time: "09:30", avail: 0 }] }];
    site.pages.set(
      path(venuePageUrl(real, { ...venue, date: today })),
      theatrePage({ date: today, movies }),
    );
    const res = await (await agent()).post("/api/preview").send({ ...spec, dates: [today] });
    expect(res.body.shows).toMatchObject([{ time: "09:30", matched: true }]);
  });

  it("reports a page that cannot be read", async () => {
    const res = await (await agent()).post("/api/preview").send(spec).expect(200);
    expect(res.body.pages[0]).toMatchObject({
      state: "error",
      error: "The page answered HTTP 404",
    });
  });
});
