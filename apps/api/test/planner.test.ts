import { WatchSpec } from "@ta/shared";
import { describe, expect, it } from "vitest";
import { istDate } from "../src/core/dates.js";
import { planTargets } from "../src/core/planner.js";

const ctx = { base: "https://site.test", today: "2026-12-25" };
const watch = (id: string, extra: object) => ({
  id,
  spec: WatchSpec.parse({ name: id, options: [{}], dates: ["2026-12-26"], ...extra }),
});
const theatres = [
  { code: "AAAA", name: "A" },
  { code: "BBBB", name: "B" },
];
const movie = {
  title: "M",
  eventCode: "ET1",
  formats: [{ eventCode: "ET1" }, { eventCode: "ET2" }],
};
const keys = (watches: Parameters<typeof planTargets>[0]) =>
  planTargets(watches, ctx).map((t) => t.key);

describe("planTargets", () => {
  it("loads one page per theatre per date, even when a movie is set", () => {
    const w = watch("a", { theatres, movie, dates: ["2026-12-26", "2026-12-27"] });
    expect(keys([w])).toHaveLength(4);
    expect(keys([w])[0]).toBe("bms|venue|AAAA|2026-12-26");
  });

  it("loads one page per format per date for a movie alone", () => {
    expect(keys([watch("a", { movie })])).toEqual([
      "bms|movie|hyderabad|ET1|2026-12-26",
      "bms|movie|hyderabad|ET2|2026-12-26",
    ]);
  });

  it("adds formats found later, and keeps cities apart", () => {
    const format = (eventCode: string) => ({ eventCode, language: "", format: "" });
    const movie = { title: "M", slug: "m", eventCode: "ET1", formats: [format("ET1")] };
    const one = watch("a", { theatres: [], movie });
    const two = watch("b", { theatres: [], movie, city: "bengaluru" });
    const discovered = new Map([["ET1", [format("ET1"), format("ET2")]]]);
    expect(planTargets([one, two], { ...ctx, discovered }).map((t) => t.key)).toEqual([
      "bms|movie|hyderabad|ET1|2026-12-26",
      "bms|movie|hyderabad|ET2|2026-12-26",
      "bms|movie|bengaluru|ET1|2026-12-26",
      "bms|movie|bengaluru|ET2|2026-12-26",
    ]);
  });

  it("uses discovered formats when the watch has none", () => {
    const w = watch("a", { movie: { title: "M", eventCode: "ET1" } });
    expect(keys([w])).toEqual(["bms|movie|hyderabad|ET1|2026-12-26"]);
    const discovered = new Map([["ET1", [{ eventCode: "ET9", language: "", format: "" }]]]);
    expect(planTargets([w], { ...ctx, discovered })[0]?.key).toBe(
      "bms|movie|hyderabad|ET9|2026-12-26",
    );
  });

  it("skips past dates", () => {
    expect(keys([watch("a", { theatres, dates: ["2026-12-24"] })])).toEqual([]);
  });

  it("shares a page between watches at the faster interval", () => {
    const one = watch("a", { theatres: [theatres[0]], interval: 300 });
    const two = watch("b", { theatres: [theatres[0]], interval: 60 });
    expect(planTargets([one, two], ctx)).toMatchObject([{ interval: 60, watchIds: ["a", "b"] }]);
  });
});

describe("istDate", () => {
  it("rolls over at midnight in India", () => {
    expect(istDate(new Date("2026-12-25T18:29:00Z"))).toBe("2026-12-25");
    expect(istDate(new Date("2026-12-25T18:30:00Z"))).toBe("2026-12-26");
  });
});
