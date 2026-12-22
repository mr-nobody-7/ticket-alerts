// Every alert is stored first and then delivered, so the history shows even failed deliveries.
import type { Alert, PrismaClient } from "@prisma/client";

export type Message = {
  userId: string;
  watchId: string | null;
  kind: "shows" | "date" | "health";
  title: string;
  body: string;
  url: string | null;
};

export type Deliver = (alert: Alert) => Promise<unknown>;
export type Notify = (message: Message) => Promise<void>;

export const createNotify =
  (db: PrismaClient, deliver: Deliver): Notify =>
  async (message) => {
    await deliver(await db.alert.create({ data: message }));
  };
