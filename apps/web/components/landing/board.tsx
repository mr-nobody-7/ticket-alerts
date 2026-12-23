"use client";

// Try the idea before installing anything: change the rule and see which shows would ring.
import { BellRingIcon } from "lucide-react";
import { useState } from "react";
import { BOARD, matches, matching, type Rule, type Seats } from "@/lib/demo-board";
import { cn } from "@/lib/utils";

const CHOICES = {
  format: ["Any format", "Dolby Cinema", "IMAX 3D", "2D"],
  from: ["any time", "after 6 PM"],
  seats: ["with seats left", "even if sold out"],
} as const;

const SEATS: Record<Seats, { label: string; className: string }> = {
  available: { label: "Available", className: "text-[#5fe0a0]" },
  filling: { label: "Filling fast", className: "text-[#ffc457]" },
  soldOut: { label: "Sold out", className: "text-[#a9a3c9]" },
};

function Choice({
  name,
  legend,
  rule,
  onChange,
}: {
  name: keyof Rule;
  legend: string;
  rule: Rule;
  onChange: (rule: Rule) => void;
}) {
  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">{legend}</legend>
      {CHOICES[name].map((value) => (
        <label
          key={value}
          className="cursor-pointer rounded-full border border-white/25 px-3.5 py-1.5 text-sm has-checked:border-[#ff6a4d] has-checked:bg-[#ff6a4d] has-checked:text-[#1c1440] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-white"
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={rule[name] === value}
            onChange={() => onChange({ ...rule, [name]: value })}
          />
          {value}
        </label>
      ))}
    </fieldset>
  );
}

export function Board() {
  const [rule, setRule] = useState<Rule>({
    format: "Dolby Cinema",
    from: "any time",
    seats: "with seats left",
  });
  const found = matching(rule);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="grid gap-6">
        <div className="grid gap-3">
          <p className="font-medium">Ring me for</p>
          <Choice name="format" legend="Format" rule={rule} onChange={setRule} />
          <Choice name="from" legend="Time" rule={rule} onChange={setRule} />
          <Choice name="seats" legend="Seats" rule={rule} onChange={setRule} />
        </div>

        <ul className="grid gap-5 border-t border-white/15 pt-5">
          {BOARD.map(({ theatre, shows }) => (
            <li key={theatre} className="grid gap-2">
              <p className="text-sm text-[#cbc5ee]">{theatre}</p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {shows.map((show) => {
                  const lit = matches(show, rule);
                  return (
                    <li
                      key={show.time}
                      data-match={lit}
                      className={cn(
                        "rounded-md border px-3 py-2 transition-colors",
                        lit ? "border-[#ff6a4d] bg-white/10" : "border-white/10 text-white/55",
                      )}
                    >
                      <p className="font-(family-name:--font-display) text-2xl font-semibold tabular-nums">
                        {show.time}
                      </p>
                      <p className="text-xs">{show.format}</p>
                      <p className={cn("text-xs", lit && SEATS[show.seats].className)}>
                        {SEATS[show.seats].label}
                      </p>
                      {lit && <span className="sr-only">Matches your rule</span>}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </div>

      <div
        aria-live="polite"
        className="rounded-2xl bg-white p-4 text-[#1c1440] shadow-2xl shadow-black/40 max-lg:sticky max-lg:bottom-3 lg:sticky lg:top-6"
      >
        <p className="flex items-center gap-2 text-sm font-semibold">
          <BellRingIcon className="size-4 text-[#d9431f]" aria-hidden />
          {found.length === 0
            ? "Nothing to ring about"
            : `${found.length === 1 ? "1 show" : `${found.length} shows`}: Starfall`}
        </p>
        <ul className="mt-2 grid gap-1 text-sm">
          {found.slice(0, 3).map((show) => (
            <li key={`${show.theatre}${show.time}`}>
              {show.theatre}, {show.time}, {show.format}
            </li>
          ))}
          {found.length > 3 && <li>and {found.length - 3} more</li>}
          {found.length === 0 && <li>Your phone stays quiet until a show fits.</li>}
        </ul>
        {found.length > 0 && (
          <p
            aria-hidden
            className="mt-3 rounded-lg bg-[#5b3df5] py-2 text-center text-sm font-medium text-white"
          >
            Book now
          </p>
        )}
      </div>
    </div>
  );
}
