"use client";

// One way for a show to match. Everything inside an option must hold; any option is enough.
import type { Option, Suggestions, Theatre } from "@ta/shared";
import { Trash2Icon } from "lucide-react";
import { TextField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { asChoices, Chips } from "./chips";

type Props = {
  option: Option;
  index: number;
  theatres: Theatre[];
  suggestions: Suggestions;
  onChange: (option: Option) => void;
  onRemove?: () => void;
};

export function OptionCard({ option, index, theatres, suggestions, onChange, onRemove }: Props) {
  const set = (patch: Partial<Option>) => onChange({ ...option, ...patch });

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-medium">Option {index + 1}</h3>
          {onRemove && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Remove option"
              onClick={onRemove}
            >
              <Trash2Icon />
            </Button>
          )}
        </div>
        <Chips
          label="Language"
          values={option.languages}
          choices={asChoices(suggestions.languages)}
          add="Any, or type one"
          onChange={(languages) => set({ languages })}
        />
        <Chips
          label="Format (any of)"
          values={option.formats}
          choices={asChoices(suggestions.formats)}
          add="Any, or type one, e.g. IMAX"
          onChange={(formats) => set({ formats })}
        />
        <Chips
          label="Must have (all of)"
          values={option.mustHave}
          choices={asChoices(suggestions.attributes)}
          add="e.g. Dolby Atmos"
          onChange={(mustHave) => set({ mustHave })}
        />
        <Chips
          label="Skip if it has"
          values={option.exclude}
          add="e.g. 3D"
          onChange={(exclude) => set({ exclude })}
        />
        {theatres.length > 1 && (
          <Chips
            label="Only at"
            values={option.theatres}
            choices={theatres.map((t) => ({ value: t.code, label: t.name }))}
            onChange={(codes) => set({ theatres: codes })}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id={`from-${index}`}
            label="From"
            type="time"
            value={option.timeFrom ?? ""}
            onChange={(e) => set({ timeFrom: e.target.value || null })}
          />
          <TextField
            id={`to-${index}`}
            label="Until"
            type="time"
            value={option.timeTo ?? ""}
            onChange={(e) => set({ timeTo: e.target.value || null })}
          />
        </div>
      </CardContent>
    </Card>
  );
}
