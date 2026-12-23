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
