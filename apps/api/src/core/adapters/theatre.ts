// Theatre page: every movie, format and showtime at one theatre on one date.
import type { PageResult, Show } from "../types.js";
import { clockTime, isoDate, type J, queryData, readState, text } from "./page-data.js";

export function parseTheatrePage(
  html: string,
  page: { url: string; requestedDate: string },
): PageResult {
  const data = queryData(readState(html), "venueShowtimesFunctionalApi", "getShowtimesByVenue");
  const details: J = data.showDetailsTransformed ?? {};
  const servedDate = details.Date ? isoDate(details.Date) : page.requestedDate;

  const dates: Record<string, boolean> = {};
  for (const d of data.ShowDatesArray ?? []) dates[isoDate(d.DateCode)] = !d.isDisabled;

  const shows: Show[] = [];
  for (const event of details.Event ?? []) {
    for (const child of event.ChildEvents ?? []) {
      for (const st of child.ShowTimes ?? []) {
        const date = st.ShowDateCode ? isoDate(st.ShowDateCode) : servedDate;
        shows.push({
          site: "bookmyshow",
          venueCode: text(details.Venues?.VenueCode),
          venueName: text(details.Venues?.VenueName),
          movie: text(event.EventTitle),
          language: text(child.EventLanguage),
          format: text(child.EventDimension),
          attributes: text(st.Attributes),
          screen: text(st.ScreenName),
          date,
          time: clockTime(st.ShowTimeCode),
          timeLabel: text(st.ShowTime),
          avail: Number(st.AvailStatus) || 0,
          eventCode: text(child.EventCode),
          group: text(child.EventGroup) || text(event.EventGroup),
          // Book on the page for the date the show is really on.
          url: page.url.replace(/\d{8}$/, date.replaceAll("-", "")),
        });
      }
    }
  }
  return { requestedDate: page.requestedDate, servedDate, dates, shows };
}
