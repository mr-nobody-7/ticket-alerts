import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDeliver, retryUndelivered, type SendPush } from "../src/worker/deliver.js";
import { emptyDb } from "./db.js";
import { config, db, signedIn } from "./helpers.js";

// A stand-in for ntfy.
const sent: Record<string, unknown>[] = [];
let status = 200;
const ntfy = createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
  });
  req.on("end", () => {
    sent.push(JSON.parse(body));
    res.statusCode = status;
    res.end();
  });
});
let settings = config;

beforeAll(async () => {
  await new Promise<void>((resolve) => ntfy.listen(0, "127.0.0.1", resolve));
  settings = { ...config, NTFY_SERVER: `http://127.0.0.1:${(ntfy.address() as AddressInfo).port}` };
});
beforeEach(async () => {
  await emptyDb(db);
  sent.length = 0;
  status = 200;
});
afterAll(async () => {
  ntfy.close();
  await db.$disconnect();
});

const gone: SendPush = async (s) => {
  if (s.endpoint.endsWith("dead")) throw Object.assign(new Error("gone"), { statusCode: 410 });
};
const subscription = (name: string) => ({
  endpoint: `https://push.example.com/${name}`,
  keys: { p256dh: "key", auth: "auth" },
});
const setup = async () => {
  const app = createApp({ config: settings, db, sendPush: gone });
  return { app, user: await signedIn(app, "asha@example.com") };
};

describe("delivery", () => {
  it("sends a test alert by ntfy and push, dropping dead subscriptions", async () => {
    const { user } = await setup();
    await user.post("/api/me/test-alert").expect(400);
    await user.put("/api/me/settings").send({ ntfyTopic: "asha-topic" }).expect(200);
    await user.post("/api/me/push/subscribe").send(subscription("live")).expect(201);
    await user.post("/api/me/push/subscribe").send(subscription("dead")).expect(201);

    await user.post("/api/me/test-alert").expect(200, { delivered: "ntfy,push" });
    expect(sent[0]).toMatchObject({
      topic: "asha-topic",
      priority: 5,
      actions: [{ label: "Book now", url: `${config.APP_URL}/activity` }],
    });
    expect((await db.pushSubscription.findMany()).map((s) => s.endpoint)).toEqual([
      subscription("live").endpoint,
    ]);
    expect((await user.get("/api/me/alerts")).body).toMatchObject([
      { kind: "test", delivered: "ntfy,push", watchName: null },
    ]);
  });

  it("keeps the alert when nothing accepts it, with a quieter priority for health", async () => {
    const { user } = await setup();
    await user.put("/api/me/settings").send({ ntfyTopic: "t" });
    status = 500;
    const { id } = await db.user.findFirstOrThrow();
    const alert = await db.alert.create({
      data: { userId: id, kind: "health", title: "t", body: "b" },
    });
    await createDeliver(db, settings, null)(alert);
    expect(sent[0]).toMatchObject({ priority: 3 });
    expect((await db.alert.findUnique({ where: { id: alert.id } }))?.delivered).toBe("");
  });
});

describe("retry", () => {
  it("resends what nothing accepted, only while it is recent", async () => {
    const { user } = await setup();
    await user.put("/api/me/settings").send({ ntfyTopic: "t" });
    const { id } = await db.user.findFirstOrThrow();
    const at = (minutesAgo: number, title: string) =>
      db.alert.create({
        data: {
          userId: id,
          kind: "shows",
          title,
          body: "b",
          createdAt: new Date(Date.now() - minutesAgo * 60_000),
        },
      });
    await at(0, "still sending");
    await at(10, "missed");
    await at(120, "too old");
    await retryUndelivered(db, createDeliver(db, settings, null));
    expect(sent.map((s) => s.title)).toEqual(["missed"]);
  });
});

describe("settings and pages", () => {
  it("validates the topic and shows only your own data", async () => {
    const { app, user } = await setup();
    await user.put("/api/me/settings").send({ ntfyTopic: "bad topic" }).expect(400);
    await user.put("/api/me/settings").send({ name: "Asha", ntfyTopic: "ok_1" }).expect(200);
    expect((await user.get("/api/me/settings")).body).toMatchObject({
      name: "Asha",
      ntfyTopic: "ok_1",
      push: { available: true, devices: 0 },
    });
    await user.post("/api/me/push/subscribe").send(subscription("live")).expect(201);
    await user.post("/api/me/test-alert").expect(200);

    const other = await signedIn(app, "ravi@example.com");
    expect((await other.get("/api/me/alerts")).body).toEqual([]);
    await other
      .post("/api/me/push/unsubscribe")
      .send({ endpoint: subscription("live").endpoint })
      .expect(200);
    expect(await db.pushSubscription.count()).toBe(1);
  });

  it("lists the pages being checked for your watches", async () => {
    const { user } = await setup();
    await user
      .post("/api/watches")
      .send({
        name: "w",
        theatres: [{ code: "SMPL", name: "S" }],
        dates: ["2099-01-01"],
        options: [{}],
      })
      .expect(201);
    expect((await user.get("/api/me/pages")).body).toMatchObject([
      { date: "2099-01-01", fails: 0, lastCheck: null, nextIn: null },
    ]);
  });
});
