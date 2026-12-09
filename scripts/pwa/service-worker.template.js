const SHELL_CACHE = '__SHELL_CACHE__'
const DATA_CACHE = 'ad-astra-data-v2'
const PRECACHE = __PRECACHE__

// 数据目录缺失时，部分静态服务器会回退 index.html（200）。HTML 绝不能当数据缓存。
function isCacheableResponse(response) {
  if (!response.ok) return false
  return !(response.headers.get('content-type') || '').includes('text/html')
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (isCacheableResponse(response)) cache.put(request, response.clone())
  return response
}

async function networkFirst(request, cacheName, fallback, isCacheable) {
  const cache = await caches.open(cacheName)
  try {
    const response = await fetch(request)
    if (isCacheable(response)) cache.put(request, response.clone())
    return response
  } catch {
    return (await cache.match(request)) || fallback
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => (key.startsWith('ad-astra-shell-') && key !== SHELL_CACHE)
            || (key.startsWith('ad-astra-data-') && key !== DATA_CACHE))
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || request.method !== 'GET') return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, caches.match('/index.html'), (response) => response.ok))
    return
  }

  // 元数据（manifest.json、milkyway.json 等）随部署更新，必须回源；二进制和纹理带版本号，可缓存优先。
  if (url.pathname.startsWith('/data/') && url.pathname.endsWith('.json')) {
    event.respondWith(networkFirst(request, DATA_CACHE, caches.match(request), isCacheableResponse))
    return
  }

  if (url.pathname.startsWith('/data/')) {
    event.respondWith(cacheFirst(request, DATA_CACHE))
    return
  }

  if (url.pathname.startsWith('/assets/') || ['script', 'style', 'font', 'image'].includes(request.destination)) {
    event.respondWith(cacheFirst(request, SHELL_CACHE))
  }
})
