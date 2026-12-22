import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { db, newApp } from "./helpers.js";

const dir = mkdtempSync(join(tmpdir(), "web-"));
writeFileSync(join(dir, "index.html"), "home");
writeFileSync(join(dir, "login.html"), "login page");
mkdirSync(join(dir, "login"));
mkdirSync(join(dir, "watches"));
writeFileSync(join(dir, "watches/new.html"), "new watch");

afterAll(async () => {
  rmSync(dir, { recursive: true });
  await db.$disconnect();
});

describe("web files", () => {
  it("serves clean addresses, and keeps unknown API routes as JSON", async () => {
    const app = newApp({ WEB_DIR: dir });
    expect((await request(app).get("/").expect(200)).text).toBe("home");
    expect((await request(app).get("/login?next=1").expect(200)).text).toBe("login page");
    expect((await request(app).get("/watches/new").expect(200)).text).toBe("new watch");
    await request(app).get("/api/nope").expect(404, { error: "Not found" });
    await request(app).get("/missing").expect(404);
  });
});
