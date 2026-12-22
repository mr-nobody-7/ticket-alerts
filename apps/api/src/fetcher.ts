// The only code that reaches the internet for pages. BookMyShow's firewall rejects plain Node
// clients, so pages are fetched with impit, which presents Chrome's TLS fingerprint.
import { Impit } from "impit";

export class FetchError extends Error {
  override name = "FetchError";
}

export type FetchPage = (url: string) => Promise<string>;

export function createFetcher(options: {
  /** "fetch" is for the fake site in tests. */
  mode: "impit" | "fetch";
  parallel?: number;
  timeoutMs?: number;
}): FetchPage {
  const { mode, parallel = 2, timeoutMs = 20_000 } = options;
  const impit = mode === "impit" ? new Impit({ browser: "chrome", timeout: timeoutMs }) : null;
  const headers = { "accept-language": "en-IN,en;q=0.9" };

  let running = 0;
  const waiting: (() => void)[] = [];

  return async (url) => {
    // Re-check after waking: a new caller may have taken the free slot first.
    while (running >= parallel) await new Promise<void>((resolve) => waiting.push(resolve));
    running++;
    try {
      const res = impit
        ? await impit.fetch(url, { headers })
        : await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 403 || res.status === 429)
        throw new FetchError(`Blocked by the site (HTTP ${res.status})`);
      if (!res.ok) throw new FetchError(`The page answered HTTP ${res.status}`);
      return await res.text();
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
}
