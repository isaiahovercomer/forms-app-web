/* 主恢復的民數記 service worker：離線也能開啟 App 外殼。
 * 只快取本站（同源）的靜態檔；Google API、Apps Script、OAuth 等跨網域請求一律不攔截、不快取。
 * 快取版本號與預快取清單由 scripts/build-web.mjs 在建置時填入。 */
const CACHE = 'forms-app-8a759fa303ea';
const SCOPE = self.registration.scope; // 例：https://isaiahovercomer.github.io/forms-app-web/
const PRECACHE = ["./","_expo/static/js/web/AdminsScreen-201eb31e25354f44c5f2df6a52c05b6e.js","_expo/static/js/web/EditRosterScreen-c38b89a2f6d9d0d11bdc869683385b6f.js","_expo/static/js/web/EventAdminScreen-bc43777c723c1c31c1ba1ff950c138bd.js","_expo/static/js/web/EventReportScreen-61416c8016a7b6f527307356b68fb219.js","_expo/static/js/web/FormAdminsScreen-4fa624b7f507d14d492cf0e24e3b998d.js","_expo/static/js/web/FormEditorScreen-74d7654069d48a8353cfd192d749c0e4.js","_expo/static/js/web/MyFormsScreen-4f4f0ff2fb5720e9ea3333ce64e5fc42.js","_expo/static/js/web/ParticipantProfileScreen-f3c3f94cb37c09cadf906661a571740f.js","_expo/static/js/web/ParticipantsScreen-39914998c2bcfcbdb81291dac0ba940d.js","_expo/static/js/web/PaymentsScreen-067f531785a29c297c0f97945f5cf0eb.js","_expo/static/js/web/PublicStatsScreen-6e4a28072ae50b7d7944350b56ad98b9.js","_expo/static/js/web/RecentlyDeletedScreen-184c9279e60c39d03a4a12c1039f8796.js","_expo/static/js/web/ResponsesScreen-8e8309c72fbc802e504031af527bbcd8.js","_expo/static/js/web/ShareScreen-52986080a0ec63ec11ec6f7f69a2e42d.js","_expo/static/js/web/StatsScreen-e2736efd4273d47ca6079acdaa446dbc.js","_expo/static/js/web/__common-67e40fb182012123b301d98bd04374bc.js","_expo/static/js/web/__expo-metro-runtime-8c088df87a31e4e6accd81c554ec290d.js","_expo/static/js/web/index-5ca609e92b2e78b820265bb84b59354d.js","assets/assets/brand/lsm-seal-wm.0c92564e20c5f98b5efbc08d17b0de86.png","favicon.ico","icons/apple-touch-icon.png","icons/emblem.svg","icons/favicon-48.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","manifest.webmanifest","og-image.png","privacy.html","terms.html"];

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
