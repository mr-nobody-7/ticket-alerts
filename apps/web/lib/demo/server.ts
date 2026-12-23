// Stands in for the API in the public demo, which has no server. It keeps one visitor's watches in
// their own browser and answers the same requests. Matching and alert wording are the real code;
// accounts, the database and page loading are not here. Checks happen whenever the page asks.
import {
  type AlertItem,
  dateOpenAlert,
  istDate,
  type PageHealth,
  type PreviewResult,
  previewShows,
  type ResolveResult,
  showKey,
  showsAlert,
  suggestionsFrom,
  type Watch,
  WatchSpec,
  type WatchState,
} from "@ta/shared";
import { ApiError } from "../api";
import { MOVIES, pageUrl, showsOn, THEATRES } from "./showtimes";

const KEY = "ticket-alerts-demo";
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
/** How long after a watch first asks for it a closed date opens. */
export const OPENS_AFTER_MS = 20_000;
const MAX_WATCHES = 30;
const DELIVERED = "this page";

type StoredWatch = {
  id: string;
  enabled: boolean;
  spec: WatchSpec;
  lastMatchAt: string | null;
  lastCheck: string | null;
  /** Shows already alerted. */
  alerted: string[];
  /** Watched dates and whether each was open at the last check. */
  days: Record<string, boolean>;
};
type State = {
  day: string;
  watches: StoredWatch[];
  alerts: AlertItem[];
  /** When each date that starts closed opens for booking. */
  opensAt: Record<string, number>;
};

const dayAfter = (now: number, days: number) => istDate(new Date(now + days * DAY_MS));

/** Today and tomorrow are always open. */
const isOpen = (state: State, date: string, now: number) =>
  date >= state.day &&
  (date <= dayAfter(now, 1) || (state.opensAt[date] ?? Number.POSITIVE_INFINITY) <= now);

function addAlert(
  state: State,
  alert: Pick<AlertItem, "kind" | "title" | "body" | "watchName">,
  now: number,
) {
  state.alerts.unshift({
    ...alert,
    id: crypto.randomUUID(),
    // The booking page of an invented show does not exist, so there is nothing to open.
    url: null,
    delivered: DELIVERED,
    createdAt: new Date(now).toISOString(),
  });
  state.alerts = state.alerts.slice(0, 50);
}

/** What the worker does for one watch: announce dates that opened, then shows not alerted yet. */
function check(state: State, watch: StoredWatch, now: number) {
  const { spec } = watch;
  const open = spec.dates.filter((date) => isOpen(state, date, now));
  const opened = open.filter((date) => watch.days[date] === false);
  if (opened.length > 0 && spec.alertDateOpen)
    addAlert(
      state,
      { kind: "date", watchName: spec.name, ...dateOpenAlert(spec.name, opened) },
      now,
    );

  const fresh = previewShows(open.flatMap(showsOn), spec).filter(
    (show) => show.matched && !watch.alerted.includes(showKey(show)),
  );
  if (fresh.length > 0) {
    const { title, body } = showsAlert(spec.name, fresh);
    addAlert(state, { kind: "shows", watchName: spec.name, title, body }, now);
    watch.alerted.push(...fresh.map(showKey));
    watch.lastMatchAt = new Date(now).toISOString();
  }
  watch.days = Object.fromEntries(spec.dates.map((date) => [date, open.includes(date)]));
  watch.lastCheck = new Date(now).toISOString();
}

function addWatch(state: State, spec: WatchSpec, now: number) {
  const watch: StoredWatch = {
    id: crypto.randomUUID(),
    enabled: true,
    spec,
    lastMatchAt: null,
    lastCheck: null,
    alerted: [],
    days: {},
  };
  state.watches.unshift(watch);
  scheduleOpening(state, spec, now);
  check(state, watch, now);
  return watch;
}

function scheduleOpening(state: State, spec: WatchSpec, now: number) {
  for (const date of spec.dates) state.opensAt[date] ??= now + OPENS_AFTER_MS;
}

/** Two watches, one of which has already found its shows and one about to. */
function firstVisit(now: number): State {
  const state: State = { day: istDate(new Date(now)), watches: [], alerts: [], opensAt: {} };
  const [starfall, monsoon] = MOVIES;
  addWatch(
    state,
    WatchSpec.parse({
      name: "Starfall in Dolby, evening",
      movie: starfall,
      theatres: THEATRES.slice(0, 1),
      dates: [dayAfter(now, 0), dayAfter(now, 1)],
      options: [{ formats: ["Dolby"], timeFrom: "18:00" }],
    }),
    now - 2 * HOUR_MS,
  );
  addWatch(
    state,
    WatchSpec.parse({
      name: "The Last Monsoon in Telugu",
      movie: monsoon,
      theatres: THEATRES.slice(1),
      dates: [dayAfter(now, 2)],
      options: [{ languages: ["Telugu"] }],
    }),
    now,
  );
  return state;
}

// Used when the browser refuses storage; the demo then lasts until the page is closed.
let memory: string | null = null;

function load(now: number): State {
  let saved = memory;
  try {
    saved = localStorage.getItem(KEY);
  } catch {}
  try {
    const state = JSON.parse(saved ?? "null") as State | null;
    // Yesterday's dates have passed, so each day starts afresh.
    if (state?.day === istDate(new Date(now))) return state;
  } catch {}
  return firstVisit(now);
}

function save(state: State) {
  memory = JSON.stringify(state);
  try {
    localStorage.setItem(KEY, memory);
  } catch {}
}

function present(watch: StoredWatch): Watch {
  const openDays = Object.keys(watch.days).filter((date) => watch.days[date]);
  const status: WatchState = !watch.enabled
    ? "paused"
    : watch.lastMatchAt
      ? "matched"
      : openDays.length === 0
        ? "waiting"
        : "checking";
  return {
    id: watch.id,
    name: watch.spec.name,
    enabled: watch.enabled,
    spec: watch.spec,
    lastMatchAt: watch.lastMatchAt,
    status: {
      state: status,
      lastCheck: watch.lastCheck,
      openDays,
      pages: pagesOf(watch.spec).length,
      alertedShows: watch.alerted.length,
      errors: [],
    },
  };
}

const pagesOf = (spec: WatchSpec) =>
  spec.dates.flatMap((date) =>
    spec.movie
      ? [{ date, url: pageUrl("movies", spec.movie.slug || "movie", date) }]
      : spec.theatres.map((t) => ({ date, url: pageUrl("cinemas", t.slug, date) })),
  );

function resolve(state: State, url: string, now: number): ResolveResult {
  const movie = MOVIES.find((m) => url.endsWith(`/${m.eventCode}`));
  const theatre = THEATRES.find((t) => url.endsWith(`/${t.code}`));
  const dates = [0, 1, 2, 3].map((n) => {
    const date = dayAfter(now, n);
    return { date, open: isOpen(state, date, now) };
  });
  const shows = showsOn(state.day);
  if (movie) {
    const playing = shows.filter((s) => s.group === movie.group);
    return {
      kind: "movie",
      city: "hyderabad",
      movie,
      theatres: THEATRES.filter((t) => playing.some((s) => s.venueCode === t.code)),
      dates,
      suggestions: suggestionsFrom(playing, [movie]),
    };
  }
  if (theatre) {
    const playing = shows.filter((s) => s.venueCode === theatre.code);
    return {
      kind: "venue",
      city: "hyderabad",
      theatre,
      moviesNow: MOVIES.filter((m) => playing.some((s) => s.group === m.group)),
      dates,
      suggestions: suggestionsFrom(playing),
    };
  }
  throw new ApiError(400, "The demo loads no real pages. Use one of the sample links.");
}

function preview(state: State, spec: WatchSpec, now: number): PreviewResult {
  const open = spec.dates.filter((date) => isOpen(state, date, now));
  // A real page lists only its own movie or theatre, so leave the rest out here too.
  const listed = open
    .flatMap(showsOn)
    .filter((s) =>
      spec.movie ? s.group === spec.movie.group : spec.theatres.some((t) => t.code === s.venueCode),
    );
  const shows = previewShows(listed, spec);
  return {
    pages: pagesOf(spec).map((page) => ({
      ...page,
      state: open.includes(page.date) ? "open" : "not open",
    })),
    shows,
    matched: shows.filter((s) => s.matched).length,
    skippedPages: 0,
    suggestions: suggestionsFrom(listed),
  };
}

const pageHealth = (state: State, now: number): PageHealth[] => {
  const pages = new Map<string, PageHealth>();
  for (const watch of state.watches.filter((w) => w.enabled))
    for (const { url, date } of pagesOf(watch.spec)) {
      const { movie, theatres } = watch.spec;
      const shows = isOpen(state, date, now)
        ? showsOn(date).filter((s) =>
            movie
              ? s.group === movie.group
              : theatres.some(
                  (t) => pageUrl("cinemas", t.slug, date) === url && t.code === s.venueCode,
                ),
          )
        : [];
      pages.set(url, {
        key: url,
        url,
        date,
        lastCheck: watch.lastCheck,
        lastOk: watch.lastCheck,
        fails: 0,
        lastError: null,
        shows: shows.length,
        nextIn: null,
      });
    }
  return [...pages.values()];
};

function parseSpec(body: unknown): WatchSpec {
  const parsed = WatchSpec.safeParse(body);
  if (parsed.success) return parsed.data;
  throw new ApiError(400, parsed.error.issues.map((i) => i.message).join(". "));
}

function answer(state: State, path: string, method: string, body: unknown, now: number): unknown {
  switch (`${method} ${path}`) {
    case "GET /auth/me":
      return { user: { id: "demo", email: "demo@example.com", name: "Demo" } };
    case "GET /watches":
      return state.watches.map(present);
    case "POST /watches":
      if (state.watches.length >= MAX_WATCHES)
        throw new ApiError(400, `You can keep up to ${MAX_WATCHES} watches. Delete one first.`);
      return present(addWatch(state, parseSpec(body), now));
    case "POST /resolve":
      return resolve(state, (body as { url: string }).url.trim(), now);
    case "POST /preview":
      return preview(state, parseSpec(body), now);
    case "GET /me/alerts":
      return state.alerts;
    case "GET /me/pages":
      return pageHealth(state, now);
    case "POST /me/test-alert":
      addAlert(
        state,
        { kind: "test", title: "Test alert", body: "Alerts will look like this.", watchName: null },
        now,
      );
      return { delivered: DELIVERED };
    case "POST /demo/reset":
      Object.assign(state, firstVisit(now));
      return { ok: true };
  }

  const [, id, action] = path.match(/^\/watches\/([^/]+)(?:\/(\w+))?$/) ?? [];
  const watch = state.watches.find((w) => w.id === id);
  if (!watch) throw new ApiError(404, id ? "Watch not found" : "Not part of the demo");
  switch (`${method} ${action ?? ""}`) {
    case "GET ":
      break;
    case "PUT ":
      watch.spec = parseSpec(body);
      scheduleOpening(state, watch.spec, now);
      break;
    case "PATCH enabled":
      watch.enabled = (body as { enabled: boolean }).enabled;
      break;
    case "POST check":
      break;
    case "POST reset":
      Object.assign(watch, { alerted: [], days: {}, lastMatchAt: null });
      break;
    case "DELETE ":
      state.watches = state.watches.filter((w) => w !== watch);
      return undefined;
    default:
      throw new ApiError(404, "Not part of the demo");
  }
  if (watch.enabled) check(state, watch, now);
  return present(watch);
}

export async function demoApi<T>(
  path: string,
  method = "GET",
  body?: unknown,
  now = Date.now(),
): Promise<T> {
  const state = load(now);
  for (const watch of state.watches) if (watch.enabled) check(state, watch, now);
  const result = answer(state, path, method, body, now);
  save(state);
  // A copy, like a real response: the caller must not share objects with the store.
  return result === undefined ? (undefined as T) : (structuredClone(result) as T);
}
