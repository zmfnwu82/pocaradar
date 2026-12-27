// 인터넷이 되면 항상 최신 파일을, 끊기면 마지막으로 받은 파일을 보여 줍니다.
const C = 'pocaradar-3', FILES = ['./', 'index.html', 'style.css', 'data.js', 'app.js', 'stats.js', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('pocaradar-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // 브라우저에 잠시 저장된 이전 자료 대신 항상 서버의 최신 자료를 확인합니다
  e.respondWith(fetch(e.request, e.request.mode === 'navigate' ? {} : { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
