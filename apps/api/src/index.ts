// Entry point: reads config, connects the database and starts the server.
import { existsSync } from "node:fs";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDb } from "./db.js";

if (existsSync(".env")) process.loadEnvFile(".env");
const config = loadConfig(process.env);
const db = createDb(config.DATABASE_URL);

createApp({ config, db }).listen(config.PORT, () => {
  console.log(`API listening on http://localhost:${config.PORT}`);
});
