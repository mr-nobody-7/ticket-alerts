// Movie page: every theatre showing one language and format of a movie on one date.
import type { MovieFormat, Theatre } from "@ta/shared";
import type { PageResult, Show } from "../types.js";
import { clockTime, isoDate, type J, queryData, readState, text } from "./page-data.js";

export type MoviePageResult = PageResult & {
  movie: { title: string; group: string };
  /** Every language and format of the movie, from the format selector. */
  formats: MovieFormat[];
  theatres: Theatre[];
};

/** Collects every object matching `wanted`, however deeply the layout nests it. */
function findAll(value: J, wanted: (v: J) => boolean, found: J[] = []): J[] {
  if (value && typeof value === "object") {
    if (wanted(value)) found.push(value);
    for (const child of Object.values(value)) findAll(child, wanted, found);
  }
  return found;
}

export function parseMoviePage(
  html: string,
  page: { url: string; requestedDate: string },
): MoviePageResult {
  const response = queryData(readState(html), "showtimesFunctionalApi", "fetchPrimaryDynamic");
  const data: J = response.data ?? {};
  const meta: J = response.metadata?.analytics ?? {};
  const servedCode = data.additionalData?.dateCode;
  const servedDate = servedCode ? isoDate(servedCode) : page.requestedDate;

  // Date strip: items with an 8-digit id; a disabled one is not open for booking.
  const dates: Record<string, boolean> = {};
  for (const item of findAll(data.topStickyWidgets, (v) => /^\d{8}$/.test(v.id ?? ""))) {
    dates[isoDate(item.id)] = item.styleId !== "date-disabled";
  }

  const formats: MovieFormat[] = findAll(
    data.bottomSheetData?.["format-selector"],
    (v) => v.cta?.type === "formatSelector",
  ).map((chip) => ({
    eventCode: text(chip.cta.additionalData?.eventCode),
    language: text(chip.cta.additionalData?.language),
    format: text(chip.title),
  }));

  const movie = { title: text(data.header?.title?.text), group: text(meta.event_group) };
  const current = {
    eventCode: text(data.additionalData?.eventCode),
    language: text(meta.language),
    format: text(meta.format),
  };

  const shows: Show[] = [];
  const theatres: Theatre[] = [];
  for (const venue of findAll(data.showtimeWidgets, (v) => v.type === "venue-card")) {
    // The theatre's own page address is in its header link; its slug is needed to load that page.
    const link = findAll(venue.header, (v) => /\/cinemas\//.test(v.href ?? ""))[0]?.href ?? "";
    theatres.push({
      code: text(venue.additionalData?.venueCode),
      name: text(venue.additionalData?.venueName),
      slug: link.match(/\/cinemas\/[^/]+\/([^/]+)\//)?.[1] ?? "",
    });
    for (const section of venue.showtimesSections ?? []) {
      const eventCode = text(section.additionalData?.eventCode) || current.eventCode;
      const variant = formats.find((f) => f.eventCode === eventCode) ?? current;
      for (const showtime of section.showtimes ?? []) {
        const st: J = showtime.additionalData ?? {};
        const date = st.showDateCode ? isoDate(st.showDateCode) : servedDate;
        shows.push({
          site: "bookmyshow",
          venueCode: text(venue.additionalData?.venueCode),
          venueName: text(venue.additionalData?.venueName),
          movie: movie.title,
          language: variant.language,
          format: variant.format,
          attributes: text(st.attributes),
          screen: text(showtime.screenAttr),
          date,
          time: clockTime(st.showTimeCode),
          timeLabel: text(st.showTime),
          avail: Number(st.availStatus) || 0,
          eventCode,
          group: movie.group,
          url: page.url.replace(/\d{8}$/, date.replaceAll("-", "")),
        });
      }
    }
  }
  return { requestedDate: page.requestedDate, servedDate, dates, shows, movie, formats, theatres };
}
