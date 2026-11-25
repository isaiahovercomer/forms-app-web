/* 台中的民數記 service worker：離線也能開啟 App 外殼。
 * 只快取本站（同源）的靜態檔；Google API、Apps Script、OAuth 等跨網域請求一律不攔截、不快取。
 * 快取版本號與預快取清單由 scripts/build-web.mjs 在建置時填入。 */
const CACHE = 'forms-app-a601b889141b';
const SCOPE = self.registration.scope; // 例：https://isaiahovercomer.github.io/forms-app-web/
const PRECACHE = ["./","_expo/static/js/web/AdminsScreen-4fd3bf6c8897c6caac91601aeede366f.js","_expo/static/js/web/EditRosterScreen-e2ad0a1488007317b802ca2ee0660593.js","_expo/static/js/web/EventAdminScreen-e22687346f69895bed30d43ef1acea64.js","_expo/static/js/web/EventReportScreen-f7ddab6ca3ad54c953a11d750758656d.js","_expo/static/js/web/FormAdminsScreen-3af0498792dadab70358492287cebee9.js","_expo/static/js/web/FormEditorScreen-3bf94aaf604cfef477a040b9b30613a7.js","_expo/static/js/web/MyFormsScreen-0b940f39378ef933b2537e41d371f28b.js","_expo/static/js/web/ParticipantProfileScreen-844ffaeee5c440da324e422ee8fc9522.js","_expo/static/js/web/ParticipantsScreen-6267360cf90822b7ee17f45730171f06.js","_expo/static/js/web/PaymentsScreen-15255cf21551d7ebe0d1165d4c23891b.js","_expo/static/js/web/PublicStatsScreen-4e2b7bed8011ddaa3e2311ae4da822fc.js","_expo/static/js/web/RecentlyDeletedScreen-f4ad9eb855fb2cf3cb221f0f1dd1e581.js","_expo/static/js/web/ResponsesScreen-d1d0fd95ea2ef2a24aa5728da16af615.js","_expo/static/js/web/ShareScreen-dcf09912f7671e9583833eed50164d2e.js","_expo/static/js/web/StatsScreen-d31c2194bc746f4019faacd2f172a08f.js","_expo/static/js/web/__common-cd5e939076da9cef06bd96cc18304d48.js","_expo/static/js/web/__expo-metro-runtime-8c088df87a31e4e6accd81c554ec290d.js","_expo/static/js/web/index-14ce9f81b7195c9231318496b0395252.js","assets/assets/brand/lsm-seal.0178822bb4251375fbff7dd1182080c8.png","favicon.ico","icons/apple-touch-icon.png","icons/emblem.svg","icons/favicon-48.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","manifest.webmanifest","og-image.png","privacy.html","terms.html"];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((path) => new URL(path, SCOPE).toString())))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // 第十九輪 D(b)：保留上一版的快取。正在填寫的舊頁面之後要載入的檔案還找得到，
        // 不會因為新版上線而讀不到檔案、整頁重來（填到一半的資料不見）。只刪更舊的版本。
        // 也不會主動重新整理任何頁面：新版只在下次開啟時生效。
        const old = keys.filter((key) => key.startsWith('forms-app-') && key !== CACHE);
        const keepPrevious = old.slice(-1);
        return Promise.all(old.filter((key) => !keepPrevious.includes(key)).map((key) => caches.delete(key)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }
  const url = new URL(request.url);
  // 只處理本站、且在 App 範圍內的請求
  if (url.origin !== self.location.origin || !request.url.startsWith(SCOPE)) {
    return;
  }

  // 隱私權政策／服務條款是獨立靜態頁：交給瀏覽器直接讀，不要被當成 App 外殼存進快取
  if (/\/(privacy|terms)\.html$/.test(url.pathname)) {
    return;
  }

  // 頁面導覽：先走網路（拿到最新版），離線時用快取的 index.html。
  // cache: 'no-cache' 讓瀏覽器向 GitHub Pages 重新確認（它的 HTTP 快取是 max-age=600），
  // 新版部署後不會再被舊的 index.html（指向舊 JS）擋住 10 分鐘。
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(new URL('./', SCOPE).toString(), copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(new URL('./', SCOPE).toString()).then(
            (cached) => cached || caches.match(new URL('index.html', SCOPE).toString()),
          ),
        ),
    );
    return;
  }

  // 靜態檔（JS 檔名含 hash、圖示、manifest）：快取優先
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
