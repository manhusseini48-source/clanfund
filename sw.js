/* صندوق محبان المهدی(عج) — Service Worker */
const CACHE_VERSION = 'sandogh-shell-v6';
const SHELL = ['./', './index.html', './manifest.json', './icon-152.png', './icon-192.png', './icon-512.png', './icon-maskable-192.png', './icon-maskable-512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    // هر فایل جداگانه اضافه می‌شود تا خطای یک فایل کل نصب را خراب نکند
    await Promise.all(SHELL.map(u => cache.add(u).catch(() => {})));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // درخواست‌های Supabase (داده/عکس/ورود) هرگز توسط SW کش نمی‌شوند — لایه کش برنامه مدیریت می‌کند
  if (url.hostname.endsWith('supabase.co')) return;

  // version.json همیشه تازه از شبکه خوانده می‌شود (برای تشخیص نسخهٔ جدید)
  if (url.pathname.endsWith('/version.json')) {
    event.respondWith(fetch(req, { cache: 'no-store' }).catch(() => caches.match(req)));
    return;
  }

  // ناوبری (باز کردن برنامه): اول شبکه، اگر آفلاین بود پوسته ذخیره‌شده
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE_VERSION);
        cache.put('./index.html', fresh.clone()).catch(() => {});
        return fresh;
      } catch (_) {
        const cache = await caches.open(CACHE_VERSION);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // سایر فایل‌های هم‌مبدأ: اول کش، بعد شبکه (و به‌روزرسانی کش)
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match(req);
      if (cached) {
        fetch(req).then(res => { if (res && res.ok) cache.put(req, res.clone()); }).catch(() => {});
        return cached;
      }
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      } catch (_) {
        return Response.error();
      }
    })());
  }
});
