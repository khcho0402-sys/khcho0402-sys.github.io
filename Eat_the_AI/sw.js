/* 「AI를 잡아먹다」 서비스 워커 — TWA 품질 기준(오프라인에서도 200 응답) 충족용 최소 셸.
 *
 * - 같은 오리진(정적 셸: index.html·privacy.html·terms.html·아이콘)만 캐시한다.
 * - Supabase 등 외부 요청(fetch/XHR)은 건드리지 않는다.
 * - 페이지 이동(navigate)은 네트워크 우선 → 실패하면 캐시된 index.html → 그래도 없으면 200 오프라인 안내.
 *   (TWA 는 오프라인에서 404/5xx 를 받으면 크래시로 처리하므로 반드시 200 을 돌려준다.)
 */
const CACHE = 'ai-eat-shell-v1';
const SCOPE = '/Eat_the_AI/';
const SHELL = [
  SCOPE,
  SCOPE + 'index.html',
  SCOPE + 'privacy.html',
  SCOPE + 'terms.html',
  SCOPE + 'manifest.json',
  SCOPE + 'icons/icon-192.png',
  SCOPE + 'icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;          // Supabase·Google 등 외부는 그대로 통과

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
            return res;
          }
          // 404/5xx 도 셸로 대체해 TWA 크래시를 막는다
          return caches.match(SCOPE + 'index.html').then((hit) => hit || offlinePage());
        })
        .catch(() =>
          caches.match(SCOPE + 'index.html')
            .then((hit) => hit || caches.match(SCOPE))
            .then((hit) => hit || offlinePage())
        )
    );
    return;
  }

  // 정적 자산: 캐시 우선, 없으면 네트워크
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req))
  );
});

function offlinePage() {
  return new Response(
    '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>AI를 잡아먹다</title></head>' +
    '<body style="margin:0;background:#0C0B10;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center">' +
    '<div><h1 style="font-size:22px">인터넷에 연결되어 있지 않아요</h1>' +
    '<p style="color:#aaa">연결을 확인한 뒤 다시 열어 주세요.</p></div></body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}
