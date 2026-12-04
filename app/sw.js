// 앱 화면은 오프라인에서도 열리도록 캐시, 레시피 라이브러리는 네트워크 우선
const CACHE = "drip-v16";
const SHELL = ["./", "index.html", "app.js", "engine.js", "beanParse.js", "photoScan.js", "styles.css", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // 앱 파일·라이브러리 모두 네트워크 우선 → 실패 시 캐시 (업데이트가 바로 반영되도록)
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request))
  );
});
