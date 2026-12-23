import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, newApp, signedIn } from "./helpers.js";

beforeEach(async () => {
  await db.user.deleteMany();
});
afterAll(() => db.$disconnect());

describe("deleting an account", () => {
  it("needs a session and the right password", async () => {
    const app = newApp();
    const agent = await signedIn(app, "stay@example.com");
    await request(app).post("/api/auth/delete-account").send({ password: "x" }).expect(401);
    await agent.post("/api/auth/delete-account").send({ password: "wrong-one" }).expect(400);
    expect(await db.user.count()).toBe(1);
  });

  it("removes that user and their data, and nobody else's", async () => {
    const app = newApp();
    const leaving = await signedIn(app, "leaving@example.com");
    await signedIn(app, "other@example.com");
    for (const user of await db.user.findMany()) {
      await db.watch.create({ data: { userId: user.id, name: user.email, spec: {} } });
      await db.alert.create({ data: { userId: user.id, kind: "test", title: "t", body: "b" } });
    }

    await leaving.post("/api/auth/delete-account").send({ password: "password123" }).expect(200);

    expect((await db.user.findMany()).map((u) => u.email)).toEqual(["other@example.com"]);
    expect((await db.watch.findMany()).map((w) => w.name)).toEqual(["other@example.com"]);
    expect(await db.alert.count()).toBe(1);
    expect(await db.refreshToken.count()).toBe(1);
    await leaving.get("/api/auth/me").expect(401);
  });
});
