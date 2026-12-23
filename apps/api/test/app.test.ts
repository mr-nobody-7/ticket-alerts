import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { app, db } from "./helpers.js";

afterAll(() => db.$disconnect());

describe("app", () => {
  it("reports health", async () => {
    await request(app).get("/api/health").expect(200, { ok: true });
  });

  it("answers errors as JSON", async () => {
    await request(app).get("/api/nothing").expect(404, { error: "Not found" });
    await request(app)
      .post("/api/nothing")
      .set("content-type", "application/json")
      .send("{bad")
      .expect(400, { error: "The request body is not valid JSON" });
  });
});

describe("loadConfig", () => {
  it("refuses to start on bad values and says which", () => {
    expect(() => loadConfig({ DATABASE_URL: "x", JWT_SECRET: "short" })).toThrow("JWT_SECRET");
    expect(() => loadConfig({})).toThrow("DATABASE_URL");
  });
});
