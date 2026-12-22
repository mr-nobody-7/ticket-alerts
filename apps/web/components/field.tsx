// A labelled control with its hint and error message, so every form reads the same.
import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = { label: string; hint?: string; error?: string; id: string; children?: ReactNode };

export function Field({ label, hint, error, id, children }: Props) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  ...input
}: Omit<Props, "children"> & ComponentProps<typeof Input>) {
  return (
    <Field label={label} hint={hint} error={error} id={input.id as string}>
      <Input {...input} aria-invalid={Boolean(error)} />
    </Field>
  );
}
