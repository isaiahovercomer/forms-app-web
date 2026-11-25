/* 台中的民數記 service worker：離線也能開啟 App 外殼。
 * 只快取本站（同源）的靜態檔；Google API、Apps Script、OAuth 等跨網域請求一律不攔截、不快取。
 * 快取版本號與預快取清單由 scripts/build-web.mjs 在建置時填入。 */
const CACHE = 'forms-app-a4dffe21b8ad';
const SCOPE = self.registration.scope; // 例：https://isaiahovercomer.github.io/forms-app-web/
const PRECACHE = ["./","_expo/static/js/web/AdminsScreen-237c23adbd35c7c8f1a2899d2f28a46d.js","_expo/static/js/web/EditRosterScreen-fe4a1575e30844f856749d38f461eec4.js","_expo/static/js/web/EventAdminScreen-117d8c5d01552a5132a741bd8b2941f2.js","_expo/static/js/web/EventReportScreen-f04d53d55969863201aff0360f3b2319.js","_expo/static/js/web/FormAdminsScreen-1aa7e547f96a4b2e9efc0999485461a7.js","_expo/static/js/web/FormEditorScreen-f705dc99b90db21e4a779c38e6c29ede.js","_expo/static/js/web/MyFormsScreen-5e1a264e0611ff7ad5e7adcc406ac4fc.js","_expo/static/js/web/ParticipantProfileScreen-1e8357de35dae2ad3c996056efa24086.js","_expo/static/js/web/ParticipantsScreen-700ec85d460fd3212ad4ef1e57a9a44d.js","_expo/static/js/web/PaymentsScreen-707056e6d9d164ae34664684f5ab3193.js","_expo/static/js/web/PublicStatsScreen-1122d6c47fefd96896a4d03bbadabdcf.js","_expo/static/js/web/RecentlyDeletedScreen-993ddbb29fc4b2ad3ecbb85c2f22bb35.js","_expo/static/js/web/ResponsesScreen-5dd9ec54db2138d36cdfeea50943eb73.js","_expo/static/js/web/ShareScreen-62fb77b7af59210a6d68409f91f93d95.js","_expo/static/js/web/StatsScreen-5877eb8439205a2ecac49a8326379af0.js","_expo/static/js/web/__common-a6f736f69c9d56145dda70e25ca0e796.js","_expo/static/js/web/__expo-metro-runtime-8c088df87a31e4e6accd81c554ec290d.js","_expo/static/js/web/index-bb2c04a057b4972fc4ac0e3ff86f4fc7.js","assets/assets/brand/lsm-seal.0178822bb4251375fbff7dd1182080c8.png","favicon.ico","icons/apple-touch-icon.png","icons/emblem.svg","icons/favicon-48.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","manifest.webmanifest","og-image.png","privacy.html","terms.html"];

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
