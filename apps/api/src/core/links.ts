// Turns a pasted BookMyShow link into its parts, and builds page URLs from parts.

export type BmsLink =
  | { kind: "movie"; city: string; slug: string; eventCode: string; date: string | null }
  | { kind: "venue"; city: string; slug: string; code: string; date: string | null };

const isoDate = (code: string) => `${code.slice(0, 4)}-${code.slice(4, 6)}-${code.slice(6)}`;

/** Returns null for anything that is not a BookMyShow movie or theatre link. */
export function parseBmsLink(input: string): BmsLink | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.hostname !== "bookmyshow.com" && !url.hostname.endsWith(".bookmyshow.com")) return null;

  const parts = url.pathname.split("/").filter(Boolean);
  const date = /^\d{8}$/.test(parts.at(-1) ?? "") ? isoDate(parts.pop() as string) : null;

  // /cinemas/<city>/<slug>/buytickets/<CODE>
  if (parts[0] === "cinemas" && parts[3] === "buytickets" && parts.length === 5) {
    const [, city, slug, , code] = parts as [string, string, string, string, string];
    return { kind: "venue", city, slug, code, date };
  }
  // /movies/<city>/<slug>/buytickets/<ET code>, or the info page /movies/<city>/<slug>/<ET code>
  const eventCode = parts.at(-1) ?? "";
  if (
    parts[0] === "movies" &&
    /^ET\d+$/.test(eventCode) &&
    (parts.length === 4 || parts[3] === "buytickets")
  ) {
    return { kind: "movie", city: parts[1] as string, slug: parts[2] as string, eventCode, date };
  }
  return null;
}

const code = (date: string) => date.replaceAll("-", "");

export const venuePageUrl = (
  base: string,
  p: { city: string; slug: string; code: string; date: string },
) => `${base}/cinemas/${p.city}/${p.slug || "theatre"}/buytickets/${p.code}/${code(p.date)}`;

export const moviePageUrl = (
  base: string,
  p: { city: string; slug: string; eventCode: string; date: string },
) => `${base}/movies/${p.city}/${p.slug || "movie"}/buytickets/${p.eventCode}/${code(p.date)}`;
