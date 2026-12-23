// Picks the fewest page loads that cover the watches. Watches needing the same page share one target.
import type { MovieFormat, WatchSpec } from "@ta/shared";
import { moviePageUrl, venuePageUrl } from "./links.js";

export type Target = {
  key: string;
  kind: "venue" | "movie" | "generic";
  url: string;
  /** "" for a generic page */
  date: string;
  /** The page's theatre or movie, for tracking which dates are open. "" for generic. */
  scope: string;
  interval: number;
  watchIds: string[];
};

export type PlannedWatch = { id: string; spec: WatchSpec };

export type PlanContext = {
  base: string;
  today: string;
  /** Formats found on earlier loads, by the event code of the pasted link. */
  discovered?: Map<string, MovieFormat[]>;
};

type Page = Omit<Target, "interval" | "watchIds">;

function pagesFor({ spec }: PlannedWatch, ctx: PlanContext): Page[] {
  if (spec.site === "generic") {
    const url = spec.generic?.url;
    return url ? [{ key: `generic|${url}`, kind: "generic", url, date: "", scope: "" }] : [];
  }
  const dates = spec.dates.filter((d) => d >= ctx.today);
  const city = spec.city;

  // One theatre page lists every movie and format there.
  if (spec.theatres.length > 0) {
    return spec.theatres.flatMap(({ code, slug }) =>
      dates.map((date) => ({
        key: `bms|venue|${code}|${date}`,
        kind: "venue" as const,
        url: venuePageUrl(ctx.base, { city, slug, code, date }),
        date,
        scope: `venue:${code}`,
      })),
    );
  }

  // A movie page lists every theatre, but only one language and format.
  const movie = spec.movie;
  if (!movie) return [];
  // Saved formats plus any that appeared since, such as an IMAX release added later.
  const saved = movie.formats.map((f) => f.eventCode);
  const found = [movie.eventCode, ...saved].flatMap(
    (code) => ctx.discovered?.get(code)?.map((f) => f.eventCode) ?? [],
  );
  const known = [...new Set([...saved, ...found])];
  const codes = known.length ? known : [movie.eventCode].filter(Boolean);
  return codes.flatMap((eventCode) =>
    dates.map((date) => ({
      key: `bms|movie|${city}|${eventCode}|${date}`,
      kind: "movie" as const,
      url: moviePageUrl(ctx.base, { city, slug: movie.slug, eventCode, date }),
      date,
      scope: `movie:${city}:${eventCode}`,
    })),
  );
}

export function planTargets(watches: PlannedWatch[], ctx: PlanContext): Target[] {
  const targets = new Map<string, Target>();
  for (const watch of watches) {
    for (const page of pagesFor(watch, ctx)) {
      const target = targets.get(page.key) ?? {
        ...page,
        interval: watch.spec.interval,
        watchIds: [],
      };
      target.interval = Math.min(target.interval, watch.spec.interval);
      if (!target.watchIds.includes(watch.id)) target.watchIds.push(watch.id);
      targets.set(page.key, target);
    }
  }
  return [...targets.values()];
}
