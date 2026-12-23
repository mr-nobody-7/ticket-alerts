import { describe, expect, it } from "vitest";
import { matching, type Rule } from "../lib/demo-board";

const any: Rule = { format: "Any format", from: "any time", seats: "with seats left" };

describe("the landing page's board", () => {
  it("leaves sold-out shows out unless asked for", () => {
    expect(matching(any)).toHaveLength(7);
    expect(matching({ ...any, seats: "even if sold out" })).toHaveLength(8);
  });

  it("applies format and time together", () => {
    const rule: Rule = { ...any, format: "Dolby Cinema", from: "after 6 PM" };
    expect(matching(rule).map((s) => `${s.theatre} ${s.time}`)).toEqual(["Alpha Cinemas 18:30"]);
  });
});
