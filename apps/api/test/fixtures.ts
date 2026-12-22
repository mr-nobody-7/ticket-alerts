// Builds pages with the same data shape as the real site, with invented theatres and movies.
// Never commit copies of real pages.

export const page = (state: unknown) =>
  `<html><body><script>window.__INITIAL_STATE__ = ${JSON.stringify(state)};</script></body></html>`;

const code = (date: string) => date.replaceAll("-", "");

export type FixtureShow = { time: string; avail?: number; attributes?: string; screen?: string };
export type FixtureMovie = {
  title: string;
  group?: string;
  eventCode: string;
  language: string;
  format: string;
  shows: FixtureShow[];
};

export function theatrePage(p: {
  venueCode?: string;
  venueName?: string;
  date: string;
  dates?: Record<string, boolean>;
  movies: FixtureMovie[];
}) {
  const dates = p.dates ?? { [p.date]: true };
  return page({
    venueShowtimesFunctionalApi: {
      queries: {
        [`getShowtimesByVenue-${p.venueCode ?? "SMPL"}-${code(p.date)}`]: {
          data: {
            ShowDatesArray: Object.entries(dates).map(([day, open]) => ({
              DateCode: code(day),
              isDisabled: !open,
            })),
            showDetailsTransformed: {
              Date: code(p.date),
              Venues: {
                VenueCode: p.venueCode ?? "SMPL",
                VenueName: p.venueName ?? "Sample Cinemas: Central",
              },
              Event: p.movies.map((m) => ({
                EventTitle: m.title,
                EventGroup: m.group ?? "EG1",
                ChildEvents: [
                  {
                    EventCode: m.eventCode,
                    EventLanguage: m.language,
                    EventDimension: m.format,
                    EventGroup: m.group ?? "EG1",
                    ShowTimes: m.shows.map((s) => ({
                      ShowDateCode: code(p.date),
                      ShowTimeCode: s.time.replace(":", ""),
                      ShowTime: s.time,
                      AvailStatus: String(s.avail ?? 3),
                      Attributes: s.attributes ?? "",
                      ScreenName: s.screen ?? "SCREEN 1",
                    })),
                  },
                ],
              })),
            },
          },
        },
      },
    },
  });
}
