// Decides whether a show is what a watch asks for, and why not. The reason is shown in Preview.
import type { Option, WatchSpec } from "@ta/shared";
import type { Show } from "./types.js";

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
