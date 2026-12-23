"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ResetBody } from "@ta/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useForm } from "react-hook-form";
import { AuthShell } from "@/components/auth-shell";
import { TextField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

function ResetForm() {
  const router = useRouter();
  const queries = useQueryClient();
  const token = useSearchParams().get("token") ?? "";
  const form = useForm({
    resolver: zodResolver(ResetBody),
    values: { token, password: "" },
  });
  const submit = useMutation({
    mutationFn: (body: { token: string; password: string }) => api("/auth/reset", "POST", body),
    onSuccess: () => {
      queries.clear();
      router.replace("/watches");
    },
  });
  const { errors } = form.formState;
  const problem = token ? (errors.token?.message ?? submit.error?.message) : null;

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={form.handleSubmit((values) => submit.mutate(values))}
    >
      <TextField
        id="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters"
        error={errors.password?.message}
        {...form.register("password")}
      />
      {(problem || !token) && (
        <p role="alert" className="text-sm text-destructive">
          {problem ?? "This reset link is incomplete. Open the link from the email again."}
        </p>
      )}
      <Button type="submit" size="lg" disabled={!token || submit.isPending}>
        Set password
      </Button>
      <Link href="/forgot" className="text-sm text-muted-foreground underline underline-offset-4">
        Get a new link
      </Link>
    </form>
  );
}

export default function ResetPage() {
  return (
    <AuthShell title="Choose a new password" description="Other devices will be signed out.">
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
