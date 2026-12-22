import { WatchSpec } from "@ta/shared";
import { describe, expect, it } from "vitest";
import { hasSeats, matchShow } from "../src/core/matcher.js";
import type { Show } from "../src/core/types.js";

const show: Show = {
  site: "bookmyshow",
  venueCode: "SMPL",
  venueName: "Sample Cinemas: Central",
  movie: "Sample Movie",
  language: "English",
  format: "DOLBY CINEMA 3D",
  attributes: "DOLBY CINEMA",
  screen: "SCREEN 1",
  date: "2026-12-26",
  time: "19:30",
  timeLabel: "07:30 PM",
  avail: 2,
  eventCode: "ET1",
  group: "EG1",
  url: "u",
};

const spec = (option: object, extra: object = {}) =>
  WatchSpec.parse({
    name: "w",
    theatres: [{ code: "SMPL", name: "Sample" }],
    dates: ["2026-12-26"],
    options: [option],
    ...extra,
  });

const matches = (option: object, extra?: object) => matchShow(show, spec(option, extra)).matched;

describe("matchShow", () => {
  it.each([
    [{ theatres: ["smpl"] }, true],
    [{ theatres: ["sample  CINEMAS"] }, true],
    [{ theatres: ["other"] }, false],
    [{ movies: ["sample movie"] }, true],
    [{ movies: ["another"] }, false],
    [{ languages: ["english"] }, true],
    [{ languages: ["hindi", "ENGLISH"] }, true],
    [{ languages: ["hindi"] }, false],
    [{ formats: ["imax", "dolby cinema"] }, true],
    [{ formats: ["imax"] }, false],
    [{ mustHave: ["dolby", "3d"] }, true],
    [{ mustHave: ["dolby", "imax"] }, false],
    [{ exclude: ["3D"] }, false],
    [{ exclude: ["SAMPLE"] }, false],
    [{ exclude: ["4dx"] }, true],
    [{ timeFrom: "19:30", timeTo: "19:30" }, true],
    [{ timeFrom: "19:31" }, false],
    [{ timeTo: "19:29" }, false],
    [{ timeFrom: "18:00", timeTo: "02:00" }, true],
    [{ timeFrom: "22:00", timeTo: "02:00" }, false],
  ])("option %j -> %s", (option, expected) => {
    expect(matches(option)).toBe(expected);
  });

  it("wraps the window past midnight for early shows", () => {
    const late = { ...show, time: "00:30" };
    expect(matchShow(late, spec({ timeFrom: "22:00", timeTo: "02:00" })).matched).toBe(true);
  });

  it("matches if any option matches, and needs every condition inside one", () => {
    const either = spec({ label: "no", languages: ["hindi"] });
    either.options.push(...spec({ label: "yes", languages: ["english"] }).options);
    expect(matchShow(show, either)).toEqual({ matched: true, option: "yes" });
    expect(matches({ languages: ["english"], formats: ["imax"] })).toBe(false);
  });

  it("compares the movie by group, falling back to the title", () => {
    expect(matches({}, { movie: { title: "Different name", group: "EG1" } })).toBe(true);
    expect(matches({}, { movie: { title: "Sample Movie", group: "EG9" } })).toBe(false);
    expect(matches({}, { movie: { title: "sample" } })).toBe(true);
  });

  it("gives the first failing check as the reason", () => {
    const other = spec({}, { dates: ["2026-12-27"], theatres: [{ code: "ZZZ", name: "z" }] });
    expect(matchShow(show, other)).toEqual({ matched: false, reason: "Not one of your dates" });
  });

  it("applies the seat rule separately", () => {
    expect(hasSeats(show, spec({}))).toBe(true);
    expect(hasSeats(show, spec({}, { minAvailability: 3 }))).toBe(false);
    expect(hasSeats({ ...show, avail: 0 }, spec({}))).toBe(false);
  });
});
