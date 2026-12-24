#!/usr/bin/env node
/**
 * 生成上架素材（logo、应用截图）—— 供应用商店与发布页使用
 *
 * 产出（写入 `publish/assets/`）：
 *   icon-1024.png              应用图标 1024×1024（Play／App Store）
 *   icon-512.png               应用图标 512×512（Play）
 *   icon-foreground-1024.png   鸿蒙分层图标之**前景**（透明底，标识居中）
 *   icon-background-1024.png   鸿蒙分层图标之**背景**（方形满幅纯色）
 *   screenshot-01-today.png    手机截图 1080×1920（首页）
 *   screenshot-02-session.png  （正在禅修）
 *   screenshot-03-schedule.png （日程）
 *   screenshot-04-plan.png     （计划）
 *   screenshot-05-ritual.png   （仪轨库）
 *   screenshot-06-history.png  （历史）
 *   screenshot-07-settings.png （设置）
 *   manifest.json              素材清单（名称／大小／SHA-256／尺寸／用途）
 *
 * 依 yuezangjing 之要求（见 `publish/README.md`）：
 *   - 商店图标：512×512（Play）／1024×1024（App Store）
 *   - 华为 AppGallery 之图标须**分层**：前景＋背景，各 1024×1024，
 *     **不得自行裁切圆角、不得在资源内添加内间距**（遮罩由系统施加）
 *   - 商店截图：手机竖屏 1080×1920（9:16）
 *
 * 用法：
 *   node scripts/publish-materials.mjs          # 生成全部素材
 *   node scripts/publish-materials.mjs --icons  # 只出图标
 *
 * 依赖：Chrome（`CHROME_PATH` 可覆盖路径）、`apps/web/dist` 须已构建
 *       （`node scripts/build.mjs`）。
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { stat, readFile } from 'node:fs/promises'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'apps/web/dist')
const OUT = join(ROOT, 'publish/assets')
const ICON_SVG = join(ROOT, 'apps/web/icon.svg')
const CHROME =
  process.env.CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/** 标志之底色（取自 `apps/web/icon.svg`）—— 鸿蒙分层图标之背景层 */
const BRAND_BG = '#15130F'

const ICONS_ONLY = process.argv.includes('--icons')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ── 素材清单 ─────────────────────────────────────────────── */

/** @type {{name: string, purpose: string, width?: number, height?: number}[]} */
const MATERIALS = [
  { name: 'icon-1024.png', purpose: '应用图标 1024×1024（App Store／鸿蒙扁平合成图）', width: 1024, height: 1024 },
  { name: 'icon-512.png', purpose: '应用图标 512×512（Google Play）', width: 512, height: 512 },
  { name: 'icon-foreground-1024.png', purpose: '鸿蒙分层图标之前景（透明底，标识居中）', width: 1024, height: 1024 },
  { name: 'icon-background-1024.png', purpose: '鸿蒙分层图标之背景（方形满幅纯色）', width: 1024, height: 1024 },
  { name: 'screenshot-01-today.png', purpose: '首页：今日日程与当前进行中之单元', width: 1080, height: 1920 },
  { name: 'screenshot-02-session.png', purpose: '正在禅修：进行中之单元与旁白', width: 1080, height: 1920 },
  { name: 'screenshot-03-schedule.png', purpose: '日程：一日之作息编排', width: 1080, height: 1920 },
  { name: 'screenshot-04-plan.png', purpose: '计划：禅修计划之排程结果', width: 1080, height: 1920 },
  { name: 'screenshot-05-ritual.png', purpose: '仪轨库：120 个仪轨单元之目录', width: 1080, height: 1920 },
  { name: 'screenshot-06-history.png', purpose: '历史：禅修记录与趋势', width: 1080, height: 1920 },
  { name: 'screenshot-07-settings.png', purpose: '设置：主题、堂规与旁白之配置', width: 1080, height: 1920 },
]

/* ── 图标（自 SVG 母本渲染）───────────────────────────────── */

/**
 * 把 SVG 渲染为 PNG（走 `scripts/svg2png.mjs`，其内部用 Chrome CDP）
 *
 * @param {string} svg  SVG 文本
 * @param {string} out  输出路径
 * @param {number} px   边长
 * @param {boolean} transparent  是否透明底（输出带 alpha 通道）
 */
function renderSvg(svg, out, px, transparent = false) {
  const tmp = join('/tmp', `chanxiu-icon-${Date.now()}-${Math.random().toString(36).slice(2)}.svg`)
  writeFileSync(tmp, svg, 'utf8')
  try {
    const args = [join(ROOT, 'scripts/svg2png.mjs'), tmp, out, String(px)]
    if (transparent) args.push('--transparent')
    const r = spawnSync(process.execPath, args, { encoding: 'utf8' })
    if (r.status !== 0) {
      throw new Error(`渲染 ${out} 失败：${(r.stderr || r.stdout || '').trim().slice(0, 300)}`)
    }
  } finally {
    rmSync(tmp, { force: true })
  }
}

/**
 * 生成分层图标之前景／背景两层
 *
 * 前景：母本之标识（金色「禅」字与点），底透明 —— 构图与母本全同
 *      （标识约占画布六成，**不缩小、不拉伸、不补内间距**）；
 *      圆角与遮罩由系统施加。
 * 背景：方形满幅纯色，四角满实。
 */
function writeLayeredIcons() {
  const master = readFileSync(ICON_SVG, 'utf8')
  // 去掉母本之底色矩形，余者（标识）即为前景层
  const foreground = master.replace(/<rect[^>]*\/>/, '')

  const background =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">\n` +
    `  <rect width="512" height="512" fill="${BRAND_BG}"/>\n` +
    `</svg>\n`

  renderSvg(foreground, join(OUT, 'icon-foreground-1024.png'), 1024, true)
  renderSvg(background, join(OUT, 'icon-background-1024.png'), 1024)
  console.log('· 分层图标：前景（透明底）＋背景（满幅纯色）')
}

/* ── 截图（无头 Chrome + CDP）─────────────────────────────── */

/** 起一个静态服务器伺服 `apps/web/dist` */
function serveDist() {
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
  }
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host}`)
      let path = decodeURIComponent(url.pathname)
      if (path === '/') path = '/index.html'
      const file = join(DIST, path)
      const body = await readFile(file)
      const ext = file.slice(file.lastIndexOf('.'))
      res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404).end('not found')
    }
  })
  return new Promise((resolvePromise) => {
    server.listen(0, '127.0.0.1', () => {
      resolvePromise({ server, port: server.address().port })
    })
  })
}

/** 极简 CDP 客户端 */
class CDP {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? reject(new Error(msg.error.message)) : res(msg.result)
      }
    }
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((res, reject) => {
      this.pending.set(id, { resolve: res, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text)
    return r.result.value
  }
  async shot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(file, Buffer.from(data, 'base64'))
    console.log(`· 截图：${file.split('/').pop()}`)
  }
}

async function captureScreenshots() {
  const { server, port } = await serveDist()
  const base = `http://127.0.0.1:${port}/`
  const profile = join('/tmp', `chanxiu-publish-${Date.now()}`)
  rmSync(profile, { recursive: true, force: true })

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
      '--window-size=360,640',
      `--remote-debugging-port=0`,
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  )

  const cleanup = () => {
    try { chrome.kill() } catch { /* 已退出 */ }
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 3 }) } catch { /* 留着也无妨 */ }
    try { server.close() } catch { /* 已关闭 */ }
  }

  try {
    // --remote-debugging-port=0 时，端口写在 DevToolsActivePort 档里
    let wsUrl = null
    for (let i = 0; i < 160; i++) {
      try {
        const portFile = join(profile, 'DevToolsActivePort')
        if (existsSync(portFile)) {
          const lines = readFileSync(portFile, 'utf8').split('\n')
          if (lines.length >= 2 && lines[0].trim()) {
            const res = await fetch(`http://127.0.0.1:${lines[0].trim()}/json/list`)
            const list = await res.json()
            const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
            if (page) { wsUrl = page.webSocketDebuggerUrl; break }
          }
        }
      } catch { /* 还没起来 */ }
      await sleep(250)
    }
    if (!wsUrl) throw new Error('Chrome 调试端口未就绪')

    const ws = new WebSocket(wsUrl)
    await new Promise((res, rej) => {
      ws.onopen = res
      ws.onerror = rej
    })
    const cdp = new CDP(ws)

    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    // 手机竖屏：360×640 CSS 像素 @3x —— 出图 1080×1920（9:16，商店通用）
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 640,
      deviceScaleFactor: 3,
      mobile: true,
    })

    const waitUntil = async (expr, timeout = 20000) => {
      const t0 = Date.now()
      while (Date.now() - t0 < timeout) {
        try {
          if (await cdp.eval(expr)) return true
        } catch { /* 重绘中，下一轮再试 */ }
        await sleep(300)
      }
      return false
    }
    const clickText = (text) =>
      cdp.eval(`(() => {
        const el = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)});
        if (!el) return false;
        el.click();
        return true;
      })()`)
    const clickTab = (tab) =>
      cdp.eval(`(() => {
        const b = document.querySelector('[data-tab="${tab}"]');
        if (!b) return false;
        b.click();
        return true;
      })()`)
    const goto = async (url) => {
      await cdp.send('Page.navigate', { url })
      await sleep(1000)
    }

    await goto(base)
    const booted = await waitUntil(`!!document.querySelector('[data-tab="now"]')`)
    if (!booted) throw new Error('应用未启动（导航栏未出现）')
    await sleep(600)

    // 1. 首页
    await cdp.shot(join(OUT, 'screenshot-01-today.png'))

    // 2. 入座后（正在禅修）
    await clickText('开始')
    await sleep(900)
    await cdp.shot(join(OUT, 'screenshot-02-session.png'))

    // 3. 日程
    await clickTab('schedule')
    await sleep(600)
    await cdp.shot(join(OUT, 'screenshot-03-schedule.png'))

    // 4. 计划（选「精进禅七」看排程结果）
    await clickTab('plan')
    await sleep(600)
    await cdp.eval(`(() => {
      const b = document.querySelector('[data-preset="intensive"]');
      if (b) b.click();
    })()`)
    await sleep(600)
    await cdp.shot(join(OUT, 'screenshot-04-plan.png'))

    // 5. 仪轨库
    await clickTab('library')
    await sleep(700)
    await cdp.shot(join(OUT, 'screenshot-05-ritual.png'))

    // 6. 历史（先注入若干条记录，方有内容可示）
    await cdp.eval(`(async () => {
      const core = await import('./packages/core/src/index.js')
      const store = await import('./apps/web/src/store.js')
      const epoch = core.localMidnight(new Date())
      const mk = (day) => {
        const plan = core.schedule({
          days: 1,
          dayPlans: [core.standardDay(1, [{
            name: '早课香', start: 5 * 3600,
            segments: [
              { unitId: 'RSE.CALL_START' },
              { unitId: 'RIT.WALK_CIRCLE' },
              { unitId: 'LIF.SIT_ZAZEN' },
              { unitId: 'BRD.JING_CE' },
              { unitId: 'RSE.STOP_SILENCE' },
            ],
          }])],
          profile: core.TEMPLE_DEFAULT,
          compression: 0, mergePolicy: 'none', epoch,
        })
        const last = plan.events[plan.events.length - 1]
        let s = core.createSession(plan, plan.events[0].start + day * 86400000)
        s = core.tick(plan, s, last.end + 1000 + day * 86400000)
        return core.entryFrom(plan, s)
      }
      const entries = [mk(0), mk(1), mk(2), mk(3)]
      await store.localStorageAdapter.set('chanxiu.history', entries)
      return entries.length
    })()`)
    await sleep(400)
    await goto(base)
    await waitUntil(`!!document.querySelector('[data-tab="now"]')`)
    await sleep(500)
    await clickTab('archive')
    await sleep(800)
    await cdp.shot(join(OUT, 'screenshot-06-history.png'))

    // 7. 设置
    await clickTab('settings')
    await sleep(800)
    await cdp.shot(join(OUT, 'screenshot-07-settings.png'))
  } finally {
    cleanup()
  }
}

/* ── 清单 ─────────────────────────────────────────────────── */

function pngSize(file) {
  // PNG 之 IHDR：宽高各 4 字节（大端），位于档首 24 字节内
  const buf = readFileSync(file)
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return {}
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

async function writeManifest() {
  const items = []
  for (const m of MATERIALS) {
    const file = join(OUT, m.name)
    if (!existsSync(file)) {
      console.warn(`⚠ 缺素材（跳过）：${m.name}`)
      continue
    }
    const body = await readFile(file)
    const size = pngSize(file)
    items.push({
      name: m.name,
      purpose: m.purpose,
      bytes: body.length,
      sha256: createHash('sha256').update(body).digest('hex'),
      width: size.width ?? m.width ?? null,
      height: size.height ?? m.height ?? null,
    })
  }
  const manifest = {
    _说明:
      '上架素材清单 —— logo（应用图标，含鸿蒙分层的前景／背景两层）与应用截图。' +
      '生成方式：node scripts/publish-materials.mjs（图标自 apps/web/icon.svg 渲染，' +
      '截图自 apps/web/dist 经无头 Chrome 抓取，1080×1920）。',
    version: readFileSync(join(ROOT, 'version'), 'utf8').trim(),
    assets: items,
  }
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')
  console.log(`\n✓ 素材清单：publish/assets/manifest.json（${items.length} 件）`)
}

/* ── 主流程 ───────────────────────────────────────────────── */

async function main() {
  mkdirSync(OUT, { recursive: true })
  if (!existsSync(ICON_SVG)) throw new Error(`缺图标母本：${ICON_SVG}`)

  console.log('==> 图标')
  renderSvg(readFileSync(ICON_SVG, 'utf8'), join(OUT, 'icon-1024.png'), 1024)
  renderSvg(readFileSync(ICON_SVG, 'utf8'), join(OUT, 'icon-512.png'), 512)
  writeLayeredIcons()

  if (!ICONS_ONLY) {
    if (!existsSync(join(DIST, 'index.html'))) {
      throw new Error('apps/web/dist 未构建 —— 先跑：node scripts/build.mjs')
    }
    console.log('\n==> 截图（1080×1920）')
    await captureScreenshots()
  }

  await writeManifest()
}

main().catch((err) => {
  console.error('生成失败：', err.message)
  process.exit(1)
})
