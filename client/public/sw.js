// Service worker de RutaU: permite instalar la app, abrirla con conexión inestable y (versión 2) recibir avisos en el celular.
const CACHE = 'rutau-v2';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api')) return; // los datos siempre van a la red
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((resp) => {
    const copia = resp.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copia));
    return resp;
  })));
});

// Versión 2: notificaciones push (recordatorios de 72 y 24 horas)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { mensaje: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'RutaU', {
    body: d.mensaje || 'Tienes una entrega próxima.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: d.etiqueta || undefined,
    data: { url: d.url || '/semana' },
    lang: 'es-CO',
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data?.url || '/semana', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
    const abierta = ventanas.find((v) => v.url.startsWith(self.location.origin));
    if (abierta) { abierta.navigate(destino); return abierta.focus(); }
    return self.clients.openWindow(destino);
  }));
});
