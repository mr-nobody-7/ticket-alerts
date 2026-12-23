"use client";

// Past alerts, and whether each watched page is loading.
import type { AlertItem, PageHealth } from "@ta/shared";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { formatDay, timeAgo } from "@/lib/format";
import { HAS_SERVER } from "@/lib/site";

const Note = ({ children }: { children: string }) => (
  <p className="text-sm text-muted-foreground">{children}</p>
);

function Alerts() {
  const alerts = useQuery({
    queryKey: ["alerts"],
    queryFn: () => api<AlertItem[]>("/me/alerts"),
    refetchInterval: 15_000,
  });
  if (alerts.isPending) return <Skeleton className="h-24" />;
  if (alerts.isError) return <Note>{alerts.error.message}</Note>;
  if (alerts.data.length === 0) return <Note>No alerts yet.</Note>;
  return alerts.data.map((alert) => (
    <Card key={alert.id}>
      <CardContent className="grid gap-1">
        <h2 className="font-medium break-words">{alert.title}</h2>
        <p className="text-sm whitespace-pre-line break-words">{alert.body}</p>
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {timeAgo(alert.createdAt)}
          {alert.delivered ? (
            <Badge variant="secondary">Sent: {alert.delivered.replace(",", ", ")}</Badge>
          ) : (
            <Badge variant="destructive">Not delivered</Badge>
          )}
          {alert.url && (
            <a
              href={alert.url}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline underline-offset-4"
            >
              Open
            </a>
          )}
        </p>
      </CardContent>
    </Card>
  ));
}

function Pages() {
  const pages = useQuery({
    queryKey: ["pages"],
    queryFn: () => api<PageHealth[]>("/me/pages"),
    refetchInterval: 10_000,
  });
  if (pages.isPending) return <Skeleton className="h-24" />;
  if (pages.isError) return <Note>{pages.error.message}</Note>;
  if (pages.data.length === 0) return <Note>No pages are being checked.</Note>;
  return pages.data.map((page) => (
    <Card key={page.key}>
      <CardContent className="grid gap-1 text-sm">
        {HAS_SERVER ? (
          <a href={page.url} target="_blank" rel="noreferrer" className="break-all underline">
            {page.url}
          </a>
        ) : (
          <p className="break-all">{page.url}</p>
        )}
        <p className="text-muted-foreground">
          {[
            page.date && formatDay(page.date),
            page.lastCheck ? `checked ${timeAgo(page.lastCheck)}` : "not checked yet",
            `${page.shows} shows`,
            page.nextIn !== null && `next in ${page.nextIn}s`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {page.fails > 0 && (
          <p className="text-destructive">
            Failed {page.fails} in a row: {page.lastError}
          </p>
        )}
      </CardContent>
    </Card>
  ));
}

export default function ActivityPage() {
  return (
    <AppShell title="Activity">
      <Tabs defaultValue="alerts">
        <TabsList className="w-full">
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
          <TabsTrigger value="pages">Pages</TabsTrigger>
        </TabsList>
        <TabsContent value="alerts" className="grid gap-3">
          <Alerts />
        </TabsContent>
        <TabsContent value="pages" className="grid gap-3">
          <Pages />
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
