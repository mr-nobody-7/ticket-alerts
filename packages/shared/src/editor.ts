// What the watch editor gets back from "resolve a link" and "preview".
import { z } from "zod";
import type { Show } from "./show.js";
import type { Movie, Theatre } from "./watch.js";

export const ResolveBody = z.object({
  url: z.string().trim().min(1, "Paste a link first").max(2000),
});

export type Suggestions = { languages: string[]; formats: string[]; attributes: string[] };
export type OpenDate = { date: string; open: boolean };

export type ResolveResult =
  | {
      kind: "movie";
      city: string;
      movie: Movie;
      theatres: Theatre[];
      dates: OpenDate[];
      suggestions: Suggestions;
    }
  | {
      kind: "venue";
      city: string;
      theatre: Theatre;
      moviesNow: Movie[];
      dates: OpenDate[];
      suggestions: Suggestions;
    }
  | { kind: "generic"; url: string };

export type PreviewPage = {
  url: string;
  date: string;
  state: "open" | "not open" | "error";
  error?: string;
};

export type PreviewShow = Show & { matched: boolean; reason: string };

export type PreviewResult = {
  pages: PreviewPage[];
  shows: PreviewShow[];
  matched: number;
  skippedPages: number;
  suggestions: Suggestions;
  generic?: { matched: boolean; found: string[]; excerpt: string };
};
