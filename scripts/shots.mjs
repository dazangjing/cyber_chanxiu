#!/usr/bin/env node
/**
 * 界面截图（无头 Chrome + CDP）
 *
 * 走完真实交互流程：设置向导 -> 开始 -> 四个界面 -> 熄屏闹钟 -> 紧急停止。
 * 产物写入 apps/web/shots/，用于人工核对视觉。
 *
 * 用法：node scripts/shots.mjs [baseUrl]
 */
import { spawn } from 'node:child_process'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createConnection } from 'node:net'
import { createHash } from 'node:crypto'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'apps/web/shots')
const BASE = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://127.0.0.1:4173'
/** --dark：模拟系统深色偏好，截同一批界面的夜修配色 */
const DARK = process.argv.includes('--dark')
/** --theme=ink|dawn|night：强制某套主题（默认用 localStorage 里的设置） */
const THEME = (process.argv.find((a) => a.startsWith('--theme=')) ?? '').split('=')[1] ?? ''
const CHROME =
  process.env.CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

await mkdir(OUT, { recursive: true })

// 每次截图用干净的 profile，保证从首次设置开始
const PROFILE = '/tmp/chanxiu-chrome-profile'
await rm(PROFILE, { recursive: true, force: true })

// ── 启动 Chrome（远程调试） ─────────────────────────────
const PORT = 9223 + Math.floor(Math.random() * 500)
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--window-size=430,860',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getWsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      // 取 page 级别的调试地址（browser 级别无法直接 evaluate）
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const list = await res.json()
      const page = list.find((t) => t.type === 'page')
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl
    } catch {
      /* 还没起来 */
    }
    await sleep(250)
  }
  throw new Error('Chrome 调试端口未就绪')
}

// ── 极简 CDP 客户端 ────────────────────────────────────
class CDP {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    this.events = new Map()
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)
      } else if (msg.method) {
        this.events.get(msg.method)?.forEach((fn) => fn(msg.params))
      }
    }
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  on(method, fn) {
    if (!this.events.has(method)) this.events.set(method, [])
    this.events.get(method).push(fn)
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
  async shot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' })
    // 文件名带主题后缀，免得三套主题互相覆盖
    let file = name
    if (THEME) file = name.replace(/\.png$/, `-${THEME}.png`)
    else if (DARK) file = name.replace(/\.png$/, '-dark.png')
    await writeFile(join(OUT, file), Buffer.from(data, 'base64'))
    return file
  }
}

async function connectWs(url) {
  const u = new URL(url)
  // 用 node 的内置 WebSocket（Node 22+）
  const ws = new WebSocket(u.toString())
  await new Promise((resolve, reject) => {
    ws.onopen = resolve
    ws.onerror = reject
  })
  return ws
}

const wsUrl = await getWsUrl()
const ws = await connectWs(wsUrl)
const cdp = new CDP(ws)

await cdp.send('Page.enable')
await cdp.send('Runtime.enable')

if (THEME) {
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('chanxiu.theme', ${JSON.stringify(THEME)}) } catch (e) {}`,
  })
}

if (DARK) {
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }],
  })
}

async function goto(url) {
  await cdp.send('Page.navigate', { url })
  await sleep(1200)
}

async function waitUntil(expr, timeout = 25000, step = 500) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) {
    try {
      if (await cdp.eval(expr)) return true
    } catch {
      /* 页面在重绘，下一轮再试 */
    }
    await sleep(step)
  }
  return false
}

async function clickText(text) {
  return cdp.eval(`(() => {
    const el = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)});
    if (!el) return false;
    el.click();
    return true;
  })()`)
}

const shots = []

await goto(BASE)
// 首次打开：直接是首页（第一栏 = 当前进行中的日程）
shots.push(await cdp.shot('01-first-launch.png'))

// 入座
await clickText('开始')
await sleep(700)
shots.push(await cdp.shot('03-now.png'))

// 日程
await clickText('日程')
await sleep(400)
shots.push(await cdp.shot('04-schedule.png'))

// 禅修计划（日历式排程）
await clickText('计划')
await sleep(400)
shots.push(await cdp.shot('04b-plan.png'))

// 选「精进禅七」看排程结果
await cdp.eval(`(() => {
  const b = document.querySelector('[data-preset="intensive"]');
  if (b) b.click();
})()`)
await sleep(400)
shots.push(await cdp.shot('04c-plan-intensive.png'))

// 一日作息模板
await cdp.eval(`(() => {
  const b = document.getElementById('btn-apply-daily');
  if (b) b.click();
})()`)
await sleep(500)
shots.push(await cdp.shot('04d-daily-schedule.png'))

// 加活动弹窗
await cdp.eval(`(() => {
  const b = document.querySelector('[data-slot-pick]');
  if (b) b.click();
})()`)
await sleep(400)
shots.push(await cdp.shot('04e-activity-modal.png'))

// 仪轨库
await clickText('仪轨')
await sleep(400)
shots.push(await cdp.shot('05-library.png'))

// 仪轨详情（动作细节 + 标准图）
const opened = await cdp.eval(`(() => {
  const all = [...document.querySelectorAll('[data-unit]')];
  // 走圈子在仪轨类；先清掉分类筛选再找
  const b = all.find(x => x.textContent.includes('走圈子'));
  if (!b) return 'not-found:' + all.length;
  b.scrollIntoView({ block: 'center' });
  b.click();
  return 'ok';
})()`)
if (opened !== 'ok') console.log('  仪轨详情未打开：' + opened)
await sleep(500)
await cdp.eval(`(() => {
  const d = document.querySelector('.lib-detail');
  if (d) d.scrollIntoView({ block: 'start' });
})()`)
await sleep(300)
shots.push(await cdp.shot('05b-unit-detail.png'))

// 历史
await clickText('历史')
await sleep(400)

// 注入若干条历史记录，用于核对列表与趋势视图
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

  // 最后一条用当前会话的 id，模拟「刚结束的那一次」
  const cur = JSON.parse(localStorage.getItem('chanxiu.session') || 'null')
  const entries = [mk(0), mk(1), mk(2), mk(3)]
  if (cur && cur.id) {
    const last = mk(0)
    last.id = cur.id
    last.startedAt = cur.startedAt
    last.endedAt = cur.endedAt ?? cur.startedAt
    entries.push(last)
  }
  await store.localStorageAdapter.set('chanxiu.history', entries)
  return entries.length
})()`)
await sleep(300)
// 重新加载以读取历史
await goto(BASE)
await sleep(800)
await clickText('历史')
await sleep(500)
shots.push(await cdp.shot('06-archive.png'))

// 打开一次详情
await cdp.eval(`(() => {
  const row = document.querySelector('[data-hid]');
  if (row) row.click();
})()`)
await sleep(400)
shots.push(await cdp.shot('06b-detail.png'))

// 回到列表并滚到底部，看趋势区
await cdp.eval(`(() => {
  const back = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '返回列表');
  if (back) back.click();
})()`)
await sleep(300)
await cdp.eval(`(() => {
  const v = document.getElementById('view');
  v.scrollTop = v.scrollHeight;
})()`)
await sleep(400)
shots.push(await cdp.shot('06c-trend.png'))

// 手记面板（列表态，记本次）
await cdp.eval(`(() => {
  const v = document.getElementById('view');
  v.scrollTop = 0;
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '记一笔');
  if (b) b.click();
})()`)
await sleep(500)
shots.push(await cdp.shot('06d-note.png'))

// 填写一点内容
await cdp.eval(`(() => {
  const ta = document.querySelector('textarea[data-field="feeling"]');
  if (ta) {
    ta.value = '今日坐得稳些，午后那一支仍有些散。';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const q = document.querySelector('textarea[data-field="question"]');
  if (q) {
    q.value = '为什么行香时脚会麻？';
    q.dispatchEvent(new Event('input', { bubbles: true }));
  }
})()`)
await sleep(300)
// 自评分 4
await cdp.eval(`(() => {
  const r = document.querySelector('[data-rating="4"]');
  if (r) r.click();
})()`)
await sleep(400)
shots.push(await cdp.shot('06e-note-filled.png'))

// 保存
await cdp.eval(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '保存');
  if (b) b.click();
})()`)
await sleep(600)
shots.push(await cdp.shot('06f-self-and-system.png'))

// 滚动到并列的另一节（系统观测）——仍停在详情页
await cdp.eval(`(() => {
  const titles = [...document.querySelectorAll('.report-title')];
  const sys = titles.find(t => t.textContent.includes('系统观测'));
  if (sys) sys.scrollIntoView({ block: 'start' });
})()`)
await sleep(400)
shots.push(await cdp.shot('06g-system-parallel.png'))

// 录音隐私提示（首次录音前）：回列表再开手记面板
await cdp.eval(`(() => {
  const back = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '返回列表');
  if (back) back.click();
})()`)
await sleep(300)
await cdp.eval(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '记一笔');
  if (b) b.click();
})()`)
await sleep(400)
await cdp.eval(`(() => {
  const t = document.querySelector('.rec');
  if (t) t.scrollIntoView({ block: 'center' });
})()`)
await sleep(300)
shots.push(await cdp.shot('06h-recording-consent.png'))

// 录音存储清理入口：注入 21 条音频手记（超出上限 20），刷新后看档案底部
await cdp.eval(`(async () => {
  const store = await import('./apps/web/src/store.js')
  const notes = JSON.parse(localStorage.getItem('chanxiu.notes') || '{}')
  const base = Date.now() - 30 * 86400000
  for (let i = 0; i < 21; i++) {
    notes['av' + i] = {
      sessionId: 'av' + i, createdAt: base + i * 86400000,
      texts: { feeling: '', confusion: '', question: '', experience: '' },
      selfRating: null,
      audio: { id: 'aav' + i, durationMs: 3000, mime: 'audio/webm',
               createdAt: base + i * 86400000, transcript: '', transcriptStatus: 'none', bytes: 30000 },
    }
  }
  await store.saveNotes(notes)
  return 21
})()`)
await goto(BASE)
await clickText('历史')
await sleep(500)
await cdp.eval(`(() => {
  const v = document.getElementById('view');
  v.scrollTop = v.scrollHeight;
})()`)
await sleep(300)
shots.push(await cdp.shot('06i-storage-cleanup.png'))

// ── 点评：设置 → 离线初评 → 深评 → 功夫账 ──────────────
// 假模型服务：本地起一个 OpenAI 兼容服务，演示「请他深评」这条链路走不走得通
const FAKE_PORT = 4180 + Math.floor(Math.random() * 200)
const fake = spawn(process.execPath, ['scripts/fake-llm.mjs', String(FAKE_PORT)], { stdio: 'ignore' })
await sleep(600)

// 设置页：填服务地址与模型
await clickText('设置')
await sleep(500)
await cdp.eval(`(() => { const v = document.getElementById('view'); v.scrollTop = 0 })()`)
await sleep(200)
shots.push(await cdp.shot('09-settings.png'))

// 一次只改一个字段：每次改动都会重绘，元素会被换掉
await cdp.eval(`(() => {
  const el = document.getElementById('llm-base-url');
  if (!el) return false;
  el.value = ${JSON.stringify(`http://127.0.0.1:${FAKE_PORT}/v1`)};
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`)
await sleep(500)
await cdp.eval(`(() => {
  const el = document.getElementById('llm-model');
  if (!el) return false;
  el.value = 'fake-model';
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`)
await sleep(500)

// 连通性测试
await cdp.eval(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '试一下');
  if (b) b.click();
  return !!b;
})()`)
await sleep(1200)
await cdp.eval(`(() => {
  const v = document.getElementById('view');
  v.scrollTop = v.scrollHeight;
})()`)
await sleep(300)
shots.push(await cdp.shot('09b-settings-test.png'))

// 历史页：求离线初评
await clickText('历史')
await sleep(500)
const asked = await cdp.eval(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('请师傅点评') || x.textContent.includes('重请点评'));
  if (b) { b.scrollIntoView({ block: 'center' }); b.click(); return true; }
  return false;
})()`)
if (!asked) console.log('  ! 没找到「请师傅点评」入口')
await sleep(900)
const offlineText = await cdp.eval(`(() => {
  const p = document.querySelector('.reviewpanel');
  if (!p) return '(no panel)';
  const t = (p.textContent || '').replace(/\\s+/g, ' ').slice(0, 80);
  return t;
})()`)
console.log('  离线初评面板：' + offlineText)
await cdp.eval(`(() => {
  const p = document.querySelector('.reviewpanel');
  if (p) p.scrollIntoView({ block: 'start' });
})()`)
await sleep(300)
shots.push(await cdp.shot('09c-review-offline.png'))

// 请他深评（走自配服务）
await cdp.eval(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '请他深评');
  if (b) { b.scrollIntoView({ block: 'center' }); b.click(); return true; }
  return false;
})()`)
const answered = await waitUntil(`(() => {
  const p = document.querySelector('.reviewpanel');
  if (!p) return false;
  const t = p.textContent || '';
  return t.includes('深评未成') || t.includes('你写「');
})()`, 30000)
if (!answered) console.log('  ! 深评没有在 30 秒内返回')
const diag = await cdp.eval(`(() => {
  const p = document.querySelector('.reviewpanel');
  if (!p) return '(no panel)';
  const t = p.textContent || '';
  const i = t.indexOf('深评未成');
  const raw = localStorage.getItem('chanxiu.reviews') || '';
  let gist = '(no store)';
  try {
    const doc = JSON.parse(raw);
    const first = Object.values(doc)[0];
    gist = first && first.issues && first.issues[0] ? String(first.issues[0].gist).slice(0, 60) : '(empty)';
  } catch (e) { gist = '(parse error)'; }
  return (i >= 0 ? t.slice(i, i + 160) : '(no error text)') + ' || store: ' + gist;
})()`)
console.log('  深评诊断：' + diag)
await sleep(600)
await cdp.eval(`(() => {
  const p = document.querySelector('.reviewpanel');
  if (p) p.scrollIntoView({ block: 'start' });
})()`)
await sleep(300)
shots.push(await cdp.shot('09d-review-model.png'))

// 收下面板，看档案页底部的功夫账
await cdp.eval(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '收下');
  if (b) b.click();
})()`)
await sleep(600)
await cdp.eval(`(() => {
  const v = document.getElementById('view');
  v.scrollTop = v.scrollHeight;
})()`)
await sleep(400)
shots.push(await cdp.shot('09e-practice-ledger.png'))
fake.kill()

// 分析
await clickText('分析')
await sleep(400)
await cdp.eval(`(() => {
  const v = document.getElementById('view');
  v.scrollTop = 0;
})()`)
await sleep(300)
shots.push(await cdp.shot('06j-analysis.png'))

// 开示（法语索引）
await clickText('参考')
await sleep(400)
await cdp.eval(`(() => {
  const b = document.querySelector('[data-teach]');
  if (b) b.click();
})()`)
await sleep(300)
shots.push(await cdp.shot('06k-reference.png'))

// 回到当下
await clickText('首页')
await sleep(300)

// 熄屏全屏闹钟：直接显示该层
await cdp.eval(`(() => {
  const L = document.getElementById('alarm-layer');
  document.getElementById('alarm-clock').textContent = '05:10';
  document.getElementById('alarm-unit').textContent = '起香·报钟';
  document.getElementById('alarm-my-role').textContent = '众';
  document.getElementById('alarm-my-action').textContent = '香板头点地';
  document.getElementById('alarm-signal').textContent = '木鱼二下';
  L.hidden = false;
})()`)
await sleep(300)
shots.push(await cdp.shot('07-alarm.png'))

// 紧急停止
await cdp.eval(`(() => {
  document.getElementById('alarm-layer').hidden = true;
  document.getElementById('stop-layer').hidden = false;
})()`)
await sleep(300)
shots.push(await cdp.shot('08-stopped.png'))

console.log('截图完成：')
for (const s of shots) console.log('  apps/web/shots/' + s)

ws.close()
chrome.kill()
