// Decides whether a show is what a watch asks for, and why not. The reason is shown in Preview.
// Shared, because the browser demo answers with the same rules as the server.
import type { PreviewShow, Suggestions } from "./editor.js";
import type { Show } from "./show.js";
import { showKey } from "./show-key.js";
import type { Movie, Option, WatchSpec } from "./watch.js";

export type Verdict = { matched: true; option: string } | { matched: false; reason: string };

// Both sides of every comparison go through this, so "english" finds "English".
const normal = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const contains = (text: string, part: string) => normal(text).includes(normal(part));
const anyIn = (text: string, parts: string[]) =>
  parts.length === 0 || parts.some((p) => contains(text, p));

export const formatText = (show: Show) =>
  [show.language, show.format, show.attributes, show.screen].join(" ");

function inWindow(time: string, from: string | null, to: string | null): boolean {
  // "HH:MM" strings sort in time order.
  if (from && to && from > to) return time >= from || time <= to; // wraps midnight
  return (!from || time >= from) && (!to || time <= to);
}

function optionMatches(show: Show, option: Option): boolean {
  const format = formatText(show);
  const theatre =
    option.theatres.length === 0 ||
    option.theatres.some(
      (t) => normal(t) === normal(show.venueCode) || contains(show.venueName, t),
    );
  return (
    theatre &&
    anyIn(show.movie, option.movies) &&
    anyIn(show.language, option.languages) &&
    anyIn(format, option.formats) &&
    option.mustHave.every((m) => contains(format, m)) &&
    !option.exclude.some((x) => contains(format, x) || contains(show.movie, x)) &&
    inWindow(show.time, option.timeFrom, option.timeTo)
  );
}

export function matchShow(show: Show, spec: WatchSpec): Verdict {
  const no = (reason: string): Verdict => ({ matched: false, reason });

  if (!spec.dates.includes(show.date)) return no("Not one of your dates");
  if (spec.movie) {
    const { group, title } = spec.movie;
    const same = group && show.group ? group === show.group : contains(show.movie, title);
    if (!same) return no("A different movie");
  }
  if (
    spec.theatres.length > 0 &&
    !spec.theatres.some((t) => normal(t.code) === normal(show.venueCode))
  )
    return no("Not one of your theatres");

  const option = spec.options.find((o) => optionMatches(show, o));
  return option ? { matched: true, option: option.label } : no("No option fits this show");
}

/** A match only raises an alert when enough seats are left. */
export const hasSeats = (show: Show, spec: WatchSpec) => show.avail >= spec.minAvailability;

/** Every show with its verdict: matches first, then in time order. */
export function previewShows(shows: Show[], spec: WatchSpec): PreviewShow[] {
  const byKey = new Map<string, PreviewShow>();
  for (const show of shows) {
    const verdict = matchShow(show, spec);
    const full = verdict.matched && !hasSeats(show, spec);
    // Two screens can share a time; show the one with the most seats, as alerts do.
    if ((byKey.get(showKey(show))?.avail ?? -1) >= show.avail) continue;
    byKey.set(showKey(show), {
      ...show,
      matched: verdict.matched && !full,
      reason: !verdict.matched ? verdict.reason : full ? "Not enough seats left" : "",
    });
  }
  return [...byKey.values()].sort(
    (a, b) =>
      Number(b.matched) - Number(a.matched) ||
      `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`),
  );
}

const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort();

/** The words the editor offers to tap, taken from what the pages contain. */
export function suggestionsFrom(shows: Show[], movies: Movie[] = []): Suggestions {
  const formats = movies.flatMap((m) => m.formats);
  return {
    languages: unique([...shows.map((s) => s.language), ...formats.map((f) => f.language)]),
    formats: unique([...shows.map((s) => s.format), ...formats.map((f) => f.format)]),
    attributes: unique(shows.map((s) => s.attributes)),
  };
}
