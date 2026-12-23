// The test database. It is emptied between tests, so its name must end in "_test".
import type { PrismaClient } from "@prisma/client";

export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL || "postgresql://ta:ta@localhost:5432/ta_test";

if (!new URL(testDatabaseUrl).pathname.endsWith("_test"))
  throw new Error("Refusing to run tests against a database whose name does not end in _test");

export const emptyDb = (db: PrismaClient) =>
  db.$executeRawUnsafe('TRUNCATE "User", "PageTarget" CASCADE');
