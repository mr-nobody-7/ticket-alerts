"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ForgotBody } from "@ta/shared";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { AuthShell } from "@/components/auth-shell";
import { TextField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function ForgotPage() {
  const form = useForm({ resolver: zodResolver(ForgotBody), defaultValues: { email: "" } });
  const submit = useMutation({
    mutationFn: (body: { email: string }) => api("/auth/forgot", "POST", body),
  });

  return (
    <AuthShell title="Reset your password" description="We will email you a link to set a new one.">
      {submit.isSuccess ? (
        <p role="status" className="text-sm">
          If an account exists for that email, a reset link is on its way. It works for 30 minutes.
        </p>
      ) : (
        <form
          className="grid gap-4"
          noValidate
          onSubmit={form.handleSubmit((values) => submit.mutate(values))}
        >
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            error={form.formState.errors.email?.message}
            {...form.register("email")}
          />
          {submit.error && (
            <p role="alert" className="text-sm text-destructive">
              {submit.error.message}
            </p>
          )}
          <Button type="submit" size="lg" disabled={submit.isPending}>
            Send link
          </Button>
        </form>
      )}
      <Link href="/login" className="text-sm text-muted-foreground underline underline-offset-4">
        Back to log in
      </Link>
    </AuthShell>
  );
}
