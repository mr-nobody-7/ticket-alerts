"use client";

// App-wide client setup: the query cache, toasts and the service worker.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { HAS_SERVER } from "@/lib/site";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5000 } } }),
  );
  useEffect(() => {
    // Without it the app still works; only browser alerts are unavailable.
    if (HAS_SERVER) navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
