// Service worker tối giản để web cài được như app (PWA).
// - Trang (điều hướng): lấy mạng trước, mất mạng thì dùng bản index.html đã lưu.
// - File tĩnh có mã băm trong tên (assets/*): lưu cache, dùng lại.
// - Mọi request tới Supabase / domain khác: KHÔNG đụng tới, luôn đi thẳng ra mạng
//   để dữ liệu tài chính không bao giờ bị lấy từ cache cũ.
const CACHE = 'finance-tracker-v1'
const BASE = new URL('./', self.location).pathname // '/finance-tracker/'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([BASE, BASE + 'manifest.webmanifest'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(BASE, res.clone()))
          return res
        })
        .catch(() => caches.match(BASE))
    )
    return
  }

  if (url.pathname.startsWith(BASE + 'assets/') || /\.(png|svg|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
        return res
      }))
    )
  }
})
