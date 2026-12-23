import { describe, expect, it } from "vitest";
import { applyLink, emptyDraft, merge } from "../lib/draft";
import { formatDay, timeAgo } from "../lib/format";

const theatre = { code: "AAAA", name: "Alpha Cinemas", slug: "alpha" };
const none = { languages: [], formats: [], attributes: [] };
const venue = {
  kind: "venue" as const,
  city: "pune",
  theatre,
  moviesNow: [],
  dates: [],
  suggestions: none,
};

describe("filling the editor from a link", () => {
  it("adds a theatre once and names an unnamed watch after it", () => {
    const twice = applyLink(applyLink(emptyDraft(), venue), venue);
    expect(twice.theatres).toEqual([theatre]);
    expect(twice).toMatchObject({ name: "Alpha Cinemas", city: "pune", site: "bookmyshow" });
  });

  it("keeps a name the user typed", () => {
    expect(applyLink({ ...emptyDraft(), name: "Friday" }, venue).name).toBe("Friday");
  });

  it("switches to watching words for any other site, keeping the words", () => {
    const words = { url: "https://a.example/", anyOf: ["open"], allOf: [], noneOf: [] };
    const next = applyLink(
      { ...emptyDraft(), site: "generic", generic: words },
      { kind: "generic", url: "https://b.example/" },
    );
    expect(next.generic).toEqual({ ...words, url: "https://b.example/" });
    expect(next.name).toBe("b.example");
  });

  it("joins suggestions without repeats", () => {
    const hindi = { ...none, languages: ["Hindi"] };
    expect(merge(hindi, hindi).languages).toEqual(["Hindi"]);
  });
});

describe("dates and times", () => {
  it("shows a show date with its weekday", () => {
    expect(formatDay("2026-12-26")).toMatch(/Sat.*26 Dec/);
  });

  it("says how long ago something happened", () => {
    const ago = (seconds: number) => timeAgo(new Date(Date.now() - seconds * 1000).toISOString());
    expect([ago(5), ago(120), ago(7200), ago(172_800)]).toEqual([
      "just now",
      "2 min ago",
      "2 h ago",
      "2 d ago",
    ]);
  });
});
