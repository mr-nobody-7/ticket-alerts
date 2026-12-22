import { describe, expect, it } from "vitest";
import { moviePageUrl, parseBmsLink, venuePageUrl } from "../src/core/links.js";

const host = "https://in.bookmyshow.com";

describe("parseBmsLink", () => {
  it.each(["", "/20261226", "/20261226?utm=share", "?utm=share"])(
    "reads a theatre link ending in %j",
    (end) => {
      expect(parseBmsLink(`${host}/cinemas/hyderabad/sample/buytickets/SMPL${end}`)).toEqual({
        kind: "venue",
        city: "hyderabad",
        slug: "sample",
        code: "SMPL",
        date: end.startsWith("/") ? "2026-12-26" : null,
      });
    },
  );

  it.each(["buytickets/ET123", "buytickets/ET123/20261226?x=1", "ET123"])(
    "reads a movie link %j",
    (end) => {
      expect(parseBmsLink(`${host}/movies/hyderabad/sample-movie/${end}`)).toMatchObject({
        kind: "movie",
        slug: "sample-movie",
        eventCode: "ET123",
      });
    },
  );

  it.each([
    "not a link",
    "https://example.com/cinemas/hyderabad/a/buytickets/B",
    "https://evilbookmyshow.com/movies/hyderabad/a/buytickets/ET1",
    `${host}/explore/movies-hyderabad`,
  ])("rejects %j", (input) => {
    expect(parseBmsLink(input)).toBeNull();
  });

  it("builds page links that parse back", () => {
    const venue = { city: "hyderabad", slug: "s", code: "SMPL", date: "2026-12-26" };
    expect(parseBmsLink(venuePageUrl(host, venue))).toMatchObject(venue);
    const movie = { city: "hyderabad", slug: "m", eventCode: "ET1", date: "2026-12-26" };
    expect(parseBmsLink(moviePageUrl(host, movie))).toMatchObject(movie);
  });
});
