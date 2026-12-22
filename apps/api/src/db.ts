// The one Prisma client. The pg driver adapter avoids Prisma's Rust engine, which saves memory
// on a 1 GB server.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

export function createDb(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
