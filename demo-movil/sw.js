const CACHE = 'xpediente-demo-movil-v2';
const archivos = ['./','./index.html','./movil.css','./movil.js','./manifest.webmanifest','./icono-192.png','./icono-512.png','../bienvenida.jpg'];
self.addEventListener('install', evento => evento.waitUntil(caches.open(CACHE).then(cache => cache.addAll(archivos))));
self.addEventListener('activate', evento => evento.waitUntil(caches.delete('xpediente-demo-movil-v1')));
self.addEventListener('fetch', evento => {
  if (evento.request.method !== 'GET' || new URL(evento.request.url).origin !== self.location.origin) return;
  evento.respondWith(fetch(evento.request).catch(async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(evento.request) || (evento.request.mode === 'navigate' && await cache.match('./')) || Response.error();
  }));
});
