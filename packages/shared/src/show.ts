// One showtime, whichever kind of page it came from.

export type Show = {
  site: "bookmyshow";
  venueCode: string;
  venueName: string;
  movie: string;
  language: string;
  format: string;
  attributes: string;
  screen: string;
  /** "YYYY-MM-DD" in IST, always taken from the data: a closed date serves another day. */
  date: string;
  /** "HH:MM", 24 hour */
  time: string;
  timeLabel: string;
  /** 3 available, 2 fast filling, 1 almost full, 0 sold out */
  avail: number;
  eventCode: string;
  /** Ties all languages and formats of one movie together. */
  group: string;
  url: string;
};
