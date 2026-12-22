// Manual live check: loads one theatre page and prints its shows.
// pnpm --filter api show-theatre <theatre link ending in a date>
import { parseTheatrePage } from "../src/core/adapters/theatre.js";
import { parseBmsLink } from "../src/core/links.js";
import { createFetcher } from "../src/fetcher.js";

const url = process.argv[2] ?? "";
const link = parseBmsLink(url);
if (link?.kind !== "venue" || !link.date) {
  console.error("Give a theatre link that ends in a date (YYYYMMDD).");
  process.exit(1);
}
const html = await createFetcher({ mode: "impit" })(url);
const page = parseTheatrePage(html, { url, requestedDate: link.date });
console.log(`Asked for ${page.requestedDate}, served ${page.servedDate}`);
console.table(
  page.shows.map(({ movie, language, format, time, avail }) => ({
    movie,
    language,
    format,
    time,
    avail,
  })),
);
