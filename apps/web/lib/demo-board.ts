// The invented showtimes on the landing page, and the small rule that picks among them. The real
// matcher lives in the API; this mirrors only the three choices the page offers.

export type Seats = "available" | "filling" | "soldOut";
export type BoardShow = { time: string; format: "2D" | "Dolby Cinema" | "IMAX 3D"; seats: Seats };

export const BOARD: { theatre: string; shows: BoardShow[] }[] = [
  {
    theatre: "Alpha Cinemas",
    shows: [
      { time: "10:45", format: "2D", seats: "available" },
      { time: "14:10", format: "Dolby Cinema", seats: "available" },
      { time: "18:30", format: "Dolby Cinema", seats: "filling" },
      { time: "22:15", format: "Dolby Cinema", seats: "soldOut" },
    ],
  },
  {
    theatre: "Beta Screens",
    shows: [
      { time: "11:20", format: "2D", seats: "filling" },
      { time: "16:00", format: "IMAX 3D", seats: "available" },
      { time: "19:45", format: "IMAX 3D", seats: "available" },
      { time: "23:05", format: "2D", seats: "available" },
    ],
  },
];

export type Rule = {
  format: "Any format" | BoardShow["format"];
  from: "any time" | "after 6 PM";
  seats: "with seats left" | "even if sold out";
};

export const matches = (show: BoardShow, rule: Rule) =>
  (rule.format === "Any format" || show.format === rule.format) &&
  (rule.from === "any time" || show.time >= "18:00") &&
  (rule.seats === "even if sold out" || show.seats !== "soldOut");

export const matching = (rule: Rule) =>
  BOARD.flatMap(({ theatre, shows }) =>
    shows.filter((show) => matches(show, rule)).map((show) => ({ theatre, ...show })),
  );
