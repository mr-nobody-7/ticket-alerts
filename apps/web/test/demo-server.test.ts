import type { AlertItem, PreviewResult, ResolveResult, Watch } from "@ta/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoApi, OPENS_AFTER_MS } from "../lib/demo/server";
import { SAMPLE_LINKS } from "../lib/demo/showtimes";
import { applyLink, emptyDraft } from "../lib/draft";

const NOON = Date.parse("2026-12-23T12:00:00+05:30");
const LATER = NOON + OPENS_AFTER_MS;
const [TODAY, CLOSED] = ["2026-12-23", "2026-12-26"];

const list = (now = NOON) => demoApi<Watch[]>("/watches", "GET", undefined, now);
const alerts = (now = NOON) => demoApi<AlertItem[]>("/me/alerts", "GET", undefined, now);
const resolveSample = (index: number) =>
  demoApi<ResolveResult>("/resolve", "POST", { url: SAMPLE_LINKS[index]?.url }, NOON);
/** What the editor would send after tapping the sample theatre link. */
const alphaOn = async (dates: string[]) => ({
  ...applyLink(emptyDraft(), await resolveSample(1)),
  dates,
});
const create = async (dates: string[]) =>
  demoApi<Watch>("/watches", "POST", await alphaOn(dates), NOON);

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
});

describe("the browser demo", () => {
  it("starts with one watch that found shows and one waiting, whose date then opens", async () => {
    expect((await list()).map((w) => w.status.state)).toEqual(["waiting", "matched"]);
    expect(await alerts()).toHaveLength(1);
    expect((await alerts(LATER)).map((a) => a.kind)).toEqual(["shows", "date", "shows"]);
    expect((await list(LATER)).map((w) => w.status.state)).toEqual(["matched", "matched"]);
  });

  it("resolves every sample link and refuses any other", async () => {
    expect((await resolveSample(0)).kind).toBe("movie");
    expect((await resolveSample(1)).kind).toBe("venue");
    expect((await resolveSample(2)).kind).toBe("venue");
    await expect(
      demoApi("/resolve", "POST", { url: "https://in.bookmyshow.com/x" }, NOON),
    ).rejects.toThrow("The demo loads no real pages");
  });

  it("previews with the real matcher, including sold-out shows and closed dates", async () => {
    const spec = { ...(await alphaOn([TODAY, CLOSED])), minAvailability: 1 };
    const result = await demoApi<PreviewResult>("/preview", "POST", spec, NOON);
    expect(result.pages.map((p) => p.state)).toEqual(["open", "not open"]);
    expect(result.matched).toBe(4);
    expect(result.shows.find((s) => s.avail === 0)?.reason).toBe("Not enough seats left");
  });

  it("alerts once when a watched date opens", async () => {
    const watch = await create([CLOSED]);
    expect(watch.status.state).toBe("waiting");
    const mine = async (now: number) =>
      (await alerts(now)).filter((a) => a.watchName === "Alpha Cinemas").map((a) => a.kind);
    expect(await mine(LATER - 1)).toEqual([]);
    expect(await mine(LATER)).toEqual(["shows", "date"]);
    expect(await mine(LATER + 60_000)).toEqual(["shows", "date"]);
  });

  it("edits, pauses, repeats and deletes a watch", async () => {
    const { id, spec } = await create([TODAY]);
    const send = (method: string, action = "", body?: unknown) =>
      demoApi<Watch>(`/watches/${id}${action}`, method, body, NOON);
    expect((await send("PUT", "", { ...spec, name: "Renamed" })).name).toBe("Renamed");
    expect((await send("PATCH", "/enabled", { enabled: false })).status.state).toBe("paused");
    await send("PATCH", "/enabled", { enabled: true });
    const before = (await alerts()).length;
    await send("POST", "/reset");
    expect(await alerts()).toHaveLength(before + 1);
    expect(await send("DELETE")).toBeUndefined();
    await expect(send("GET")).rejects.toThrow("Watch not found");
  });

  it("refuses an invalid watch, resets, and starts afresh the next day", async () => {
    await expect(demoApi("/watches", "POST", emptyDraft(), NOON)).rejects.toThrow(
      "Pick at least one date",
    );
    await create([TODAY]);
    expect(await list()).toHaveLength(3);
    await demoApi("/demo/reset", "POST", undefined, NOON);
    expect(await list()).toHaveLength(2);
    await create([TODAY]);
    expect(await list(NOON + 24 * 60 * 60 * 1000)).toHaveLength(2);
  });

  it("still works when the browser refuses storage", async () => {
    vi.stubGlobal("localStorage", undefined);
    await demoApi("/demo/reset", "POST", undefined, NOON);
    await create([TODAY]);
    expect(await list()).toHaveLength(3);
  });
});
