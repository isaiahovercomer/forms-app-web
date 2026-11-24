/* 台中的民數記 service worker：離線也能開啟 App 外殼。
 * 只快取本站（同源）的靜態檔；Google API、Apps Script、OAuth 等跨網域請求一律不攔截、不快取。
 * 快取版本號與預快取清單由 scripts/build-web.mjs 在建置時填入。 */
const CACHE = 'forms-app-426d985e3f8f';
const SCOPE = self.registration.scope; // 例：https://isaiahovercomer.github.io/forms-app-web/
const PRECACHE = ["./","_expo/static/js/web/AdminsScreen-cc3c7b9a63c5800557971d1d9c935b43.js","_expo/static/js/web/EditRosterScreen-0d3144801eb53c08c181e959f354b4f6.js","_expo/static/js/web/EventAdminScreen-504b018e11f0eb41b18f73e77d24260a.js","_expo/static/js/web/EventReportScreen-ff695462b3d2a9b5f5530b7dba143953.js","_expo/static/js/web/FormAdminsScreen-670a56d23e19c923cf7afc0dc6d70e0a.js","_expo/static/js/web/FormEditorScreen-80a0a5fce5303a9c2e4aeb26bbf38b4f.js","_expo/static/js/web/MyFormsScreen-51d1991f2c177b4517c2c06fe6302fc5.js","_expo/static/js/web/ParticipantProfileScreen-168168ad8e644e4aa3ee87535b2fe126.js","_expo/static/js/web/ParticipantsScreen-2da0e2e0c302ffdad3caead9263640be.js","_expo/static/js/web/PaymentsScreen-1f8ee96c3bedb80616b096ce67a53287.js","_expo/static/js/web/PublicStatsScreen-d75b0e9dfc1ab52fcf3375e2e34fb216.js","_expo/static/js/web/RecentlyDeletedScreen-49bfab05c260a8bd16fa0261212fdc0b.js","_expo/static/js/web/ResponsesScreen-fe1ae2080dd389a1263ace6ec33f5f38.js","_expo/static/js/web/ShareScreen-a624c489ff66968c35df1f014e9e2703.js","_expo/static/js/web/StatsScreen-89b59fce7ab3467fec50561f3634e764.js","_expo/static/js/web/__common-072921a99b7d8370d20b8342604eaba9.js","_expo/static/js/web/__expo-metro-runtime-8c088df87a31e4e6accd81c554ec290d.js","_expo/static/js/web/index-1b6f2621d9852bc7036a08dff2b371db.js","assets/assets/brand/lsm-seal.0178822bb4251375fbff7dd1182080c8.png","favicon.ico","icons/apple-touch-icon.png","icons/emblem.svg","icons/favicon-48.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","manifest.webmanifest","og-image.png","privacy.html","terms.html"];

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
