import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { emptyDb } from "./db.js";
import { db, newApp } from "./helpers.js";

beforeEach(() => emptyDb(db));
afterAll(() => db.$disconnect());

const account = { email: "Asha@Example.com", password: "correct horse" };
const cookiesOf = (res: request.Response) => res.get("Set-Cookie") ?? [];
const refreshOf = (res: request.Response) =>
  cookiesOf(res).find((c) => c.startsWith("ta_rt=")) ?? "";

const signUp = async (app = newApp()) => {
  const res = await request(app).post("/api/auth/signup").send(account).expect(201);
  return { app, res };
};

describe("sign-up and login", () => {
  it("creates an account with httpOnly cookies and a bcrypt hash", async () => {
    const { app, res } = await signUp();
    expect(res.body.user).toMatchObject({ email: "asha@example.com" });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(cookiesOf(res).join()).toMatch(/ta_at=.*HttpOnly.*SameSite=Lax/);
    expect(refreshOf(res)).toContain("Path=/api/auth");
    expect((await db.user.findFirst())?.passwordHash).toMatch(/^\$2[aby]\$12\$/);

    await request(app).get("/api/auth/me").set("Cookie", cookiesOf(res)).expect(200);
    await request(app).get("/api/auth/me").expect(401);
    await request(app).get("/api/auth/me").set("Cookie", "ta_at=forged").expect(401);
  });

  it("refuses a duplicate email, a short password and a closed sign-up", async () => {
    const { app } = await signUp();
    await request(app).post("/api/auth/signup").send(account).expect(409);
    const short = await request(app)
      .post("/api/auth/signup")
      .send({ email: "b@example.com", password: "short" })
      .expect(400);
    expect(short.body.error).toBe("Password must be at least 8 characters");

    const closed = newApp({ ALLOW_SIGNUP: false });
    await request(closed).get("/api/auth/config").expect(200, { signupOpen: false });
    await request(closed)
      .post("/api/auth/signup")
      .send({ ...account, email: "c@example.com" })
      .expect(403);
  });

  it("lets the first account sign up even when sign-up is off", async () => {
    await request(newApp({ ALLOW_SIGNUP: false }))
      .post("/api/auth/signup")
      .send(account)
      .expect(201);
  });

  it("closes an open sign-up at the account limit, and reopens when one is deleted", async () => {
    const app = newApp({ MAX_USERS: 2 });
    const join = (email: string) =>
      request(app)
        .post("/api/auth/signup")
        .send({ ...account, email });
    await join("a@example.com").expect(201);
    await request(app).get("/api/auth/config").expect(200, { signupOpen: true });
    await join("b@example.com").expect(201);
    await request(app).get("/api/auth/config").expect(200, { signupOpen: false });
    await join("c@example.com").expect(403, { error: "Sign-up is closed" });
    await request(app)
      .post("/api/auth/login")
      .send({ ...account, email: "a@example.com" })
      .expect(200);

    await db.user.delete({ where: { email: "b@example.com" } });
    await join("c@example.com").expect(201);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const { app } = await signUp();
    const wrong = { error: "Wrong email or password" };
    await request(app)
      .post("/api/auth/login")
      .send({ ...account, password: "nope nope" })
      .expect(401, wrong);
    await request(app)
      .post("/api/auth/login")
      .send({ ...account, email: "who@example.com" })
      .expect(401, wrong);
    await request(app).post("/api/auth/login").send(account).expect(200);
  });

  it("answers 429 after 20 attempts", async () => {
    const app = newApp();
    for (let i = 0; i < 20; i++) await request(app).post("/api/auth/login").send({}).expect(400);
    await request(app).post("/api/auth/login").send({}).expect(429);
  });
});

describe("refresh and logout", () => {
  const refresh = (app: ReturnType<typeof newApp>, cookie: string) =>
    request(app).post("/api/auth/refresh").set("Cookie", cookie);

  it("rotates the token, and reusing an old one ends every session", async () => {
    const { app, res } = await signUp();
    const otherDevice = await request(app).post("/api/auth/login").send(account).expect(200);
    const rotated = await refresh(app, refreshOf(res)).expect(200);
    expect(refreshOf(rotated)).not.toBe(refreshOf(res));

    await refresh(app, refreshOf(res)).expect(401);
    await refresh(app, refreshOf(rotated)).expect(401);
    await refresh(app, refreshOf(otherDevice)).expect(401);
  });

  it("stores only a hash and rejects unknown tokens", async () => {
    const { app, res } = await signUp();
    const raw = refreshOf(res).split(";")[0]?.slice("ta_rt=".length);
    expect((await db.refreshToken.findFirst())?.tokenHash).not.toBe(raw);
    await refresh(app, "ta_rt=unknown").expect(401);
  });

  it("logout revokes this session", async () => {
    const { app, res } = await signUp();
    await request(app).post("/api/auth/logout").set("Cookie", refreshOf(res)).expect(200);
    await refresh(app, refreshOf(res)).expect(401);
  });
});
