// Fetches a user-supplied web page without letting it reach this server or its private network
// (for example the cloud metadata address). Every redirect is checked too.
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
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

async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new FetchError("Only web addresses can be watched");
  if (await isPrivateHost(url.hostname))
    throw new FetchError("That address is on a private network");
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
    const res = await fetch(url, { redirect: "manual", signal });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    if (!res.ok) throw new FetchError(`The page answered HTTP ${res.status}`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body ?? []) {
      chunks.push(chunk);
      size += chunk.length;
      if (size > MAX_BYTES) break;
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new FetchError("Too many redirects");
}
