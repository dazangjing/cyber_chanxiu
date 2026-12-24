#!/usr/bin/env node
/**
 * 把 SVG 渲染成 PNG（零依赖，走 CDP）
 *
 * Chrome 的 --screenshot 在本机会崩；本脚本走 CDP，与 scripts/shots.mjs 同一套路子。
 *
 * 两个坑（都踩过）：
 *   1. profile 目录被上一个残留实例锁住 → 新实例起不来。必须每次用唯一目录。
 *   2. 端口被占 → 调试请求会转给别的 Chrome，看到 0 个 page target。必须先探端口。
 *
 * 用法：node svg2png.mjs <输入.svg> <输出.png> [边长] [--transparent]
 *
 * `--transparent`：页面底色置为透明（输出带 alpha 通道）——
 * 华为 AppGallery 之**分层图标前景层**须为透明底 PNG，故其渲染须加此旗标。
 */
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const argv = process.argv.slice(2)
const TRANSPARENT = argv.includes('--transparent')
const [inArg, outArg, sizeArg] = argv.filter((a) => !a.startsWith('--'))
if (!inArg || !outArg) {
  console.error('用法：node svg2png.mjs <输入.svg> <输出.png> [边长] [--transparent]')
  process.exit(2)
}
const IN = resolve(inArg)
const OUT = resolve(outArg)
const PX = Number(sizeArg ?? 1024)

const CHROME =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PROFILE = join(tmpdir(), `svg2png-${Date.now()}-${process.pid}`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 找一个没人监听的端口 */
async function freePort() {
  for (let attempt = 0; attempt < 40; attempt++) {
    const port = 10000 + Math.floor(Math.random() * 20000)
    try {
      // 连不上才算空闲；连得上说明被占
      await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(400) })
      continue
    } catch {
      return port
    }
  }
  throw new Error('找不到空闲端口')
}

const PORT = await freePort()
rmSync(PROFILE, { recursive: true, force: true })

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const cleanup = () => {
  try { chrome.kill() } catch { /* 已退出 */ }
  // Chrome 退出前还在写 profile，删不掉是常事——容错，别为清理失败而中断交付
  try { rmSync(PROFILE, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }) } catch { /* 留着也无妨 */ }
}

try {
  let wsUrl = null
  let last = ''
  for (let i = 0; i < 160; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const list = await res.json()
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) { wsUrl = page.webSocketDebuggerUrl; break }
      last = `列表 ${list.length} 项，无 page`
    } catch (e) {
      last = e.message
    }
    await sleep(250)
  }
  if (!wsUrl) throw new Error(`Chrome 调试端口 ${PORT} 没起来：${last}`)

  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m.result)
      pending.delete(m.id)
    }
  }
  await new Promise((r) => (ws.onopen = r))

  const send = (method, params = {}) =>
    new Promise((res) => {
      const i = ++id
      pending.set(i, res)
      ws.send(JSON.stringify({ id: i, method, params }))
    })

  const svgText = readFileSync(IN, 'utf8')
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svgText).toString('base64')}`
  writeFileSync(
    '/tmp/_s2p.html',
    `<!DOCTYPE html><html><body style="margin:0">
<img id="i" src="${dataUrl}" width="${PX}" height="${PX}"></body></html>`,
  )

  await send('Page.enable')
  await send('Runtime.enable')
  // 透明底：页面默认底色覆为全透明（否则截图底色为白，PNG 无 alpha 通道）
  if (TRANSPARENT) {
    await send('Emulation.setDefaultBackgroundColorOverride', {
      color: { r: 0, g: 0, b: 0, a: 0 },
    })
  }
  await send('Emulation.setDeviceMetricsOverride', {
    width: PX, height: PX, deviceScaleFactor: 1, mobile: false,
  })
  await send('Page.navigate', { url: 'file:///tmp/_s2p.html' })
  await sleep(1500)

  const loaded = await send('Runtime.evaluate', {
    expression: `(async () => { const i = document.getElementById('i'); if (!i) return 'no-img';
      if (i.complete && i.naturalWidth) return 'ok';
      await new Promise(r => { i.onload = r; i.onerror = r; });
      return i.naturalWidth ? 'ok' : 'broken'; })()`,
    awaitPromise: true,
  })
  if (loaded?.result?.value !== 'ok') {
    console.error('！图片没加载成功：', loaded?.result?.value ?? loaded)
  }

  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    ...(TRANSPARENT ? { omitBackground: true } : {}),
  })
  writeFileSync(OUT, Buffer.from(shot.data, 'base64'))
  console.log('写出', OUT)
} finally {
  cleanup()
}

process.exit(0)
