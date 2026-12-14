// 앱 화면은 네트워크 우선(새 버전 바로 반영), 모델·라이브러리·사진은 캐시 우선(오프라인·데이터 절약)
const V = 'pt-v2';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/exercises.js', 'js/plan.js', 'js/pose-rules.js', 'js/coach.js', 'js/progress.js', 'js/celebrate.js', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const heavy = /\/(vendor|models|img|data)\//.test(u.pathname) || u.hostname === 'cdn.jsdelivr.net';
  if (heavy) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok || res.type === 'opaque') { const cl = res.clone(); caches.open(V).then(c => c.put(e.request, cl)); } return res; })));
  } else if (u.origin === location.origin) {
    e.respondWith(fetch(e.request).then(res => { const cl = res.clone(); caches.open(V).then(c => c.put(e.request, cl)); return res; }).catch(() => caches.match(e.request)));
  }
});
