import { describe, expect, it } from "vitest";
import { WatchSpec } from "../src/index.js";

const valid = {
  name: "Opening weekend",
  theatres: [{ code: "ABCD", name: "Sample Cinemas" }],
  dates: ["2026-12-26"],
  options: [{ formats: ["IMAX"] }],
};

const messages = (input: unknown) =>
  WatchSpec.safeParse(input).error?.issues.map((i) => i.message) ?? [];

describe("WatchSpec", () => {
  it("fills defaults", () => {
    const spec = WatchSpec.parse(valid);
    expect(spec).toMatchObject({
      site: "bookmyshow",
      city: "hyderabad",
      movie: null,
      minAvailability: 1,
      alertDateOpen: true,
      interval: 120,
    });
    expect(spec.options[0]).toMatchObject({ languages: [], timeFrom: null });
  });

  it.each([
    [{ name: " " }, "Give the watch a name"],
    [{ theatres: [] }, "Pick a movie or a theatre"],
    [{ dates: [] }, "Pick at least one date"],
    [{ dates: ["2026-02-30"] }, "That date does not exist"],
    [{ options: [] }, "Add at least one option"],
    [{ options: [{ timeFrom: "25:00" }] }, "Time must look like 18:30"],
    [{ interval: 10 }, "Check at most every 45 seconds"],
  ])("rejects %j with a readable message", (change, message) => {
    expect(messages({ ...valid, ...change })).toContain(message);
  });

  it("needs words and a web address for a generic page", () => {
    const generic = { url: "https://example.com", anyOf: [] };
    expect(messages({ name: "x", site: "generic", generic })).toContain(
      "Add at least one word to look for",
    );
    expect(
      messages({ name: "x", site: "generic", generic: { url: "javascript:1", anyOf: ["a"] } }),
    ).toContain("Enter a full web address starting with http");
    expect(
      WatchSpec.safeParse({ name: "x", site: "generic", generic: { ...generic, anyOf: ["a"] } })
        .success,
    ).toBe(true);
  });
});

it("refuses path tricks in values that become part of a fetched address", () => {
  const bad = { ...valid, theatres: [{ code: "../admin", name: "x" }] };
  expect(messages(bad)).toContain("Only letters, numbers, - and _ are allowed here");
});
