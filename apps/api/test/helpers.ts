import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createDb } from "../src/db.js";
import { testDatabaseUrl } from "./db.js";

export const config = loadConfig({
  DATABASE_URL: testDatabaseUrl,
  JWT_SECRET: "test-secret-test-secret-test-secret",
  NODE_ENV: "test",
});
export const db = createDb(config.DATABASE_URL);
export const app = createApp({ config, db });
