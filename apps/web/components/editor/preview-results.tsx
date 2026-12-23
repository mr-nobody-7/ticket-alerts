// What a preview found: which shows would alert, and why the others would not.
import type { PreviewResult } from "@ta/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDay } from "@/lib/format";

export function PreviewResults({ result }: { result: PreviewResult }) {
  // Nothing loaded means there is nothing to count; the lines below say why.
  const failed = result.pages.length > 0 && result.pages.every((p) => p.state === "error");
  return (
    <Card role="status">
      <CardContent className="grid gap-3 text-sm">
        <p className="font-medium">
          {failed
            ? "Could not preview just now"
            : result.generic
              ? result.generic.matched
                ? "The page matches now"
                : "The page does not match yet"
              : `${result.matched} of ${result.shows.length} shows match right now`}
        </p>
        {result.generic?.excerpt && <p className="break-words">{result.generic.excerpt}</p>}
        <ul className="grid gap-1 text-xs text-muted-foreground">
          {result.pages.map((page) => (
            <li key={page.url} className={page.state === "error" ? "text-destructive" : undefined}>
              {page.date ? formatDay(page.date) : "Page"}:{" "}
              {page.state === "error"
                ? page.error
                : page.state === "open"
                  ? "open"
                  : "not open yet"}
            </li>
          ))}
          {result.skippedPages > 0 && <li>{result.skippedPages} more pages not previewed</li>}
        </ul>
        <ul className="grid max-h-96 gap-2 overflow-y-auto">
          {result.shows.map((show) => (
            <li
              key={`${show.venueCode}-${show.eventCode}-${show.date}-${show.time}`}
              className="flex items-start justify-between gap-2 border-t pt-2"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{show.movie}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    show.venueName,
                    formatDay(show.date),
                    show.timeLabel,
                    show.language,
                    show.format,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {show.matched ? (
                <Badge>Match</Badge>
              ) : (
                <span className="max-w-28 shrink-0 text-right text-xs text-muted-foreground">
                  {show.reason}
                </span>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
