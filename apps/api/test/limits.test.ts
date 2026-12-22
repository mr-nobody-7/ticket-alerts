import { describe, expect, it } from "vitest";
import { visibleText } from "../src/core/adapters/generic.js";
import { createBudget } from "../src/core/budget.js";
import { fetchPublicPage, isPrivateAddress } from "../src/public-url.js";

describe("createBudget", () => {
  it("allows only so many loads in any minute", () => {
    let now = 0;
    const budget = createBudget(2, () => now);
    expect([budget.tryTake(), budget.tryTake(), budget.tryTake()]).toEqual([true, true, false]);
    expect(budget.waitMs()).toBe(60_000);
    now = 60_000;
    expect(budget.tryTake()).toBe(true);
  });
});

describe("private addresses", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "192.168.1.1",
    "172.20.0.1",
    "169.254.169.254",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
  ])("treats %s as private", (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(["93.184.216.34", "8.8.8.8", "2606:4700::1111"])("allows %s", (address) => {
    expect(isPrivateAddress(address)).toBe(false);
  });

  it.each(["http://127.0.0.1/", "http://[::1]/", "http://localhost/", "ftp://example.com/"])(
    "refuses to fetch %s",
    async (url) => {
      await expect(fetchPublicPage(url)).rejects.toThrow(/private network|web addresses/);
    },
  );
});

describe("visibleText", () => {
  it("strips a hostile page quickly", () => {
    const started = Date.now();
    for (const piece of ["<", "<script ", "<!--"]) visibleText(piece.repeat(200_000));
    expect(Date.now() - started).toBeLessThan(2000);
    expect(visibleText("a<script>x</script>b<!-- c -->d<p>e</p>")).toBe("a b d e");
  });
});
