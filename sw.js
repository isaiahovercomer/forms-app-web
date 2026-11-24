/* 台中的民數記 service worker：離線也能開啟 App 外殼。
 * 只快取本站（同源）的靜態檔；Google API、Apps Script、OAuth 等跨網域請求一律不攔截、不快取。
 * 快取版本號與預快取清單由 scripts/build-web.mjs 在建置時填入。 */
const CACHE = 'forms-app-b7e3eb12d63d';
const SCOPE = self.registration.scope; // 例：https://isaiahovercomer.github.io/forms-app-web/
const PRECACHE = ["./","_expo/static/js/web/AdminsScreen-0819e5ce62745b19552083abe95f8fe4.js","_expo/static/js/web/EditRosterScreen-05b4035ff4a31383b613e7693d7e8f84.js","_expo/static/js/web/EventAdminScreen-2419ca17df18d4def8638cfe1824e585.js","_expo/static/js/web/EventReportScreen-9a2a4c48daaa3440bf162d6ade933427.js","_expo/static/js/web/FormAdminsScreen-a2f6b22902405fdaced74ea1436b7981.js","_expo/static/js/web/FormEditorScreen-5aa16eb195d45c1c32c9b7c332420bf4.js","_expo/static/js/web/MyFormsScreen-4dc2af83f170dc679fa664fdcd767bce.js","_expo/static/js/web/ParticipantProfileScreen-7a845f7fcdd6d7f48c7f6615c39404a9.js","_expo/static/js/web/ParticipantsScreen-d2e05e92083b09a14fb0b0579b337ac9.js","_expo/static/js/web/PaymentsScreen-5bd82debec2710187e4bea0a0ea9edf8.js","_expo/static/js/web/PublicStatsScreen-7576b3d35a60a8ea274007006ec719a8.js","_expo/static/js/web/RecentlyDeletedScreen-e48af15cffa1a1c2773947aac3af3b19.js","_expo/static/js/web/ResponsesScreen-675f7911c78971ac8e80bc4f01569aac.js","_expo/static/js/web/ShareScreen-babc0c2fc7dd687478c160e874d863fd.js","_expo/static/js/web/StatsScreen-4ad5d2f5bc3b2f697b66aaa72233ca55.js","_expo/static/js/web/__common-4cf2f0e0ede20552885dd51fc60582d5.js","_expo/static/js/web/__expo-metro-runtime-8c088df87a31e4e6accd81c554ec290d.js","_expo/static/js/web/index-72f603e9719da1cf8b65a7ce78eb91be.js","assets/assets/brand/lsm-seal.0178822bb4251375fbff7dd1182080c8.png","favicon.ico","icons/apple-touch-icon.png","icons/emblem.svg","icons/favicon-48.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","manifest.webmanifest","og-image.png","privacy.html","terms.html"];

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
