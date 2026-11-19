// Rico web push. No fetch handler: nothing is cached (YAGNI).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch {}
  const text = typeof d.text === 'string' ? d.text : '', image = typeof d.image === 'string' ? d.image : '';
  e.waitUntil(self.registration.showNotification('Rico', {
    body: text || 'New image', icon: '/assets/rico.jpg', image: image ? `/assets/${encodeURI(image)}` : undefined, data: { text, image },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow('/rico?m=' + encodeURIComponent(JSON.stringify(e.notification.data || {}))));
});
