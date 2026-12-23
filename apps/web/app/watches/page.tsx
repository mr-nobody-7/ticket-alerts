"use client";

import type { Watch } from "@ta/shared";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { WatchCard } from "@/components/watch-card";
import { api } from "@/lib/api";

function WatchList() {
  const watches = useQuery({
    queryKey: ["watches"],
    queryFn: () => api<Watch[]>("/watches"),
    refetchInterval: 15_000,
  });
  if (watches.isPending) return <Skeleton className="h-32" />;
  if (watches.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        {watches.error.message}
      </p>
    );
  if (watches.data.length === 0)
    return (
      <div className="grid justify-items-center gap-3 rounded-xl border border-dashed p-8 text-center">
        <p className="font-medium">No watches yet</p>
        <p className="text-sm text-muted-foreground">
          Paste a movie or theatre link and say which shows you want.
        </p>
        <Button asChild>
          <Link href="/edit">Create your first watch</Link>
        </Button>
      </div>
    );
  return watches.data.map((watch) => <WatchCard key={watch.id} watch={watch} />);
}

export default function WatchesPage() {
  return (
    <AppShell
      title="Watches"
      action={
        <Button asChild>
          <Link href="/edit">
            <PlusIcon /> New
          </Link>
        </Button>
      }
    >
      <WatchList />
    </AppShell>
  );
}
