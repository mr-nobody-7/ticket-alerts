"use client";

// Pick any number of words: tap a suggestion, or type your own.
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Choice = { value: string; label: string };

type Props = {
  label: string;
  values: string[];
  choices?: Choice[];
  /** Placeholder for typing a value that is not suggested. Leave out to allow choices only. */
  add?: string;
  onChange: (values: string[]) => void;
};

export const asChoices = (values: string[]): Choice[] =>
  values.map((v) => ({ value: v, label: v }));

export function Chips({ label, values, choices = [], add, onChange }: Props) {
  const [text, setText] = useState("");
  const known = new Set(choices.map((c) => c.value));
  const all = [...choices, ...asChoices(values.filter((v) => !known.has(v)))];

  const commit = () => {
    const value = text.trim();
    if (value && !values.includes(value)) onChange([...values, value]);
    setText("");
  };

  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      {all.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {all.map((choice) => {
            const on = values.includes(choice.value);
            return (
              <Button
                key={choice.value}
                type="button"
                size="sm"
                variant={on ? "default" : "outline"}
                aria-pressed={on}
                className="h-auto min-h-9 max-w-full whitespace-normal py-1"
                onClick={() =>
                  onChange(
                    on ? values.filter((v) => v !== choice.value) : [...values, choice.value],
                  )
                }
              >
                {choice.label}
                {on && !known.has(choice.value) && <XIcon />}
              </Button>
            );
          })}
        </div>
      )}
      {add && (
        <div className="flex gap-2">
          <Input
            aria-label={`${label}: ${add}`}
            placeholder={add}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              commit();
            }}
          />
          <Button type="button" variant="outline" size="icon" aria-label="Add" onClick={commit}>
            <PlusIcon />
          </Button>
        </div>
      )}
    </fieldset>
  );
}
