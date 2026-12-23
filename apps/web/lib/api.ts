// The only code that talks to the API. When the 15-minute access cookie has expired it refreshes
// the session once and retries, and sends the user to the login page if that fails.

import { HAS_SERVER } from "./site";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Shared by every request in flight: two refreshes at once would look like a stolen token.
let refreshing: Promise<boolean> | null = null;

function refreshSession() {
  const refresh = async () => {
    // Another tab may have refreshed while this one waited for the lock.
    if ((await fetch("/api/auth/me")).ok) return true;
    return (await fetch("/api/auth/refresh", { method: "POST" })).ok;
  };
  // Locks exist only on https and localhost.
  refreshing ??= Promise.resolve(
    navigator.locks ? navigator.locks.request("session-refresh", refresh) : refresh(),
  ).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

const PUBLIC_PAGES = ["/login", "/forgot", "/reset"];

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  // Only the public demo ever requests this file.
  if (!HAS_SERVER) return (await import("./demo/server")).demoApi<T>(path, method, body);

  const send = () =>
    fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let res = await send();
  const canRefresh =
    !path.startsWith("/auth/") ||
    ["/auth/me", "/auth/change-password", "/auth/delete-account"].includes(path);
  if (res.status === 401 && canRefresh) {
    if (await refreshSession()) res = await send();
    else if (!PUBLIC_PAGES.includes(window.location.pathname)) window.location.assign("/login");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "Could not reach the server");
  return data as T;
}
