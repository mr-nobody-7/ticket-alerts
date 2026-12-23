// Helpers for the watch editor: turn a pasted link into choices, and preview what a watch matches.
import {
  type Movie,
  type OpenDate,
  type PreviewPage,
  type PreviewResult,
  type PreviewShow,
  ResolveBody,
  type ResolveResult,
  type Show,
  type Suggestions,
  WatchSpec,
} from "@ta/shared";
import { Router } from "express";
import type { Deps } from "../app.js";
import { requireUser } from "../auth/session.js";
import { matchGenericPage } from "../core/adapters/generic.js";
import { istDate } from "../core/dates.js";
import { moviePageUrl, parseBmsLink, venuePageUrl } from "../core/links.js";
import { hasSeats, matchShow } from "../core/matcher.js";
import { planTargets } from "../core/planner.js";
import { showKey } from "../core/show-key.js";
import { HttpError } from "../errors.js";
import { BusyError, type Loaded, type PageLoader, type PageRef } from "../pages.js";
import { perUser } from "../security.js";

const PREVIEW_PAGES = 8;
const CACHE_MS = 3 * 60_000;
const MAX_SHOWS = 400;

const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort();
const suggestions = (shows: Show[], movies: Movie[] = []): Suggestions => {
  const formats = movies.flatMap((m) => m.formats);
  return {
    languages: unique([...shows.map((s) => s.language), ...formats.map((f) => f.language)]),
    formats: unique([...shows.map((s) => s.format), ...formats.map((f) => f.format)]),
    attributes: unique(shows.map((s) => s.attributes)),
  };
};
const openDates = (dates: Record<string, boolean>): OpenDate[] =>
  Object.entries(dates)
    .map(([date, open]) => ({ date, open }))
    .sort((a, b) => a.date.localeCompare(b.date));

export function editorRoutes({ config, pages }: Deps & { pages: PageLoader }) {
  const router = Router();
  // Both can load pages, and every load comes out of the budget all watches share.
  const auth = requireUser(config);
  const limit = perUser(30, 5);
  const load = (page: PageRef) => pages.load(page, { maxAgeMs: CACHE_MS, wait: false });

  router.post("/resolve", auth, limit, async (req, res) => {
    const { url } = ResolveBody.parse(req.body);
    const link = parseBmsLink(url);
    if (!link) {
      const parsed = URL.canParse(url) ? new URL(url) : null;
      if (!parsed || !/^https?:$/.test(parsed.protocol))
        throw new HttpError(400, "That is not a web address");
      if (/(^|\.)bookmyshow\.com$/.test(parsed.hostname))
        throw new HttpError(400, "Paste a movie or theatre page link from BookMyShow");
      res.json({ kind: "generic", url: parsed.href } satisfies ResolveResult);
      return;
    }

    const date = link.date && link.date >= istDate() ? link.date : istDate();
    const page: PageRef =
      link.kind === "movie"
        ? { kind: "movie", date, url: moviePageUrl(config.BMS_BASE, { ...link, date }) }
        : { kind: "venue", date, url: venuePageUrl(config.BMS_BASE, { ...link, date }) };

    let loaded: Loaded;
    try {
      loaded = await load(page);
    } catch (error) {
      if (error instanceof BusyError) throw new HttpError(429, error.message);
      console.error("Could not resolve", page.url, error);
      throw new HttpError(502, "Could not read that page just now. Try again in a minute.");
    }

    if (loaded.kind === "movie" && link.kind === "movie") {
      const { movie, formats, theatres, dates, shows } = loaded.result;
      const full = { ...movie, eventCode: link.eventCode, slug: link.slug, formats };
      res.json({
        kind: "movie",
        city: link.city,
        movie: full,
        theatres,
        dates: openDates(dates),
        suggestions: suggestions(shows, [full]),
      } satisfies ResolveResult);
    } else if (loaded.kind === "venue") {
      const { theatre, movies, dates, shows } = loaded.result;
      res.json({
        kind: "venue",
        city: link.city,
        theatre: { ...theatre, slug: link.slug },
        moviesNow: movies,
        dates: openDates(dates),
        suggestions: suggestions(shows, movies),
      } satisfies ResolveResult);
    }
  });

  router.post("/preview", auth, limit, async (req, res) => {
    const spec = WatchSpec.parse(req.body);
    const targets = planTargets([{ id: "preview", spec }], {
      base: config.BMS_BASE,
      today: istDate(),
    });
    const result: PreviewResult = {
      pages: [],
      shows: [],
      matched: 0,
      skippedPages: Math.max(0, targets.length - PREVIEW_PAGES),
      suggestions: { languages: [], formats: [], attributes: [] },
    };
    const shows = new Map<string, PreviewShow>();

    for (const target of targets.slice(0, PREVIEW_PAGES)) {
      const page: PreviewPage = { url: target.url, date: target.date, state: "open" };
      try {
        const loaded = await load(target);
        if (loaded.kind === "generic") {
          if (!spec.generic) continue;
          result.generic = matchGenericPage(loaded.html, spec.generic);
          result.matched = result.generic.matched ? 1 : 0;
        } else {
          const { servedDate, dates } = loaded.result;
          if (servedDate !== target.date || dates[target.date] === false) page.state = "not open";
          for (const show of loaded.result.shows) {
            const verdict = matchShow(show, spec);
            const full = verdict.matched && !hasSeats(show, spec);
            // Two screens can share a time; show the one with the most seats, as alerts do.
            if ((shows.get(showKey(show))?.avail ?? -1) >= show.avail) continue;
            shows.set(showKey(show), {
              ...show,
              matched: verdict.matched && !full,
              reason: !verdict.matched ? verdict.reason : full ? "Not enough seats left" : "",
            });
          }
        }
      } catch (error) {
        page.state = "error";
        page.error = error instanceof Error ? error.message : "Could not load the page";
      }
      result.pages.push(page);
    }

    const all = [...shows.values()].sort(
      (a, b) =>
        Number(b.matched) - Number(a.matched) ||
        `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`),
    );
    result.shows = all.slice(0, MAX_SHOWS);
    result.matched ||= all.filter((s) => s.matched).length;
    result.suggestions = suggestions(all);
    res.json(result);
  });

  return router;
}
