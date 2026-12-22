// The words on an alert.
import type { Show } from "./types.js";

const MAX_LINES = 10;
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const SEATS = ["Sold out", "Almost full", "Filling fast", "Available"];

/** "2026-12-26" -> "26 Dec" */
export const shortDay = (day: string) =>
  `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

const line = (s: Show) =>
  [s.movie, s.venueName, `${shortDay(s.date)} ${s.timeLabel}`, s.format, SEATS[s.avail]]
    .filter(Boolean)
    .join(" · ");

export function showsAlert(watchName: string, shows: Show[]) {
  const ordered = [...shows].sort((a, b) =>
    `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`),
  );
  const lines = ordered.slice(0, MAX_LINES).map(line);
  if (ordered.length > MAX_LINES) lines.push(`and ${ordered.length - MAX_LINES} more`);
  return {
    title: `${shows.length === 1 ? "1 show" : `${shows.length} shows`}: ${watchName}`,
    body: lines.join("\n"),
    url: ordered[0]?.url ?? null,
  };
}

export const dateOpenAlert = (watchName: string, days: string[]) => ({
  title: `Bookings opened: ${watchName}`,
  body: `Booking is now open for ${days.map(shortDay).join(", ")}.`,
});
