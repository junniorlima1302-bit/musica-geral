// Notificações do app do WhatsApp (separadas do app geral).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// manda o app aberto buscar as mensagens novas
const janelas = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  .then(lista => lista.filter(c => new URL(c.url).pathname.startsWith('/whatsapp')));

self.addEventListener('push', event => {
  let d = {};
  try { d = JSON.parse(event.data.text()); } catch {}
  event.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'MG Conversas', {
      body: d.body || 'Você tem uma nova mensagem.',
      icon: '/whatsapp-192.png', badge: '/whatsapp-192.png', vibrate: [200, 100, 200]
    }),
    janelas().then(lista => lista.forEach(c => c.postMessage('atualizar')))
  ]));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(janelas().then(lista => {
    if (!lista.length) return self.clients.openWindow('/whatsapp.html?app=1');
    lista[0].postMessage('atualizar');
    return lista[0].focus();
  }));
});
