// Entry point: reads config, connects the database, then starts the server and the worker.
import { existsSync } from "node:fs";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDb } from "./db.js";
import { createPageLoader } from "./pages.js";
import { createNotifier } from "./worker/notify.js";
import { createScheduler } from "./worker/scheduler.js";

if (existsSync(".env")) process.loadEnvFile(".env");
const config = loadConfig(process.env);
const db = createDb(config.DATABASE_URL);
const pages = createPageLoader(config);

const scheduler = createScheduler({
  db,
  pages,
  notify: createNotifier(db),
  base: config.BMS_BASE,
  failAlertAfter: config.FAIL_ALERT_AFTER,
});

createApp({ config, db, pages, checkNow: scheduler.checkNow }).listen(config.PORT, () => {
  console.log(`API listening on http://localhost:${config.PORT}`);
  if (config.RUN_WORKER) scheduler.start();
});
