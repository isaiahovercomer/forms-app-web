/* 台中的民數記 service worker：離線也能開啟 App 外殼。
 * 只快取本站（同源）的靜態檔；Google API、Apps Script、OAuth 等跨網域請求一律不攔截、不快取。
 * 快取版本號與預快取清單由 scripts/build-web.mjs 在建置時填入。 */
const CACHE = 'forms-app-2238fdfff4a8';
const SCOPE = self.registration.scope; // 例：https://isaiahovercomer.github.io/forms-app-web/
const PRECACHE = ["./","_expo/static/js/web/AdminsScreen-cf935f956c59f5b0e5bf14d40416e1ac.js","_expo/static/js/web/EditRosterScreen-a052ead565697f9bde5ca13d8b375899.js","_expo/static/js/web/EventAdminScreen-4d3444b9531b83bd1958840a9e30f54e.js","_expo/static/js/web/EventReportScreen-c3186af731e913d7afc1a73b9c5c4cc9.js","_expo/static/js/web/FormAdminsScreen-f027657741296b3f096c270312fa4a96.js","_expo/static/js/web/FormEditorScreen-e316766b32d7e02090becc459fae28bc.js","_expo/static/js/web/MyFormsScreen-04b8ab8ec6066349dbd71e33b2b250f8.js","_expo/static/js/web/ParticipantProfileScreen-77fbbe3b32b4d800a4e023883cc647bc.js","_expo/static/js/web/ParticipantsScreen-d6a08d20c686c0735f9834141aac735a.js","_expo/static/js/web/PaymentsScreen-cab1b4bdf0e2d9454c1ecdf952483044.js","_expo/static/js/web/PublicStatsScreen-c948cbb8d3202b66df7629bca801e258.js","_expo/static/js/web/RecentlyDeletedScreen-19efc9a593b0f07a789b1d8bedc3a11c.js","_expo/static/js/web/ResponsesScreen-ab51f920de70b87f9d6104a031cc90eb.js","_expo/static/js/web/ShareScreen-6ff388b1979dea11911bf243f0c95a4e.js","_expo/static/js/web/StatsScreen-b94d58aff5658e1f13974fd04a8ab6fb.js","_expo/static/js/web/__common-c6d30936dc65f1a59365eb50b189c83f.js","_expo/static/js/web/__expo-metro-runtime-8c088df87a31e4e6accd81c554ec290d.js","_expo/static/js/web/index-e4e49111768a954696c903f653d5d7f1.js","assets/assets/brand/lsm-seal.0178822bb4251375fbff7dd1182080c8.png","favicon.ico","icons/apple-touch-icon.png","icons/emblem.svg","icons/favicon-48.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","manifest.webmanifest","og-image.png","privacy.html","terms.html"];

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
