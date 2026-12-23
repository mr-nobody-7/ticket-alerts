// Runs the whole app against an invented booking site and an invented phone-push server, so it can
// be tried, and worked on, without sending BookMyShow or ntfy a single request.
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { istDate } from "../src/core/dates.js";
import { moviePage, theatrePage } from "../test/fixtures.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const OPENS_AFTER_MS = 90_000;
const started = Date.now();
const day = (offset: number) => istDate(new Date(started + offset * DAY_MS));

const movie = { title: "Starfall", eventCode: "ET90000001", language: "English", format: "2D" };
const theatres = [
  { code: "AAAA", name: "Alpha Cinemas", slug: "alpha-cinemas" },
  { code: "BBBB", name: "Beta Screens", slug: "beta-screens" },
];
const shows = [
  { time: "11:00", avail: 3 },
  { time: "18:30", avail: 2, screen: "DOLBY CINEMA" },
  { time: "22:15", avail: 0 },
];

/** Today and tomorrow are open; the day after opens a little after the demo starts. */
const openDates = () => ({
  [day(0)]: true,
  [day(1)]: true,
  [day(2)]: Date.now() - started > OPENS_AFTER_MS,
});

function sitePage(path: string): string | null {
  const [, kind, , , , code = "", date = ""] = path.split("/");
  if (kind !== "movies" && kind !== "cinemas") return null;
  const dates = openDates();
  const asked = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`;
  // Like the real site, a date that is not open answers with another date's shows.
  const served = dates[asked] ? asked : day(1);
  if (kind === "movies") {
    const venues = theatres.map((t) => ({ ...t, shows }));
    return moviePage({ ...movie, date: served, dates, formats: [movie], venues });
  }
  const theatre = theatres.find((t) => t.code === code) ?? theatres[0];
  return theatrePage({
    venueCode: theatre?.code,
    venueName: theatre?.name,
    date: served,
    dates,
    movies: [{ ...movie, shows }],
  });
}

async function listen(server: ReturnType<typeof createServer>) {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const site = await listen(
  createServer((req, res) => {
    const body = sitePage(req.url ?? "");
    res.statusCode = body === null ? 404 : 200;
    res.end(body ?? "not found");
  }),
);
const phone = await listen(
  createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const alert = JSON.parse(body || "{}");
    console.log(`\n--- Phone alert: ${alert.title} ---\n${alert.message}\n`);
    res.end("ok");
  }),
);

const database = process.env.DEMO_DATABASE_URL || "postgresql://ta:ta@localhost:5432/ta_demo";
execSync("prisma migrate deploy", {
  stdio: "pipe",
  env: { ...process.env, DATABASE_URL: database },
});

const port = process.env.PORT || "3100";
// Set before the app starts, and these win over a developer's .env, so the demo can never send
// real email, push or ntfy messages.
Object.assign(process.env, {
  DATABASE_URL: database,
  JWT_SECRET: "demo-only-secret-demo-only-secret-demo",
  NODE_ENV: "development",
  PORT: port,
  HOST: "127.0.0.1",
  APP_URL: `http://localhost:${port}`,
  WEB_DIR: fileURLToPath(new URL("../../web/out", import.meta.url)),
  ALLOW_SIGNUP: "true",
  RUN_WORKER: "true",
  BMS_BASE: site,
  FETCH_MODE: "fetch",
  NTFY_SERVER: phone,
  BREVO_API_KEY: "",
  VAPID_PUBLIC_KEY: "",
  VAPID_PRIVATE_KEY: "",
});

await import("../src/index.js");

console.log(`
Demo ready: open http://localhost:${port} and create any account.
Paste one of these links into a new watch:
  https://in.bookmyshow.com/cinemas/hyderabad/alpha-cinemas/buytickets/AAAA
  https://in.bookmyshow.com/movies/hyderabad/starfall/ET90000001
Pick ${day(2)} to see "Bookings opened" about 90 seconds after starting.
Save any ntfy topic in Settings; alerts are printed here instead of going to a phone.
`);
