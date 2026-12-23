"use client";

// /edit creates a watch, /edit?id=… changes one. A query string, because a static export has no
// pages for ids it cannot know when it is built.
import type { Watch } from "@ta/shared";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { Editor } from "@/components/editor/editor";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";

function Existing({ id }: { id: string }) {
  const watch = useQuery({
    queryKey: ["watch", id],
    queryFn: () => api<Watch>(`/watches/${encodeURIComponent(id)}`),
    // A background refresh must not replace what is being typed.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  if (watch.isError) return <p className="text-sm">{watch.error.message}</p>;
  if (!watch.data) return <Skeleton className="h-64" />;
  return <Editor watch={watch.data} />;
}

function EditView() {
  const id = useSearchParams().get("id");
  return (
    <AppShell title={id ? "Edit watch" : "New watch"}>
      {id ? <Existing id={id} /> : <Editor />}
    </AppShell>
  );
}

export default function EditPage() {
  return (
    <Suspense>
      <EditView />
    </Suspense>
  );
}
