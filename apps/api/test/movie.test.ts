import { describe, expect, it } from "vitest";
import { parseMoviePage } from "../src/core/adapters/movie.js";
import { ParseError } from "../src/core/types.js";
import { moviePage, page } from "./fixtures.js";

const url = "https://example.test/movies/hyderabad/sample/buytickets/ET2/20261226";
const html = moviePage({
  title: "Sample Movie",
  date: "2026-12-26",
  dates: { "2026-12-26": true, "2026-12-30": false },
  eventCode: "ET2",
  formats: [
    { eventCode: "ET1", language: "Hindi", format: "2D" },
    { eventCode: "ET2", language: "English", format: "IMAX 3D" },
  ],
  venues: [
    { code: "AAAA", name: "First Cinemas", shows: [{ time: "09:30", avail: 0 }] },
    { code: "BBBB", name: "Second Cinemas", shows: [{ time: "21:00", attributes: "ATMOS" }] },
  ],
});

describe("parseMoviePage", () => {
  const result = parseMoviePage(html, { url, requestedDate: "2026-12-26" });

  it("reads shows across theatres", () => {
    expect(result.shows).toHaveLength(2);
    expect(result.shows[1]).toMatchObject({
      venueCode: "BBBB",
      venueName: "Second Cinemas",
      movie: "Sample Movie",
      language: "English",
      format: "IMAX 3D",
      attributes: "ATMOS",
      time: "21:00",
      avail: 3,
      eventCode: "ET2",
      group: "EG1",
      url,
    });
  });

  it("reads the date strip and the other formats", () => {
    expect(result.dates).toEqual({ "2026-12-26": true, "2026-12-30": false });
    expect(result.formats.map((f) => f.eventCode)).toEqual(["ET1", "ET2"]);
    expect(result.movie).toEqual({ title: "Sample Movie", group: "EG1" });
  });

  it("throws ParseError when the data is missing", () => {
    expect(() => parseMoviePage(page({}), { url, requestedDate: "2026-12-26" })).toThrow(
      ParseError,
    );
  });
});
