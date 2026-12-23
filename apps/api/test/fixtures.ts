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

export function moviePage(p: {
  title: string;
  group?: string;
  date: string;
  dates?: Record<string, boolean>;
  eventCode: string;
  formats: { eventCode: string; language: string; format: string }[];
  venues: { code: string; name: string; slug?: string; shows: FixtureShow[] }[];
}) {
  const current = p.formats.find((f) => f.eventCode === p.eventCode);
  return page({
    showtimesFunctionalApi: {
      queries: {
        [`fetchPrimaryDynamic-${p.eventCode}---${code(p.date)}-HYD-`]: {
          data: {
            metadata: {
              analytics: {
                event_group: p.group ?? "EG1",
                language: current?.language,
                format: current?.format,
              },
            },
            data: {
              header: { title: { text: p.title } },
              additionalData: { dateCode: code(p.date), eventCode: p.eventCode },
              topStickyWidgets: [
                {
                  type: "horizontal-block-list",
                  data: Object.entries(p.dates ?? { [p.date]: true }).map(([day, open]) => ({
                    id: code(day),
                    styleId: open ? "date-default" : "date-disabled",
                  })),
                },
              ],
              bottomSheetData: {
                "format-selector": {
                  widgets: [
                    {
                      data: p.formats.map((f) => ({
                        title: f.format,
                        cta: {
                          type: "formatSelector",
                          additionalData: { eventCode: f.eventCode, language: f.language },
                        },
                      })),
                    },
                  ],
                },
              },
              showtimeWidgets: [
                {
                  type: "groupList",
                  data: [
                    {
                      type: "venueGroup",
                      data: p.venues.map((v) => ({
                        type: "venue-card",
                        additionalData: { venueCode: v.code, venueName: v.name },
                        // The real card's header links to the theatre's own page.
                        header: v.slug
                          ? [{ href: `/cinemas/hyderabad/${v.slug}/buytickets/${v.code}` }]
                          : undefined,
                        showtimesSections: [
                          {
                            additionalData: { eventCode: p.eventCode },
                            showtimes: v.shows.map((s) => ({
                              screenAttr: s.screen ?? "",
                              additionalData: {
                                showDateCode: code(p.date),
                                showTimeCode: s.time.replace(":", ""),
                                showTime: s.time,
                                availStatus: String(s.avail ?? 3),
                                attributes: s.attributes ?? "",
                              },
                            })),
                          },
                        ],
                      })),
                    },
                  ],
                },
              ],
            },
          },
        },
      },
    },
  });
}
