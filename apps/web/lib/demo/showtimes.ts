// The invented films, theatres and showtimes behind the browser demo. No page is ever loaded.
import type { Movie, Show, Theatre } from "@ta/shared";

type Screening = {
  theatre: string;
  event: string;
  time: string;
  /** 3 available, 2 fast filling, 1 almost full, 0 sold out */
  avail: number;
};

export const MOVIES: Movie[] = [
  {
    title: "Starfall",
    group: "EG-STARFALL",
    eventCode: "DEMO1",
    slug: "starfall",
    formats: [
      { eventCode: "DEMO1", language: "English", format: "2D" },
      { eventCode: "DEMO2", language: "English", format: "Dolby Cinema 3D" },
      { eventCode: "DEMO3", language: "Telugu", format: "IMAX 3D" },
    ],
  },
  {
    title: "The Last Monsoon",
    group: "EG-MONSOON",
    eventCode: "DEMO4",
    slug: "the-last-monsoon",
    formats: [
      { eventCode: "DEMO4", language: "Hindi", format: "2D" },
      { eventCode: "DEMO5", language: "Telugu", format: "2D" },
    ],
  },
];

export const THEATRES: Theatre[] = [
  { code: "AAAA", name: "Alpha Cinemas", slug: "alpha-cinemas" },
  { code: "BBBB", name: "Beta Screens", slug: "beta-screens" },
  { code: "CCCC", name: "Gamma Talkies", slug: "gamma-talkies" },
];

const SCREENINGS: Screening[] = [
  { theatre: "AAAA", event: "DEMO1", time: "10:45", avail: 3 },
  { theatre: "AAAA", event: "DEMO2", time: "14:10", avail: 3 },
  { theatre: "AAAA", event: "DEMO2", time: "18:30", avail: 2 },
  { theatre: "AAAA", event: "DEMO2", time: "22:15", avail: 0 },
  { theatre: "AAAA", event: "DEMO4", time: "20:00", avail: 3 },
  { theatre: "BBBB", event: "DEMO1", time: "11:20", avail: 2 },
  { theatre: "BBBB", event: "DEMO3", time: "16:00", avail: 3 },
  { theatre: "BBBB", event: "DEMO3", time: "19:45", avail: 1 },
  { theatre: "BBBB", event: "DEMO5", time: "21:30", avail: 3 },
  { theatre: "CCCC", event: "DEMO1", time: "18:15", avail: 3 },
  { theatre: "CCCC", event: "DEMO4", time: "13:00", avail: 2 },
  { theatre: "CCCC", event: "DEMO5", time: "19:00", avail: 3 },
];

const SITE = "https://demo.example";

/** Links the editor offers, since a visitor has none of their own that would work here. */
export const SAMPLE_LINKS = [
  { label: "Starfall (movie)", url: `${SITE}/movies/starfall/DEMO1` },
  { label: "Alpha Cinemas (theatre)", url: `${SITE}/cinemas/alpha-cinemas/AAAA` },
  { label: "Beta Screens (theatre)", url: `${SITE}/cinemas/beta-screens/BBBB` },
];

export const pageUrl = (kind: "movies" | "cinemas", slug: string, date: string) =>
  `${SITE}/${kind}/${slug}/${date}`;

const label = (time: string) => {
  const hour = Number(time.slice(0, 2));
  const hour12 = String(hour % 12 || 12).padStart(2, "0");
  return `${hour12}:${time.slice(3)} ${hour < 12 ? "AM" : "PM"}`;
};

/** Every show on a date. The same ones each day, so a visitor can learn what to expect. */
export const showsOn = (date: string): Show[] =>
  SCREENINGS.flatMap(({ theatre, event, time, avail }) => {
    const venue = THEATRES.find((t) => t.code === theatre);
    const movie = MOVIES.find((m) => m.formats.some((f) => f.eventCode === event));
    const format = movie?.formats.find((f) => f.eventCode === event);
    if (!venue || !movie || !format) return [];
    return {
      site: "bookmyshow",
      venueCode: venue.code,
      venueName: venue.name,
      movie: movie.title,
      language: format.language,
      format: format.format,
      attributes: "",
      screen: "",
      date,
      time,
      timeLabel: label(time),
      avail,
      eventCode: event,
      group: movie.group,
      url: pageUrl("cinemas", venue.slug, date),
    } satisfies Show;
  });
