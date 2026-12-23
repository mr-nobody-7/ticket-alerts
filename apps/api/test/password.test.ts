import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { emptyDb } from "./db.js";
import { config, db } from "./helpers.js";

beforeEach(() => emptyDb(db));
afterAll(() => db.$disconnect());

const account = { email: "asha@example.com", password: "correct horse" };
const cookiesOf = (res: request.Response) => res.get("Set-Cookie") ?? [];

async function setup() {
  const mails: string[] = [];
  const app = createApp({
    config,
    db,
    sendResetMail: async (_to, link) => void mails.push(link),
  });
  const here = await request(app).post("/api/auth/signup").send(account).expect(201);
  const elsewhere = await request(app).post("/api/auth/login").send(account).expect(200);
  const token = async () => {
    await request(app).post("/api/auth/forgot").send({ email: account.email }).expect(200);
    return new URL(mails.at(-1) ?? "").searchParams.get("token");
  };
  const refresh = (res: request.Response) =>
    request(app).post("/api/auth/refresh").set("Cookie", cookiesOf(res));
  const login = (password: string) =>
    request(app).post("/api/auth/login").send({ email: account.email, password });
  return { app, here, elsewhere, mails, token, refresh, login };
}

describe("change password", () => {
  it("keeps this session and signs out the others", async () => {
    const { app, here, elsewhere, refresh, login } = await setup();
    await request(app)
      .post("/api/auth/change-password")
      .set("Cookie", cookiesOf(here))
      .send({ current: account.password, next: "a new password" })
      .expect(200);
    await login(account.password).expect(401);
    await login("a new password").expect(200);
    // The signed-out device retrying must not take this session down with it.
    await refresh(elsewhere).expect(401);
    await refresh(here).expect(200);
  });

  it("needs a login and the current password", async () => {
    const { app, here } = await setup();
    const body = { current: "wrong one", next: "a new password" };
    await request(app).post("/api/auth/change-password").send(body).expect(401);
    await request(app)
      .post("/api/auth/change-password")
      .set("Cookie", cookiesOf(here))
      .send(body)
      .expect(400);
  });
});

describe("forgot and reset", () => {
  it("answers the same for an unknown email and sends nothing", async () => {
    const { app, mails } = await setup();
    await request(app)
      .post("/api/auth/forgot")
      .send({ email: "who@example.com" })
      .expect(200, { ok: true });
    expect(mails).toEqual([]);
  });

  it("works once, signs out every session and logs in", async () => {
    const { app, here, token, refresh, login } = await setup();
    const older = await token();
    const link = await token();
    const reset = (t: string | null) =>
      request(app).post("/api/auth/reset").send({ token: t, password: "a new password" });

    const done = await reset(link).expect(200);
    await refresh(here).expect(401);
    await refresh(done).expect(200);
    await login("a new password").expect(200);
    await reset(link).expect(400);
    await reset(older).expect(400);
  });

  it("expires after 30 minutes and stores only a hash", async () => {
    const { app, token } = await setup();
    const link = await token();
    const row = await db.passwordReset.findFirstOrThrow();
    expect(row.tokenHash).not.toBe(link);
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeLessThanOrEqual(
      30 * 60_000 + 1000,
    );
    await db.passwordReset.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await request(app)
      .post("/api/auth/reset")
      .send({ token: link, password: "a new password" })
      .expect(400);
  });
});
