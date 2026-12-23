// The watch being edited, and how a resolved link fills it in.
import type { Option, ResolveResult, Suggestions, Theatre, WatchSpec } from "@ta/shared";

export type Draft = WatchSpec;

export const emptyOption = (): Option => ({
  label: "",
  theatres: [],
  movies: [],
  languages: [],
  formats: [],
  mustHave: [],
  exclude: [],
  timeFrom: null,
  timeTo: null,
});

export const emptyDraft = (): Draft => ({
  name: "",
  site: "bookmyshow",
  city: "hyderabad",
  movie: null,
  theatres: [],
  dates: [],
  options: [emptyOption()],
  minAvailability: 1,
  alertDateOpen: true,
  alertReopen: true,
  interval: 120,
  generic: null,
});

export const addTheatre = (theatres: Theatre[], theatre: Theatre) =>
  theatres.some((t) => t.code === theatre.code) ? theatres : [...theatres, theatre];

export function applyLink(draft: Draft, link: ResolveResult): Draft {
  if (link.kind === "generic") {
    const words = { anyOf: [], allOf: [], noneOf: [] };
    const generic = { ...words, ...draft.generic, url: link.url };
    return { ...draft, site: "generic", generic, name: draft.name || new URL(link.url).hostname };
  }
  const next: Draft = { ...draft, site: "bookmyshow", city: link.city, generic: null };
  if (link.kind === "movie") {
    next.movie = link.movie;
    next.name ||= link.movie.title;
  } else {
    next.theatres = addTheatre(draft.theatres, link.theatre);
    next.name ||= link.theatre.name;
  }
  return next;
}

export const merge = (a: Suggestions, b: Suggestions): Suggestions => ({
  languages: [...new Set([...a.languages, ...b.languages])],
  formats: [...new Set([...a.formats, ...b.formats])],
  attributes: [...new Set([...a.attributes, ...b.attributes])],
});
