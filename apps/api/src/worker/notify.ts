// Every alert goes through here, so each one is kept in the history.
import type { PrismaClient } from "@prisma/client";

export type Message = {
  userId: string;
  watchId: string | null;
  kind: "shows" | "date" | "health";
  title: string;
  body: string;
  url: string | null;
};

export type Notify = (message: Message) => Promise<void>;

export const createNotifier =
  (db: PrismaClient): Notify =>
  async (message) => {
    await db.alert.create({ data: message });
  };
