// The one way to load a page, used by the worker, Preview and link resolving, so they share the
// cache and the per-minute budget.

import type { Config } from "./config.js";
import { type MoviePageResult, parseMoviePage } from "./core/adapters/movie.js";
import { parseTheatrePage, type TheatrePageResult } from "./core/adapters/theatre.js";
import { createBudget } from "./core/budget.js";
import { createFetcher } from "./fetcher.js";
import { fetchPublicPage } from "./public-url.js";

export type PageRef = { kind: "venue" | "movie" | "generic"; url: string; date: string };
export type Loaded =
  | { kind: "venue"; result: TheatrePageResult }
  | { kind: "movie"; result: MoviePageResult }
  | { kind: "generic"; html: string };

export class BusyError extends Error {
  override name = "BusyError";
}

const KEEP_MS = 5 * 60_000;

export function createPageLoader(config: Config) {
  const fetchSite = createFetcher({ mode: config.FETCH_MODE });
  const budget = createBudget(config.MAX_LOADS_PER_MIN);
  const cache = new Map<string, { at: number; value: Promise<Loaded> }>();

  async function fetchAndParse({ kind, url, date }: PageRef): Promise<Loaded> {
    if (kind === "generic") {
      const allowPrivate = config.NODE_ENV === "test";
      return { kind, html: await fetchPublicPage(url, { allowPrivate }) };
    }
    const html = await fetchSite(url);
    const page = { url, requestedDate: date };
    return kind === "venue"
      ? { kind, result: parseTheatrePage(html, page) }
      : { kind, result: parseMoviePage(html, page) };
  }

  return {
    /**
     * `maxAgeMs` accepts a recent copy. With `wait: false` a full budget fails at once, so a web
     * request never hangs; the worker waits its turn.
     */
    async load(page: PageRef, { maxAgeMs = 0, wait = true } = {}): Promise<Loaded> {
      const cached = cache.get(page.url);
      if (cached && Date.now() - cached.at < maxAgeMs) return cached.value;
      while (!budget.tryTake()) {
        if (!wait) throw new BusyError("Too many pages are loading. Try again in a minute.");
        await new Promise((resolve) => setTimeout(resolve, budget.waitMs() + 50));
      }
      for (const [key, entry] of cache) if (Date.now() - entry.at > KEEP_MS) cache.delete(key);
      const value = fetchAndParse(page);
      cache.set(page.url, { at: Date.now(), value });
      // A failed load is not worth keeping.
      value.catch(() => cache.delete(page.url));
      return value;
    },
  };
}

export type PageLoader = ReturnType<typeof createPageLoader>;
