// The normalised records every adapter produces, so the matcher and worker never see site JSON.
import type { Show } from "@ta/shared";

export type { Show };

export type PageResult = {
  requestedDate: string;
  servedDate: string;
  /** date -> is booking open */
  dates: Record<string, boolean>;
  shows: Show[];
};

export class ParseError extends Error {
  override name = "ParseError";
}
