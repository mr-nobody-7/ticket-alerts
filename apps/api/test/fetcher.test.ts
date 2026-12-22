import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFetcher, FetchError } from "../src/fetcher.js";

let open = 0;
let peak = 0;
const server = createServer((req, res) => {
  peak = Math.max(peak, ++open);
  setTimeout(() => {
    open--;
    res.statusCode = Number(req.url?.slice(1)) || 200;
    res.end("hello");
  }, 20);
});
let base = "";

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());

describe.each(["fetch", "impit"] as const)("createFetcher (%s)", (mode) => {
  it("returns the page and runs at most two at once", async () => {
    peak = 0;
    const get = createFetcher({ mode });
    const pages = await Promise.all([1, 2, 3, 4, 5].map(() => get(`${base}/200`)));
    expect(pages).toEqual(Array(5).fill("hello"));
    expect(peak).toBe(2);
  });

  it.each([
    [403, "Blocked"],
    [500, "HTTP 500"],
  ])("fails on %i and frees the slot", async (status, message) => {
    const get = createFetcher({ mode, parallel: 1 });
    await expect(get(`${base}/${status}`)).rejects.toThrow(FetchError);
    await expect(get(`${base}/${status}`)).rejects.toThrow(message);
    await expect(get(`${base}/200`)).resolves.toBe("hello");
  });
});
