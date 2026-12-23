/**
 * Service Worker
 *
 * 只做两件事：
 *   1. 缓存应用外壳（离线可用）
 *   2. 精确闹钟的唤醒兜底
 *
 * 注意：SW 不推送任何消息（需求 8）。
 */

// 版本号随界面改动递增：改名即换缓存，旧壳自动作废（activate 时删）
const CACHE = 'chanxiu-v2'
// 相对 sw.js 所在目录（dist 根）的路径
// 注意：不预缓存 skills/figures.json（约 3MB），按需加载后由 fetch 处理器缓存
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icon.svg',
]

// TS 编译目标里没有 ServiceWorker 类型，这里做最小声明
                       

self.addEventListener('install', (e     ) => {
  e.waitUntil(
    caches.open(CACHE).then((c     ) => c.addAll(SHELL)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e     ) => {
  e.waitUntil(
    caches.keys()
      .then((keys          ) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e     ) => {
  const req = e.request
  if (req.method !== 'GET') return
  e.respondWith(
    caches.match(req).then((hit     ) => {
      if (hit) return hit
      return fetch(req)
        .then((res     ) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone()
            caches.open(CACHE).then((c     ) => c.put(req, copy))
          }
          return res
        })
        .catch(() => caches.match('./index.html'))
    }),
  )
})

// 精确闹钟的兜底唤醒：由页面调度后登记
self.addEventListener('message', (e     ) => {
  // 仅接受"登记闹钟"，不产生任何推送
  if (e.data?.type === 'register-alarm') {
    // 平台层（Capacitor）会接管精确闹钟；Web 端仅作记录
  }
})
