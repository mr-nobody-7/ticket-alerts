"use client";

// Paste a link, say which shows count, preview, save.
import {
  type Movie,
  type PreviewResult,
  type ResolveResult,
  type Suggestions,
  type Watch,
  WatchSpec,
} from "@ta/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field, TextField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { SAMPLE_LINKS } from "@/lib/demo/showtimes";
import { applyLink, type Draft, emptyDraft, emptyOption, merge } from "@/lib/draft";
import { formatDay } from "@/lib/format";
import { HAS_SERVER } from "@/lib/site";
import { Chips } from "./chips";
import { OptionCard } from "./option-card";
import { PreviewResults } from "./preview-results";

const SELECT =
  "h-10 w-full rounded-lg border border-input bg-background px-2.5 text-base md:text-sm";
const NO_SUGGESTIONS: Suggestions = { languages: [], formats: [], attributes: [] };

export function Editor({ watch }: { watch?: Watch }) {
  const router = useRouter();
  const queries = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() => watch?.spec ?? emptyDraft());
  const [url, setUrl] = useState("");
  const [suggestions, setSuggestions] = useState(NO_SUGGESTIONS);
  const [openDates, setOpenDates] = useState<string[]>([]);
  const [moviesNow, setMoviesNow] = useState<Movie[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [nearby, setNearby] = useState<Draft["theatres"]>([]);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const generic = draft.site === "generic" ? draft.generic : null;

  const resolve = useMutation({
    mutationFn: (link: string) => api<ResolveResult>("/resolve", "POST", { url: link }),
    onSuccess: (link) => {
      setDraft((d) => applyLink(d, link));
      setUrl("");
      if (link.kind === "generic") return;
      setSuggestions((s) => merge(s, link.suggestions));
      setOpenDates(link.dates.filter((d) => d.open).map((d) => d.date));
      if (link.kind === "venue") setMoviesNow(link.moviesNow);
      // Theatres that show the movie can be added with one tap.
      if (link.kind === "movie") setNearby(link.theatres);
    },
  });

  const preview = useMutation({
    mutationFn: (spec: WatchSpec) => api<PreviewResult>("/preview", "POST", spec),
    onSuccess: (result) => setSuggestions((s) => merge(s, result.suggestions)),
  });
  const save = useMutation({
    mutationFn: (spec: WatchSpec) =>
      api(watch ? `/watches/${watch.id}` : "/watches", watch ? "PUT" : "POST", spec),
    onSuccess: async () => {
      await queries.invalidateQueries();
      toast.success("Saved. Checking now.");
      router.push("/watches");
    },
  });

  /** Runs `then` with a valid watch, or shows what is missing. */
  const withValid = (then: (spec: WatchSpec) => void) => {
    const parsed = WatchSpec.safeParse(draft);
    setErrors(parsed.success ? [] : [...new Set(parsed.error.issues.map((i) => i.message))]);
    if (parsed.success) then(parsed.data);
  };

  const theatreChoices = [...draft.theatres];
  for (const t of nearby)
    if (!theatreChoices.some((c) => c.code === t.code)) theatreChoices.push(t);
  const dateChoices = [...new Set([...openDates, ...draft.dates])].sort();
  const movies =
    draft.movie && !moviesNow.some((m) => m.title === draft.movie?.title)
      ? [draft.movie, ...moviesNow]
      : moviesNow;

  return (
    <form
      className="grid min-w-0 gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        withValid((spec) => save.mutate(spec));
      }}
    >
      <Field
        id="link"
        label="Paste a link"
        hint={
          HAS_SERVER
            ? "A BookMyShow movie or theatre page, or any web page to watch for words"
            : "The demo loads no real pages: tap a sample link"
        }
        error={resolve.error?.message}
      >
        <div className="flex gap-2">
          <Input
            id="link"
            type="url"
            value={url}
            placeholder={HAS_SERVER ? "https://in.bookmyshow.com/…" : "https://demo.example/…"}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              if (url) resolve.mutate(url);
            }}
          />
          <Button
            type="button"
            disabled={!url || resolve.isPending}
            onClick={() => resolve.mutate(url)}
          >
            {resolve.isPending ? "Reading…" : "Use"}
          </Button>
        </div>
      </Field>
      {!HAS_SERVER && (
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_LINKS.map((sample) => (
            <Button
              key={sample.url}
              type="button"
              variant="outline"
              size="sm"
              disabled={resolve.isPending}
              onClick={() => resolve.mutate(sample.url)}
            >
              {sample.label}
            </Button>
          ))}
        </div>
      )}

      <TextField
        id="name"
        label="Name"
        value={draft.name}
        maxLength={120}
        onChange={(event) => set({ name: event.target.value })}
      />

      {generic ? (
        <Card>
          <CardContent className="grid gap-4">
            <p className="text-sm break-all">{generic.url}</p>
            {(["anyOf", "allOf", "noneOf"] as const).map((key) => (
              <Chips
                key={key}
                label={
                  { anyOf: "Alert if it says any of", allOf: "And all of", noneOf: "But none of" }[
                    key
                  ]
                }
                values={generic[key]}
                add="Word or phrase"
                onChange={(words) => set({ generic: { ...generic, [key]: words } })}
              />
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => set({ site: "bookmyshow", generic: null })}
            >
              Watch a movie or theatre instead
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {(movies.length > 0 || draft.movie) && (
            <Field id="movie" label="Movie">
              <select
                id="movie"
                className={SELECT}
                value={draft.movie?.title ?? ""}
                onChange={(e) =>
                  set({ movie: movies.find((m) => m.title === e.target.value) ?? null })
                }
              >
                <option value="">Any movie</option>
                {movies.map((m) => (
                  <option key={m.title} value={m.title}>
                    {m.title}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {theatreChoices.length > 0 ? (
            <Chips
              label="Theatres"
              values={draft.theatres.map((t) => t.code)}
              choices={theatreChoices.map((t) => ({ value: t.code, label: t.name }))}
              onChange={(codes) => {
                // Keep removed theatres on offer, so a tap can bring them back.
                setNearby(theatreChoices);
                set({
                  theatres: theatreChoices.filter((t) => codes.includes(t.code)),
                  // An option must not keep pointing at a theatre that was removed.
                  options: draft.options.map((o) => ({
                    ...o,
                    theatres: o.theatres.filter((code) => codes.includes(code)),
                  })),
                });
              }}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Paste a theatre link to limit the watch to that theatre.
            </p>
          )}

          <div className="grid gap-2">
            <Chips
              label="Dates"
              values={draft.dates}
              choices={dateChoices.map((d) => ({ value: d, label: formatDay(d) }))}
              onChange={(dates) => set({ dates: [...dates].sort() })}
            />
            <Field
              id="date"
              label="Add another date"
              hint="Including dates not open for booking yet"
            >
              <Input
                id="date"
                type="date"
                value=""
                onChange={(e) => {
                  const date = e.target.value;
                  if (date && !draft.dates.includes(date))
                    set({ dates: [...draft.dates, date].sort() });
                }}
              />
            </Field>
          </div>

          <h2 className="font-semibold">Which shows count</h2>
          {draft.options.map((option, index) => (
            <OptionCard
              // biome-ignore lint/suspicious/noArrayIndexKey: options have no id and keep their order
              key={index}
              index={index}
              option={option}
              theatres={draft.theatres}
              suggestions={suggestions}
              onChange={(next) =>
                set({ options: draft.options.map((o, i) => (i === index ? next : o)) })
              }
              onRemove={
                draft.options.length > 1
                  ? () => set({ options: draft.options.filter((_, i) => i !== index) })
                  : undefined
              }
            />
          ))}
          {draft.options.length < 8 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => set({ options: [...draft.options, emptyOption()] })}
            >
              <PlusIcon /> Or another combination
            </Button>
          )}

          <Field id="seats" label="Alert when seats are">
            <select
              id="seats"
              className={SELECT}
              value={draft.minAvailability}
              onChange={(e) => set({ minAvailability: Number(e.target.value) as 0 | 1 | 2 | 3 })}
            >
              <option value={1}>Not sold out</option>
              <option value={2}>Filling fast or better</option>
              <option value={3}>Plenty left</option>
              <option value={0}>Listed at all</option>
            </select>
          </Field>
          {(
            [
              ["alertDateOpen", "Tell me when a date opens for booking"],
              ["alertReopen", "Tell me again if a sold-out show frees up"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-3 text-sm">
              <label htmlFor={key}>{label}</label>
              <Switch id={key} checked={draft[key]} onCheckedChange={(on) => set({ [key]: on })} />
            </div>
          ))}
        </>
      )}

      <Field id="interval" label="Check every">
        <select
          id="interval"
          className={SELECT}
          value={draft.interval}
          onChange={(e) => set({ interval: Number(e.target.value) })}
        >
          {[...new Set([60, 120, 300, 900, draft.interval])]
            .sort((a, b) => a - b)
            .map((seconds) => (
              <option key={seconds} value={seconds}>
                {seconds % 60 ? `${seconds} seconds` : `${seconds / 60} min`}
              </option>
            ))}
        </select>
      </Field>

      {(errors.length > 0 || preview.error || save.error) && (
        <ul role="alert" className="text-sm text-destructive">
          {[...errors, preview.error?.message, save.error?.message].filter(Boolean).map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {preview.data && <PreviewResults result={preview.data} />}

      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={preview.isPending}
          onClick={() => withValid((spec) => preview.mutate(spec))}
        >
          {preview.isPending ? "Checking…" : "Preview"}
        </Button>
        <Button type="submit" size="lg" disabled={save.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}
