// The frame around the logged-out screens.
import { TicketIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Props = { title: string; description: string; children: ReactNode };

export function AuthShell({ title, description, children }: Props) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-4">
      <div className="flex items-center justify-center gap-2 text-lg font-semibold">
        <span className="rounded-lg bg-primary p-1.5 text-primary-foreground">
          <TicketIcon className="size-5" aria-hidden />
        </span>
        Ticket Alerts
      </div>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>{title}</h1>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">{children}</CardContent>
      </Card>
    </main>
  );
}
