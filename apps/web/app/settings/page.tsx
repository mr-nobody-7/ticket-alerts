"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChangePasswordBody, type Settings } from "@ta/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { DeleteAccount } from "@/components/delete-account";
import { DemoSettings } from "@/components/demo";
import { TextField } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { currentSubscription, disablePush, enablePush, pushSupported } from "@/lib/push";
import { HAS_SERVER } from "@/lib/site";

const onError = (error: Error) => toast.error(error.message);

const randomTopic = () =>
  `ta-${Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("")}`;

function PhoneAlerts({ settings }: { settings: Settings }) {
  const queries = useQueryClient();
  const [topic, setTopic] = useState(settings.ntfyTopic ?? "");
  const save = useMutation({
    mutationFn: () => api("/me/settings", "PUT", { ntfyTopic: topic }),
    onSuccess: () => {
      toast.success("Saved");
      return queries.invalidateQueries({ queryKey: ["settings"] });
    },
    onError,
  });
  const test = useMutation({
    mutationFn: () => api<{ delivered: string }>("/me/test-alert", "POST"),
    onSuccess: ({ delivered }) => toast.success(`Test alert sent by ${delivered}`),
    onError,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Phone alerts (ntfy)</h2>
        </CardTitle>
        <CardDescription>
          Install the free ntfy app, subscribe to your topic and turn on “override Do Not Disturb”.
          Anyone who knows the topic can read it, so use a random one.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <TextField
            id="topic"
            label="Topic"
            value={topic}
            autoCapitalize="none"
            autoComplete="off"
            onChange={(event) => setTopic(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
            <Button type="button" variant="outline" onClick={() => setTopic(randomTopic())}>
              Make a random topic
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={test.isPending}
              onClick={() => test.mutate()}
            >
              Send test alert
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function BrowserAlerts({ settings }: { settings: Settings }) {
  const queries = useQueryClient();
  const [on, setOn] = useState(false);
  const { available, publicKey, devices } = settings.push;
  const usable = available && publicKey !== null && pushSupported();

  useEffect(() => {
    if (pushSupported()) void currentSubscription().then((s) => setOn(Boolean(s)));
  }, []);

  const toggle = useMutation({
    mutationFn: (next: boolean) => (next ? enablePush(publicKey as string) : disablePush()),
    onSuccess: (_data, next) => {
      setOn(next);
      return queries.invalidateQueries({ queryKey: ["settings"] });
    },
    onError,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Browser alerts</h2>
        </CardTitle>
        <CardDescription>
          {!available
            ? "Not set up on this server."
            : usable
              ? `On ${devices} ${devices === 1 ? "device" : "devices"}.`
              : "This browser does not support them. On iPhone, add the app to the home screen first."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-3 text-sm">
        <label htmlFor="push">Alerts on this device</label>
        <Switch
          id="push"
          checked={on}
          disabled={!usable || toggle.isPending}
          onCheckedChange={(next) => toggle.mutate(next)}
        />
      </CardContent>
    </Card>
  );
}

function ChangePassword() {
  const form = useForm({
    resolver: zodResolver(ChangePasswordBody),
    defaultValues: { current: "", next: "" },
  });
  const save = useMutation({
    mutationFn: (body: { current: string; next: string }) =>
      api("/auth/change-password", "POST", body),
    onSuccess: () => {
      form.reset();
      toast.success("Password changed. Other devices were signed out.");
    },
    onError,
  });
  const { errors } = form.formState;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Change password</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3"
          noValidate
          onSubmit={form.handleSubmit((values) => save.mutate(values))}
        >
          <TextField
            id="current"
            label="Current password"
            type="password"
            autoComplete="current-password"
            error={errors.current?.message}
            {...form.register("current")}
          />
          <TextField
            id="next"
            label="New password"
            type="password"
            autoComplete="new-password"
            error={errors.next?.message}
            {...form.register("next")}
          />
          <Button type="submit" className="justify-self-start" disabled={save.isPending}>
            Change password
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function SettingsView() {
  const router = useRouter();
  const queries = useQueryClient();
  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: () => api<Settings>("/me/settings"),
  });
  const logout = useMutation({
    mutationFn: async () => {
      // This device should stop receiving this account's alerts.
      if (pushSupported()) await disablePush().catch(() => {});
      await api("/auth/logout", "POST");
    },
    onSuccess: () => {
      queries.clear();
      router.replace("/login");
    },
    onError,
  });

  if (settings.isPending) return <Skeleton className="h-48" />;
  if (settings.isError) return <p className="text-sm">{settings.error.message}</p>;
  return (
    <>
      <PhoneAlerts settings={settings.data} />
      <BrowserAlerts settings={settings.data} />
      <ChangePassword />
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm text-muted-foreground">{settings.data.email}</p>
        <Button variant="outline" onClick={() => logout.mutate()} disabled={logout.isPending}>
          Log out
        </Button>
      </div>
      <DeleteAccount />
    </>
  );
}

export default function SettingsPage() {
  return <AppShell title="Settings">{HAS_SERVER ? <SettingsView /> : <DemoSettings />}</AppShell>;
}
