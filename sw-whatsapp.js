// Notificações do app do WhatsApp (separadas do app geral).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let d = {};
  try { d = JSON.parse(event.data.text()); } catch {}
  event.waitUntil(self.registration.showNotification(d.title || 'MG Conversas', {
    body: d.body || 'Você tem uma nova mensagem.',
    icon: '/whatsapp-192.png', badge: '/whatsapp-192.png', vibrate: [200, 100, 200]
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(lista =>
    lista.length ? lista[0].focus() : self.clients.openWindow('/whatsapp.html?app=1')));
});
