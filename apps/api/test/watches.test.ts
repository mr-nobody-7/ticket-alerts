import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { istDate } from "../src/core/dates.js";
import { emptyDb } from "./db.js";
import { config, db, signedIn } from "./helpers.js";

beforeEach(() => emptyDb(db));
afterAll(() => db.$disconnect());

const tomorrow = istDate(new Date(Date.now() + 86_400_000));
const spec = {
  name: "Opening day",
  theatres: [{ code: "SMPL", name: "Sample Cinemas" }],
  dates: [tomorrow],
  options: [{ formats: ["IMAX"] }],
};

async function setup() {
  const checked: string[] = [];
  const app = createApp({ config, db, checkNow: (id) => checked.push(id) });
  const asha = await signedIn(app, "asha@example.com");
  const created = await asha.post("/api/watches").send(spec).expect(201);
  return { app, asha, id: created.body.id as string, created, checked };
}

describe("watches", () => {
  it("creates, lists, edits, pauses and deletes", async () => {
    const { asha, id, created, checked } = await setup();
    expect(created.body).toMatchObject({ name: "Opening day", enabled: true });
    expect(created.body.status).toMatchObject({ state: "checking", pages: 1 });
    expect(checked).toEqual([id]);

    expect((await asha.get("/api/watches").expect(200)).body).toHaveLength(1);
    await asha
      .put(`/api/watches/${id}`)
      .send({ ...spec, name: "New name" })
      .expect(200);
    const paused = await asha.patch(`/api/watches/${id}/enabled`).send({ enabled: false });
    expect(paused.body).toMatchObject({ name: "New name", status: { state: "paused" } });
    await asha.post(`/api/watches/${id}/check`).expect(200);
    await asha.delete(`/api/watches/${id}`).expect(204);
    await asha.get(`/api/watches/${id}`).expect(404);
  });

  it("forgets old dates and word matches when an edit changes what is watched", async () => {
    const { asha, id } = await setup();
    await db.dateState.create({
      data: { watchId: id, scope: "venue:SMPL", day: tomorrow, open: true },
    });
    await db.seenShow.create({
      data: { watchId: id, showKey: "page", avail: 3, notified: true, data: {} },
    });
    const put = (body: object) => asha.put(`/api/watches/${id}`).send(body).expect(200);

    await put({ ...spec, name: "Same pages" });
    expect(await db.dateState.count()).toBe(1);

    await put({ ...spec, theatres: [{ code: "OTHR", name: "Other" }] });
    expect(await db.dateState.count()).toBe(0);

    const generic = { url: "https://example.com", anyOf: ["sale"] };
    await put({ name: "w", site: "generic", generic });
    expect(await db.seenShow.count()).toBe(0);
  });

  it("rejects an invalid watch with a readable message", async () => {
    const { asha } = await setup();
    const res = await asha
      .post("/api/watches")
      .send({ ...spec, dates: [] })
      .expect(400);
    expect(res.body.error).toBe("Pick at least one date");
  });

  it("needs a login", async () => {
    const { app } = await setup();
    await request(app).get("/api/watches").expect(401);
  });

  it("hides one user's watch from another on every route", async () => {
    const { app, id, asha } = await setup();
    const ravi = await signedIn(app, "ravi@example.com");
    const url = `/api/watches/${id}`;
    await ravi.get(url).expect(404);
    await ravi.put(url).send(spec).expect(404);
    await ravi.patch(`${url}/enabled`).send({ enabled: false }).expect(404);
    await ravi.post(`${url}/check`).expect(404);
    await ravi.post(`${url}/reset`).expect(404);
    await ravi.delete(url).expect(404);
    expect((await ravi.get("/api/watches")).body).toEqual([]);
    await asha.get(url).expect(200);
  });

  it("reports state from page health, open dates and alerts", async () => {
    const { asha, id } = await setup();
    const state = async () => (await asha.get(`/api/watches/${id}`)).body.status;
    const key = `bms|venue|SMPL|${tomorrow}`;
    await db.pageTarget.create({ data: { key, lastCheck: new Date() } });
    expect((await state()).state).toBe("waiting");

    await db.dateState.create({
      data: { watchId: id, scope: "venue:SMPL", day: tomorrow, open: true },
    });
    expect(await state()).toMatchObject({ state: "checking", openDays: [tomorrow] });

    await db.pageTarget.update({ where: { key }, data: { fails: 3, lastError: "Blocked" } });
    expect(await state()).toMatchObject({ state: "error", errors: ["Blocked"] });
  });

  it("reset and delete clear the watch's records but keep its alerts", async () => {
    const { asha, id } = await setup();
    const userId = (await db.user.findFirstOrThrow()).id;
    const seed = async () => {
      await db.seenShow.create({ data: { watchId: id, showKey: "k", avail: 3, data: {} } });
      await db.dateState.create({ data: { watchId: id, scope: "s", day: tomorrow, open: true } });
    };
    await seed();
    await asha.post(`/api/watches/${id}/reset`).expect(200);
    expect(await db.seenShow.count()).toBe(0);
    expect(await db.dateState.count()).toBe(0);

    await seed();
    await db.alert.create({ data: { userId, watchId: id, kind: "shows", title: "t", body: "b" } });
    await asha.delete(`/api/watches/${id}`).expect(204);
    expect(await db.seenShow.count()).toBe(0);
    expect(await db.dateState.count()).toBe(0);
    expect((await db.alert.findFirstOrThrow()).watchId).toBeNull();
  });
});
