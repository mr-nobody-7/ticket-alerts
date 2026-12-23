import type { Show } from "./show.js";

/** Identifies one show across loads. The event code already stands for movie, language and format. */
export const showKey = (s: Show) =>
  [s.site, s.venueCode, s.eventCode, s.date.replaceAll("-", ""), s.time].join("|");
