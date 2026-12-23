// Reads the data BookMyShow embeds in each page. Parsing this JSON instead of the HTML gives exact
// codes and dates, and survives visual redesigns.
import { ParseError } from "../types.js";

// The site's JSON is untyped. `J` marks it, and it never leaves the adapters.
// biome-ignore lint/suspicious/noExplicitAny: third-party data with no schema
export type J = any;

const MARKER = "window.__INITIAL_STATE__";

/** Finds the object assigned to the marker by matching braces, skipping braces inside strings. */
export function readState(html: string): J {
  const marker = html.indexOf(MARKER);
  const start = marker < 0 ? -1 : html.indexOf("{", marker);
  if (start >= 0) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < html.length; i++) {
      const c = html[i];
      if (inString) {
        if (c === "\\") i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          break;
        }
      }
    }
  }
  throw new ParseError("No show data on the page: bot-check page or layout change");
}

/** The API response stored in the page under a query whose name starts with `prefix`. */
export function queryData(state: J, api: string, prefix: string): J {
  const queries = state?.[api]?.queries ?? {};
  const key = Object.keys(queries).find((k) => k.startsWith(prefix));
  const data = key ? queries[key]?.data : undefined;
  if (!data) throw new ParseError(`Show data is missing "${prefix}": layout change`);
  return data;
}

/** "20261226" -> "2026-12-26" */
export const isoDate = (code: string) =>
  `${code.slice(0, 4)}-${code.slice(4, 6)}-${code.slice(6, 8)}`;

/** "0930" -> "09:30" */
export const clockTime = (code: string) => `${code.slice(0, 2)}:${code.slice(2, 4)}`;

export const text = (value: J): string => (typeof value === "string" ? value.trim() : "");
