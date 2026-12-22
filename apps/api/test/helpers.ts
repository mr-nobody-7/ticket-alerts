import request from "supertest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createDb } from "../src/db.js";
import { testDatabaseUrl } from "./db.js";

export const config = loadConfig({
  DATABASE_URL: testDatabaseUrl,
  JWT_SECRET: "test-secret-test-secret-test-secret",
  NODE_ENV: "test",
  ALLOW_SIGNUP: "true",
});
export const db = createDb(config.DATABASE_URL);
export const app = createApp({ config, db });

/** A new app each time, so rate-limit counters do not leak between tests. */
export const newApp = (overrides: Partial<typeof config> = {}) =>
  createApp({ config: { ...config, ...overrides }, db });

/** Signs up a new user and returns a client that sends their cookies. */
export async function signedIn(app: ReturnType<typeof createApp>, email: string) {
  const agent = request.agent(app);
  await agent.post("/api/auth/signup").send({ email, password: "password123" }).expect(201);
  return agent;
}
