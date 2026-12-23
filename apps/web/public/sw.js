// Service worker: shows Web Push alerts and opens the booking page when one is tapped.
// It deliberately caches nothing, so the app is never stale.
self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title ?? "Ticket Alerts", {
      body: data.body,
      icon: "/icon-192.png",
      data: { url: data.url },
      requireInteraction: true,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data?.url ?? "/watches"));
});
