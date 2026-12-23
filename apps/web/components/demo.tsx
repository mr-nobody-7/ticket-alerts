"use client";

// What the public demo adds around the real screens: a notice, alerts shown on the page instead of
// on a phone, and a settings page without accounts.
import type { AlertItem } from "@ta/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { REPO } from "@/lib/site";

// Outside the component, which is mounted again on every screen. Null until the first answer:
// alerts that were already there are not news.
let known: Set<string> | null = null;

export function DemoNotice() {
  const queries = useQueryClient();
  const alerts = useQuery({
    queryKey: ["demo-alerts"],
    queryFn: () => api<AlertItem[]>("/me/alerts"),
    refetchInterval: 2000,
  });
  useEffect(() => {
    if (!alerts.data) return;
    const fresh = known ? alerts.data.filter((a) => !known?.has(a.id)) : [];
    known = new Set(alerts.data.map((a) => a.id));
    if (fresh.length === 0) return;
    for (const alert of fresh.reverse())
      toast(alert.title, {
        description: <span className="whitespace-pre-line">{alert.body}</span>,
        duration: 12_000,
        closeButton: true,
      });
    void queries.invalidateQueries({ queryKey: ["watches"] });
    void queries.invalidateQueries({ queryKey: ["alerts"] });
  }, [alerts.data, queries]);

  return (
    <aside className="mt-3 rounded-lg bg-secondary px-3 py-2 text-sm text-secondary-foreground">
      This is a demo with made-up films and showtimes. A date that is still closed opens about 20
      seconds after you watch it, and the alert appears here instead of on a phone.
    </aside>
  );
}

export function DemoSettings() {
  const router = useRouter();
  const queries = useQueryClient();
  const onError = (error: Error) => toast.error(error.message);
  const test = useMutation({
    mutationFn: () => api("/me/test-alert", "POST"),
    onSuccess: () => queries.invalidateQueries({ queryKey: ["demo-alerts"] }),
    onError,
  });
  const reset = useMutation({
    mutationFn: () => api("/demo/reset", "POST"),
    onSuccess: async () => {
      known = null;
      await queries.invalidateQueries();
      toast.success("Demo reset");
      router.push("/watches");
    },
    onError,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>About this demo</h2>
        </CardTitle>
        <CardDescription>
          The screens and the matching rules are the real ones. Your watches are kept in this
          browser only and start afresh each day. An installed copy adds accounts, a database, a
          background checker and phone alerts through ntfy, which you would set up here.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button disabled={test.isPending} onClick={() => test.mutate()}>
          Send test alert
        </Button>
        <Button variant="outline" disabled={reset.isPending} onClick={() => reset.mutate()}>
          Reset demo
        </Button>
        <Button variant="outline" asChild>
          <a href={REPO}>Read the code</a>
        </Button>
      </CardContent>
    </Card>
  );
}
