import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sha256 } from "../src/auth/session.js";
import { fetchPublicPage, publicLookup } from "../src/public-url.js";
import { MAX_WATCHES } from "../src/routes/watches.js";
import { cleanUp } from "../src/worker/cleanup.js";
import { db, newApp, signedIn } from "./helpers.js";

beforeEach(async () => {
  await db.user.deleteMany();
  await db.pageTarget.deleteMany();
});
afterAll(() => db.$disconnect());

const spec = {
  name: "Words",
  site: "generic",
  city: "hyderabad",
  movie: null,
  theatres: [],
  dates: [],
  options: [
    {
      label: "",
      theatres: [],
      movies: [],
      languages: [],
      formats: [],
      mustHave: [],
      exclude: [],
      timeFrom: null,
      timeTo: null,
    },
  ],
  minAvailability: 1,
  alertDateOpen: true,
  alertReopen: true,
  interval: 120,
  generic: { url: "https://example.com/", anyOf: ["open"], allOf: [], noneOf: [] },
};

describe("response headers", () => {
  it("locks down framing, sniffing, referrers and caching of API answers", async () => {
    const res = await request(newApp()).get("/api/auth/config").expect(200);
    expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["strict-transport-security"]).toBeUndefined();
  });

  it("asks for HTTPS only in production", async () => {
    const res = await request(newApp({ NODE_ENV: "production" })).get("/api/auth/config");
    expect(res.headers["strict-transport-security"]).toContain("max-age");
  });
});

describe("requests from other websites", () => {
  const logout = (from: string) =>
    request(newApp()).post("/api/auth/logout").set("Sec-Fetch-Site", from);

  it("cannot change anything", async () => {
    await logout("cross-site").expect(403);
    await logout("same-site").expect(403);
  });

  it("leaves this site's own requests and plain reads alone", async () => {
    await logout("same-origin").expect(200);
    await request(newApp()).get("/api/auth/config").set("Sec-Fetch-Site", "cross-site").expect(200);
  });
});

describe("a deleted account's leftover cookie", () => {
  it("is asked to log in instead of causing a server error", async () => {
    const agent = await signedIn(newApp(), "gone@example.com");
    await db.user.deleteMany();
    await agent.post("/api/watches").send(spec).expect(401);
  });
});

describe("limits", () => {
  it("caps how many watches one account keeps", async () => {
    const agent = await signedIn(newApp(), "many@example.com");
    const user = await db.user.findFirstOrThrow();
    await db.watch.createMany({
      data: Array.from({ length: MAX_WATCHES }, () => ({ userId: user.id, name: "w", spec })),
    });
    const res = await agent.post("/api/watches").send(spec).expect(400);
    expect(res.body.error).toContain("up to 30 watches");
  });

  it("limits each user's page lookups separately", async () => {
    const app = newApp();
    const first = await signedIn(app, "first@example.com");
    const second = await signedIn(app, "second@example.com");
    const look = (agent: typeof first) =>
      agent.post("/api/resolve").send({ url: "https://example.com/" });
    for (let i = 0; i < 30; i++) await look(first).expect(200);
    await look(first).expect(429);
    await look(second).expect(200);
  });
});

describe("fetching a user's page", () => {
  const server = createServer((req, res) => {
    const half = gzipSync("<p>booking open</p>").subarray(0, 12);
    if (req.url === "/stalls" || req.url === "/drops") {
      res.writeHead(200, { "content-encoding": "gzip" }).write(half);
      if (req.url === "/drops") setTimeout(() => res.destroy(), 50);
      return;
    }
    if (req.url === "/moved") return void res.writeHead(302, { location: "/page" }).end();
    res.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync("<p>booking open</p>"));
  });
  const ready = new Promise<string>((done) =>
    server.listen(0, "127.0.0.1", () =>
      done(`http://127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it("follows redirects and unpacks compressed pages", async () => {
    const text = await fetchPublicPage(`${await ready}/moved`, { allowPrivate: true });
    expect(text).toBe("<p>booking open</p>");
  });

  it.each(["/stalls", "/drops"])(
    "gives up on a compressed page that %s halfway",
    async (path) => {
      const options = { allowPrivate: true, timeoutMs: 500 };
      await expect(fetchPublicPage(`${await ready}${path}`, options)).rejects.toThrow();
    },
    4000,
  );

  it("refuses private addresses", async () => {
    await expect(fetchPublicPage(`${await ready}/page`)).rejects.toThrow("private network");
  });

  it("refuses a name that resolves to a private address while connecting", async () => {
    const error = await new Promise((done) => publicLookup("localhost", {}, (e) => done(e)));
    expect(String(error)).toContain("private network");
  });
});

describe("clean-up", () => {
  it("removes expired sessions and keeps live ones", async () => {
    await signedIn(newApp(), "old@example.com");
    const user = await db.user.findFirstOrThrow();
    await db.refreshToken.create({
      data: { userId: user.id, tokenHash: sha256("old"), expiresAt: new Date(0) },
    });
    await cleanUp(db);
    const left = await db.refreshToken.findMany();
    expect(left).toHaveLength(1);
    expect(left[0]?.tokenHash).not.toBe(sha256("old"));
  });
});
