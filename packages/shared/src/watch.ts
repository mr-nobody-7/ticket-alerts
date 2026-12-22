// The shape of a watch. Web forms and the API validate with this same schema, and it is the only
// guard on the JSONB column, so every rule about a valid watch lives here.
import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must look like 18:30");

const isRealDay = (day: string) => {
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day);
};
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must look like 2026-12-26")
  .refine(isRealDay, "That date does not exist");

// These end up in the address the server fetches, so only plain path characters are allowed.
const pathPart = z
  .string()
  .regex(/^[A-Za-z0-9_-]*$/, "Only letters, numbers, - and _ are allowed here");

const words = z.array(z.string().trim().min(1)).default([]);

export const Theatre = z.object({
  code: pathPart.min(1, "Theatre code is required"),
  name: z.string().trim().min(1, "Theatre name is required"),
  slug: pathPart.default(""),
});

// One language and format of a movie. Each has its own event code and its own page.
export const MovieFormat = z.object({
  eventCode: pathPart.min(1),
  language: z.string().default(""),
  format: z.string().default(""),
});

export const Movie = z.object({
  title: z.string().trim().min(1, "Movie title is required"),
  group: z.string().default(""),
  eventCode: pathPart.default(""),
  slug: pathPart.default(""),
  formats: z.array(MovieFormat).default([]),
});

export const Option = z.object({
  label: z.string().trim().max(120).default(""),
  theatres: words,
  movies: words,
  languages: words,
  formats: words,
  mustHave: words,
  exclude: words,
  timeFrom: time.nullable().default(null),
  timeTo: time.nullable().default(null),
});

export const Generic = z.object({
  url: z.url({ protocol: /^https?$/, error: "Enter a full web address starting with http" }),
  anyOf: words,
  allOf: words,
  noneOf: words,
});

export const WatchSpec = z
  .object({
    name: z.string().trim().min(1, "Give the watch a name").max(120, "Name is too long"),
    site: z.enum(["bookmyshow", "generic"]).default("bookmyshow"),
    city: pathPart.toLowerCase().default("hyderabad"),
    movie: Movie.nullable().default(null),
    theatres: z.array(Theatre).max(15, "Pick at most 15 theatres").default([]),
    dates: z.array(day).max(14, "Pick at most 14 dates").default([]),
    options: z.array(Option).max(8, "Use at most 8 options").default([]),
    minAvailability: z.literal([0, 1, 2, 3]).default(1),
    alertDateOpen: z.boolean().default(true),
    alertReopen: z.boolean().default(true),
    interval: z
      .number()
      .int()
      .min(45, "Check at most every 45 seconds")
      .max(3600, "Check at least once an hour")
      .default(120),
    generic: Generic.nullable().default(null),
  })
  .superRefine((spec, ctx) => {
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });

    if (spec.site === "generic") {
      const g = spec.generic;
      if (!g) fail("generic", "Add the page to watch");
      else if (g.anyOf.length + g.allOf.length + g.noneOf.length === 0)
        fail("generic", "Add at least one word to look for");
      return;
    }
    if (!spec.movie && spec.theatres.length === 0) fail("movie", "Pick a movie or a theatre");
    if (spec.dates.length === 0) fail("dates", "Pick at least one date");
    if (spec.options.length === 0) fail("options", "Add at least one option");
  });

export type Theatre = z.infer<typeof Theatre>;
export type MovieFormat = z.infer<typeof MovieFormat>;
export type Movie = z.infer<typeof Movie>;
export type Option = z.infer<typeof Option>;
export type Generic = z.infer<typeof Generic>;
export type WatchSpec = z.infer<typeof WatchSpec>;
