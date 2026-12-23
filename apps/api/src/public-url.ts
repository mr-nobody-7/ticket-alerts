// Fetches a user-supplied web page without letting it reach this server or its private network
// (for example the cloud metadata address). Every redirect is checked too.
import { lookup as resolve } from "node:dns";
import { lookup } from "node:dns/promises";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { pipeline, type Readable, type Transform } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { FetchError } from "./fetcher.js";

const blocked = new BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const)
  blocked.addSubnet(address, bits, "ipv4");
for (const [address, bits] of [
  ["::", 127], // unspecified and loopback
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked.addSubnet(address, bits, "ipv6");

export function isPrivateAddress(address: string): boolean {
  // BlockList also checks IPv4-mapped IPv6 addresses against the IPv4 rules.
  return blocked.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");
}

export async function isPrivateHost(hostname: string): Promise<boolean> {
  const host = hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  return addresses.some((a) => isPrivateAddress(a.address));
}

const PRIVATE = "That address is on a private network";

async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new FetchError("Only web addresses can be watched");
  if (await isPrivateHost(url.hostname)) throw new FetchError(PRIVATE);
}

/**
 * The lookup the connection itself uses. Checking the name beforehand is not enough: its DNS
 * record can change between that check and the connection.
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  resolve(hostname, { ...options, all: true }, (error, addresses) => {
    const [first] = addresses ?? [];
    if (error || !first) return callback(error ?? new FetchError("Unknown address"), "", 4);
    if (addresses.some((a) => isPrivateAddress(a.address)))
      return callback(new FetchError(PRIVATE), "", 4);
    if (options.all) callback(null, addresses);
    else callback(null, first.address, first.family);
  });
};

const get = (url: URL, signal: AbortSignal, lookup?: LookupFunction) =>
  new Promise<IncomingMessage>((done, fail) => {
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const headers = { "accept-encoding": "gzip, deflate, br", "user-agent": "ticket-alerts" };
    send(url, { signal, lookup, headers }, done).on("error", fail).end();
  });

function decoded(res: IncomingMessage): Readable {
  const encoding = res.headers["content-encoding"];
  // `pipeline`, unlike `pipe`, passes a timeout or dropped connection on to the reader. Without
  // that a stalled page would never finish, and the worker would keep waiting for it.
  const through = (decoder: Transform) => pipeline(res, decoder, () => {});
  if (encoding === "gzip") return through(createGunzip());
  if (encoding === "deflate") return through(createInflate());
  if (encoding === "br") return through(createBrotliDecompress());
  return res;
}

const MAX_BYTES = 2_000_000;

export async function fetchPublicPage(
  start: string,
  options: { allowPrivate?: boolean; timeoutMs?: number } = {},
): Promise<string> {
  let url = new URL(start);
  const signal = AbortSignal.timeout(options.timeoutMs ?? 20_000);
  for (let hop = 0; hop <= 5; hop++) {
    if (!options.allowPrivate) await assertPublic(url);
    const res = await get(url, signal, options.allowPrivate ? undefined : publicLookup);
    const status = res.statusCode ?? 0;
    const { location } = res.headers;
    if (status >= 300 && status < 400 && location) {
      res.destroy();
      url = new URL(location, url);
      continue;
    }
    if (status < 200 || status >= 300) {
      res.destroy();
      throw new FetchError(`The page answered HTTP ${status}`);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of decoded(res)) {
      chunks.push(chunk);
      size += chunk.length;
      if (size > MAX_BYTES) break;
    }
    res.destroy();
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new FetchError("Too many redirects");
}
