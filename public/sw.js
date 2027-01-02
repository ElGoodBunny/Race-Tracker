// Shows push messages from the Edge Function "milestones" (docs/tasks/081-claude-gaeste-push.md).
// Registered only when someone switches the messages on. No fetch handler: the page always comes from the network.

self.addEventListener("push", (event) => {
  const m = event.data.json();
  event.waitUntil(self.registration.showNotification(m.title, { body: m.body, tag: m.tag, icon: "/icon-512.png", lang: "de", data: { url: m.url } }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = pages.find((p) => new URL(p.url).pathname.replace(/\/$/, "") === url.pathname);
      if (!open) return self.clients.openWindow(url.href);
      // The page scrolls itself: navigate() works only for pages this worker controls.
      open.postMessage({ hash: url.hash });
      return open.focus();
    })(),
  );
});
