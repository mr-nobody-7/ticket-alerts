"use client";

// The frame around the signed-in screens. Asking for the current user also sends visitors who are
// not signed in to the login page (see lib/api).
import type { User } from "@ta/shared";
import { useQuery } from "@tanstack/react-query";
import { BellIcon, HistoryIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { DemoNotice } from "@/components/demo";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { HAS_SERVER } from "@/lib/site";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/watches", label: "Watches", icon: BellIcon },
  { href: "/activity", label: "Activity", icon: HistoryIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

type Props = { title: string; action?: ReactNode; children: ReactNode };

export function AppShell({ title, action, children }: Props) {
  // The demo is published with a slash at the end of every address.
  const path = usePathname().replace(/\/$/, "");
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<{ user: User }>("/auth/me") });

  return (
    <div className="mx-auto max-w-2xl px-4 pb-24">
      {!HAS_SERVER && <DemoNotice />}
      <header className="flex min-h-16 items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{title}</h1>
        {action}
      </header>
      <main className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {me.data ? (
          children
        ) : me.isError ? (
          <p role="alert" className="text-sm text-muted-foreground">
            {me.error.message}
          </p>
        ) : (
          <Skeleton className="h-32" />
        )}
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto grid max-w-2xl grid-cols-3">
          {TABS.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={path === href ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 py-2 text-xs",
                  path === href ? "font-medium text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
