// Creates the test database if needed and applies the migrations once before the tests.
import { execSync } from "node:child_process";
import { testDatabaseUrl } from "./db.js";

export default function setup() {
  execSync("prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  });
}
