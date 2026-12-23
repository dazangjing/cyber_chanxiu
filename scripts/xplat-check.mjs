#!/usr/bin/env node
/**
 * 跨端一致性实测：用真实页面，注入各端的安全区，截图对比。
 *
 * 验证的是真实产物（apps/web/dist），不是手画的模拟。
 * 安全区通过 CDP 的 Emulation.setDeviceMetricsOverride + CSS env() 覆盖来模拟。
 */
import { spawn } from 'node:child_process'
import { writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const OUT = '/Users/jk/workspace/codebase/chanxiu/apps/web/shots'
const BASE = 'http://127.0.0.1:4173'
const PORT = 9821
const PROFILE = '/tmp/xplat-profile'

mkdirSync(OUT, { recursive: true })
rmSync(PROFILE, { recursive: true, force: true })

const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--window-size=430,932', `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`, 'about:blank',
  ],
  { stdio: 'ignore' },
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getWsUrl() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const list = await res.json()
      const page = list.find((t) => t.type === 'page')
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl
    } catch { /* 等 */ }
    await sleep(200)
  }
  throw new Error('Chrome 没起来')
}

const ws = new WebSocket(await getWsUrl())
let id = 0
const pending = new Map()
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id) }
}
await new Promise((r) => (ws.onopen = r))
const send = (method, params = {}) =>
  new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true })
  return r?.result?.value
}

// 宿主环境：安全区边距（CSS px）
const HOSTS = [
  { id: 'ios', name: 'iOS', top: 47, bottom: 34, left: 0, right: 0 },
  { id: 'android', name: 'Android', top: 28, bottom: 24, left: 0, right: 0 },
  { id: 'harmony', name: '鸿蒙', top: 32, bottom: 26, left: 0, right: 0 },
  { id: 'desktop', name: '桌面', top: 0, bottom: 0, left: 0, right: 0 },
  { id: 'ios-land', name: 'iOS 横屏', top: 0, bottom: 21, left: 47, right: 47 },
]

await send('Page.enable')
await send('Runtime.enable')

const results = []
for (const host of HOSTS) {
  // 页面把安全区统一收敛到 --sa-* 四个变量上（见 styles.css 的 :root）。
  // 宿主注入 inline style 就能覆盖——这正是各端壳该做的事，
  // 也让这里能模拟不同宿主的安全区。
  await send('Emulation.setDeviceMetricsOverride', {
    width: 402, height: 874, deviceScaleFactor: 2, mobile: true,
  })
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      (() => {
        const apply = () => {
          document.documentElement.style.setProperty('--sa-top', '${host.top}px');
          document.documentElement.style.setProperty('--sa-bottom', '${host.bottom}px');
          document.documentElement.style.setProperty('--sa-left', '${host.left}px');
          document.documentElement.style.setProperty('--sa-right', '${host.right}px');
        };
        if (document.documentElement) apply();
        document.addEventListener('DOMContentLoaded', apply);
      })()
    `,
  })
  await send('Page.navigate', { url: BASE })
  await sleep(2200)
  // 完成首次设置向导（否则是引导页）
  await evalJs(`(() => {
    const view = document.getElementById('view');
    if (!view || !view.querySelector('.setup')) return 'already';
    const lay = document.querySelector("[data-mode='lay']"); if (lay) lay.click();
    const day = document.querySelector("[data-days='3']"); if (day) day.click();
    const begin = document.getElementById('btn-begin'); if (begin) begin.click();
    return 'done';
  })()`)
  await sleep(700)

  const probe = await evalJs(`(() => {
    const bar = document.querySelector('.topbar');
    const foot = document.querySelector('.footbar');
    const cs = bar ? getComputedStyle(bar) : null;
    const cf = foot ? getComputedStyle(foot) : null;
    return JSON.stringify({
      theme: document.documentElement.getAttribute('data-theme'),
      topbarPadTop: cs ? cs.paddingTop : null,
      topbarPadLeft: cs ? cs.paddingLeft : null,
      footPadBottom: cf ? cf.paddingBottom : null,
      footPadLeft: cf ? cf.paddingLeft : null,
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
      barTop: bar ? Math.round(bar.getBoundingClientRect().top) : null,
      barBottom: bar ? Math.round(bar.getBoundingClientRect().bottom) : null,
      barHeight: bar ? Math.round(bar.getBoundingClientRect().height) : null,
    });
  })()`)

  const shot = await send('Page.captureScreenshot', { format: 'png' })
  const file = join(OUT, `xplat-${host.id}.png`)
  writeFileSync(file, Buffer.from(shot.data, 'base64'))
  results.push({ host: host.name, ...JSON.parse(probe), file })
  console.log(`${host.name}: ${probe}`)
}

// 浅色主题再测一遍（状态栏要跟着变）
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `try { localStorage.setItem('chanxiu.theme', 'dawn') } catch (e) {}`,
})
await send('Page.navigate', { url: BASE })
await sleep(2200)
await evalJs(`(() => {
  const view = document.getElementById('view');
  if (!view || !view.querySelector('.setup')) return 'already';
  const lay = document.querySelector("[data-mode='lay']"); if (lay) lay.click();
  const day = document.querySelector("[data-days='3']"); if (day) day.click();
  const begin = document.getElementById('btn-begin'); if (begin) begin.click();
  return 'done';
})()`)
await sleep(700)
const dawn = await evalJs(`(() => {
  const meta = document.querySelector('meta[name="theme-color"]');
  return JSON.stringify({
    theme: document.documentElement.getAttribute('data-theme'),
    themeColor: meta ? meta.getAttribute('content') : null,
    bodyBg: getComputedStyle(document.body).backgroundColor,
  });
})()`)
console.log('浅色主题:', dawn)
const shot = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync(join(OUT, 'xplat-dawn.png'), Buffer.from(shot.data, 'base64'))

writeFileSync('/tmp/xplat-results.json', JSON.stringify({ results, dawn: JSON.parse(dawn) }, null, 2))
chrome.kill()
process.exit(0)
