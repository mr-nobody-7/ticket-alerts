// Shapes the API returns, shared with the web app.
import type { WatchSpec } from "./watch.js";

export type WatchState = "waiting" | "checking" | "matched" | "error" | "paused" | "finished";

export type WatchStatus = {
  state: WatchState;
  lastCheck: string | null;
  openDays: string[];
  pages: number;
  alertedShows: number;
  errors: string[];
};

export type Watch = {
  id: string;
  name: string;
  enabled: boolean;
  spec: WatchSpec;
  lastMatchAt: string | null;
  status: WatchStatus;
};
