"use client";

import type { Watch, WatchState } from "@ta/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MoreVerticalIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { formatDay, timeAgo } from "@/lib/format";

const STATES: Record<WatchState, { label: string; className: string }> = {
  waiting: { label: "Waiting to open", className: "bg-secondary text-secondary-foreground" },
  checking: { label: "Watching", className: "bg-primary/10 text-primary" },
  matched: {
    label: "Found shows",
    className: "bg-green-600/15 text-green-700 dark:text-green-400",
  },
  error: { label: "Can't check", className: "bg-destructive/10 text-destructive" },
  paused: { label: "Paused", className: "bg-muted text-muted-foreground" },
  finished: { label: "Finished", className: "bg-muted text-muted-foreground" },
};

export function WatchCard({ watch }: { watch: Watch }) {
  const queries = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { spec, status } = watch;

  const act = useMutation({
    mutationFn: ({ path, method, body }: Action) => api(path, method, body),
    onSuccess: (_data, { done }) => {
      if (done) toast.success(done);
      return queries.invalidateQueries({ queryKey: ["watches"] });
    },
    onError: (error) => toast.error(error.message),
  });
  type Action = { path: string; method: string; body?: unknown; done?: string };
  const path = `/watches/${watch.id}`;
  const state = STATES[status.state];
  const places = spec.theatres.map((t) => t.name).join(", ");

  return (
    <Card>
      {/* A column that may shrink, or a long name pushes the switch off a phone screen. */}
      <CardContent className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate font-medium">{watch.name}</h2>
            <p className="truncate text-sm text-muted-foreground">
              {[spec.movie?.title, places || spec.generic?.url].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Switch
            aria-label={`${watch.enabled ? "Pause" : "Resume"} ${watch.name}`}
            checked={watch.enabled}
            disabled={act.isPending}
            onCheckedChange={(enabled) =>
              act.mutate({ path: `${path}/enabled`, method: "PATCH", body: { enabled } })
            }
          />
        </div>

        {spec.dates.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {spec.dates.map((date) => (
              <li key={date}>
                <Badge variant={status.openDays.includes(date) ? "default" : "outline"}>
                  {formatDay(date)}
                  <span className="sr-only">
                    {status.openDays.includes(date)
                      ? " open for booking"
                      : status.lastCheck
                        ? " not open yet"
                        : " not checked yet"}
                  </span>
                </Badge>
              </li>
            ))}
          </ul>
        )}
        {status.errors.map((error) => (
          <p key={error} className="text-sm text-destructive">
            {error}
          </p>
        ))}

        <div className="flex items-center justify-between gap-2">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge className={state.className}>{state.label}</Badge>
            {status.lastCheck ? `Checked ${timeAgo(status.lastCheck)}` : "Not checked yet"}
            {status.alertedShows > 0 && ` · ${status.alertedShows} alerted`}
          </p>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Actions for ${watch.name}`}>
                <MoreVerticalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem asChild>
                <Link href={`/edit?id=${watch.id}`}>Edit</Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!watch.enabled}
                onSelect={() =>
                  act.mutate({ path: `${path}/check`, method: "POST", done: "Checking now" })
                }
              >
                Check now
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  act.mutate({
                    path: `${path}/reset`,
                    method: "POST",
                    done: "Current matches will alert again",
                  })
                }
              >
                Alert me again
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardContent>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{watch.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              You will get no more alerts for it. Past alerts stay in Activity.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => act.mutate({ path, method: "DELETE", done: "Watch deleted" })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
