// Hyperdoctor MediLog — 서비스워커
// 앱 껍데기를 캐시해 오프라인에서도 열리게 합니다.
// 앱을 수정해 새로 배포할 때마다 아래 버전을 올려주세요. (예: v2, v3 …)
const CACHE = 'medilog-v11';
const CORE = ['/', '/index.html', '/manifest.webmanifest?v=11',
  '/icons/book-192.png', '/icons/book-512.png', '/icons/book-maskable.png',
  '/icons/book-tab.png', '/icons/book-apple.png',
  '/diary-3d.webp', '/art/hd.svg', '/art/note.svg', '/art/timer.svg', '/art/folder.svg',
  ...['pick', 'tick', 'drop', 'done', 'chime'].map(key => '/sounds/' + key + '.wav')];

self.addEventListener('install', (e) => {
  // 첫 방문 직후 오프라인에서도 같은 빌드의 HTML·JS·CSS를 함께 사용한다.
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('/index.html', { cache: 'reload' });
    if (!page.ok) throw new Error('MediLog offline page unavailable');
    const html = await page.clone().text();
    const assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g), m => m[1]);
    if (!assets.length) throw new Error('MediLog assets unavailable');
    await cache.addAll([...CORE.filter(url => url !== '/index.html'), ...assets]);
    await cache.put('/index.html', page);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('medilog-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 외부 요청(광고·폰트)은 그대로 통과

  // 페이지 이동: 네트워크 우선, 실패하면 캐시
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/index.html')));
    return;
  }
  // 정적 파일: 캐시 우선
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (!res.ok || res.status === 206) return res;
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }))
  );
});

// 알림 클릭 시 앱 창으로 이동
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then((list) => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    if (clients.openWindow) return clients.openWindow('/');
  }));
});
