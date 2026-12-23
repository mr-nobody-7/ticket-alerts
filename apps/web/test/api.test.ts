import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";

const assign = vi.fn();
let calls: string[] = [];

/** Answers each request with the next status listed for its path, then with 200. */
function server(answers: Record<string, number[]>) {
  vi.stubGlobal("fetch", async (url: string, init?: { method?: string }) => {
    calls.push(`${init?.method ?? "GET"} ${url}`);
    const status = answers[url]?.shift() ?? 200;
    return new Response(JSON.stringify(status < 400 ? { ok: true } : { error: "No" }), { status });
  });
}

beforeEach(() => {
  calls = [];
  assign.mockClear();
  vi.stubGlobal("window", { location: { pathname: "/watches", assign } });
  vi.stubGlobal("navigator", {});
});
afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("refreshes an expired session once and repeats the request", async () => {
    server({ "/api/watches": [401], "/api/auth/me": [401] });
    await expect(api("/watches")).resolves.toEqual({ ok: true });
    expect(calls).toEqual([
      "GET /api/watches",
      "GET /api/auth/me",
      "POST /api/auth/refresh",
      "GET /api/watches",
    ]);
  });

  it("shares one refresh between requests that expire together", async () => {
    server({ "/api/watches": [401], "/api/me/alerts": [401], "/api/auth/me": [401] });
    await Promise.all([api("/watches"), api("/me/alerts")]);
    expect(calls.filter((c) => c === "POST /api/auth/refresh")).toHaveLength(1);
  });

  it("sends a signed-out visitor to the login page", async () => {
    server({ "/api/watches": [401], "/api/auth/me": [401], "/api/auth/refresh": [401] });
    await expect(api("/watches")).rejects.toThrow("No");
    expect(assign).toHaveBeenCalledWith("/login");
  });

  it("does not refresh or redirect when a login is simply wrong", async () => {
    server({ "/api/auth/login": [401] });
    await expect(api("/auth/login", "POST", {})).rejects.toThrow("No");
    expect(calls).toEqual(["POST /api/auth/login"]);
  });

  it("explains a server that cannot be reached", async () => {
    vi.stubGlobal("fetch", async () => new Response("Bad gateway", { status: 502 }));
    await expect(api("/watches")).rejects.toThrow("Could not reach the server");
  });
});
