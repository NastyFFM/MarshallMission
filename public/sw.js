// Legends on Tour web push. No fetch handler: nothing is cached (YAGNI).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch {}
  const text = typeof d.text === 'string' ? d.text : '', image = typeof d.image === 'string' ? d.image : '';
  e.waitUntil(self.registration.showNotification('Legends on Tour', {
    body: text || 'New image', icon: '/assets/legends_avatar.jpg', image: image ? `/assets/${encodeURI(image)}` : undefined, data: { text, image },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).pathname === '/rico'); // already open: hand it over instead of a 2nd window
    if (!open) return clients.openWindow('/rico?m=' + encodeURIComponent(JSON.stringify(data)));
    open.postMessage({ t: 'push', ...data });
    return open.focus();
  }));
});
