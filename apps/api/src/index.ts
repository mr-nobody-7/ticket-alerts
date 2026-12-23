// Entry point: reads config, connects the database, then starts the server and the worker.
import { existsSync } from "node:fs";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDb } from "./db.js";
import { createPageLoader } from "./pages.js";
import { cleanUp } from "./worker/cleanup.js";
import { createDeliver, retryUndelivered } from "./worker/deliver.js";
import { createNotify } from "./worker/notify.js";
import { createProcessor } from "./worker/process.js";
import { createScheduler } from "./worker/scheduler.js";

if (existsSync(".env")) process.loadEnvFile(".env");
const config = loadConfig(process.env);
const db = createDb(config.DATABASE_URL);
const pages = createPageLoader(config);

const deliver = createDeliver(db, config);

const scheduler = createScheduler({
  db,
  pages,
  notify: createNotify(db, deliver),
  onPage: createProcessor(db, deliver),
  base: config.BMS_BASE,
  failAlertAfter: config.FAIL_ALERT_AFTER,
});

const { checkNow, nextDueAt } = scheduler;
const retry = () =>
  void retryUndelivered(db, deliver).catch((error) => console.error("Retry failed:", error));

const clean = () => void cleanUp(db).catch((error) => console.error("Clean-up failed:", error));

const app = createApp({ config, db, pages, checkNow, nextDueAt });
const server = app.listen(config.PORT, config.HOST, (error) => {
  // For example a port already in use: exit, so the service manager notices.
  if (error) throw error;
  console.log(`API listening on http://localhost:${config.PORT}`);
  if (!config.RUN_WORKER) return;
  scheduler.start();
  retry();
  clean();
  setInterval(retry, 5 * 60_000).unref();
  setInterval(clean, 24 * 60 * 60_000).unref();
});

// A restart or deploy: stop starting work, let open requests finish, then leave.
function shutDown() {
  scheduler.stop();
  server.close(() => void db.$disconnect().finally(() => process.exit(0)));
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), 5000).unref();
}
process.once("SIGTERM", shutDown);
process.once("SIGINT", shutDown);
