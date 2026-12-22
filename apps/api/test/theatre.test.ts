import { describe, expect, it } from "vitest";
import { parseTheatrePage } from "../src/core/adapters/theatre.js";
import { ParseError } from "../src/core/types.js";
import { page, theatrePage } from "./fixtures.js";

const url = "https://example.test/cinemas/hyderabad/sample/buytickets/SMPL/20261226";
const movie = {
  title: "The Sample {Movie}",
  eventCode: "ET1",
  language: "English",
  format: "IMAX 3D",
  shows: [{ time: "09:30", avail: 1, attributes: "LASER", screen: "AUDI 2" }],
};

describe("parseTheatrePage", () => {
  it("reads every field of a show", () => {
    const result = parseTheatrePage(theatrePage({ date: "2026-12-26", movies: [movie] }), {
      url,
      requestedDate: "2026-12-26",
    });
    expect(result.shows).toEqual([
      {
        site: "bookmyshow",
        venueCode: "SMPL",
        venueName: "Sample Cinemas: Central",
        movie: "The Sample {Movie}",
        language: "English",
        format: "IMAX 3D",
        attributes: "LASER",
        screen: "AUDI 2",
        date: "2026-12-26",
        time: "09:30",
        timeLabel: "09:30",
        avail: 1,
        eventCode: "ET1",
        group: "EG1",
        url,
      },
    ]);
  });

  it("reports open and closed dates", () => {
    const html = theatrePage({
      date: "2026-12-26",
      dates: { "2026-12-26": true, "2026-12-27": false },
      movies: [],
    });
    expect(parseTheatrePage(html, { url, requestedDate: "2026-12-26" }).dates).toEqual({
      "2026-12-26": true,
      "2026-12-27": false,
    });
  });

  it("dates redirected shows by the day served, not the day asked for", () => {
    const html = theatrePage({ date: "2026-12-26", movies: [movie] });
    const result = parseTheatrePage(html, {
      url: url.replace("20261226", "20261231"),
      requestedDate: "2026-12-31",
    });
    expect(result.servedDate).toBe("2026-12-26");
    expect(result.shows[0]?.date).toBe("2026-12-26");
    expect(result.shows[0]?.url).toBe(url);
  });

  it.each(["<html>Checking your browser</html>", page({}), "window.__INITIAL_STATE__ = {bad"])(
    "throws ParseError for a page without data",
    (html) => {
      expect(() => parseTheatrePage(html, { url, requestedDate: "2026-12-26" })).toThrow(
        ParseError,
      );
    },
  );
});
