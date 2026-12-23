"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Credentials, LoginBody } from "@ta/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AuthShell } from "@/components/auth-shell";
import { TextField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const queries = useQueryClient();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const signup = mode === "signup";
  const config = useQuery({
    queryKey: ["auth-config"],
    queryFn: () => api<{ signupOpen: boolean }>("/auth/config"),
  });
  const form = useForm({
    resolver: zodResolver(signup ? Credentials : LoginBody),
    defaultValues: { email: "", password: "" },
  });
  const submit = useMutation({
    mutationFn: (body: Credentials) => api(`/auth/${mode}`, "POST", body),
    onSuccess: () => {
      queries.clear();
      router.replace("/watches");
    },
  });
  const { errors } = form.formState;

  return (
    <AuthShell
      title={signup ? "Create your account" : "Log in"}
      description="Get a phone alert the moment your shows open for booking."
    >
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
          error={errors.email?.message}
          {...form.register("email")}
        />
        <TextField
          id="password"
          label="Password"
          type="password"
          autoComplete={signup ? "new-password" : "current-password"}
          hint={signup ? "At least 8 characters" : undefined}
          error={errors.password?.message}
          {...form.register("password")}
        />
        {submit.error && (
          <p role="alert" className="text-sm text-destructive">
            {submit.error.message}
          </p>
        )}
        <Button type="submit" size="lg" disabled={submit.isPending}>
          {signup ? "Sign up" : "Log in"}
        </Button>
      </form>
      <div className="flex items-center justify-between text-sm">
        <Link href="/forgot" className="text-muted-foreground underline underline-offset-4">
          Forgot password?
        </Link>
        {config.data?.signupOpen && (
          <button
            type="button"
            className="font-medium text-primary underline underline-offset-4"
            onClick={() => {
              setMode(signup ? "login" : "signup");
              form.clearErrors();
              submit.reset();
            }}
          >
            {signup ? "I have an account" : "Create account"}
          </button>
        )}
      </div>
    </AuthShell>
  );
}
