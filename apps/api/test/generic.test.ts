import { Generic } from "@ta/shared";
import { describe, expect, it } from "vitest";
import { matchGenericPage } from "../src/core/adapters/generic.js";

const html =
  "<style>.sold{}</style><body><h1>Tickets <b>Open</b></h1><script>'closed'</script></body>";
const run = (rule: object) =>
  matchGenericPage(html, Generic.parse({ url: "https://example.com", ...rule }));

describe("matchGenericPage", () => {
  it("looks only at visible text, ignoring case", () => {
    expect(run({ anyOf: ["tickets open"] })).toMatchObject({ matched: true });
    expect(run({ anyOf: ["closed", "sold"] }).matched).toBe(false);
  });

  it("applies all-of and none-of", () => {
    expect(run({ allOf: ["tickets", "open"] }).matched).toBe(true);
    expect(run({ allOf: ["tickets", "soon"] }).matched).toBe(false);
    expect(run({ noneOf: ["soon"] }).matched).toBe(true);
    expect(run({ noneOf: ["OPEN"] }).matched).toBe(false);
  });
});
