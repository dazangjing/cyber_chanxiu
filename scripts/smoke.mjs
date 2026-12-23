#!/usr/bin/env node
/**
 * 浏览器冒烟测试（无真实浏览器）
 *
 * 用最小 DOM 桩加载 apps/web/dist 的入口，验证：
 *   1. 模块解析无误（import 路径正确）
 *   2. 渲染不抛异常
 *   3. 首次设置 -> 四个界面切换正常
 *
 * 这不是完整浏览器测试，但能挡住绝大多数"构建产物跑不起来"的问题。
 */
import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'apps/web/dist')

// ── 最小 DOM 桩 ───────────────────────────────────────
const ids = new Map()
function makeEl(tag = 'div') {
  const el = {
    tagName: tag.toUpperCase(),
    children: [],
    style: {},
    dataset: {},
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)) },
      remove(...c) { c.forEach((x) => this._s.delete(x)) },
      contains(c) { return this._s.has(c) },
    },
    _attrs: {},
    _listeners: {},
    _html: '',
    textContent: '',
    value: '',
    hidden: false,
    get innerHTML() { return this._html },
    set innerHTML(v) { this._html = String(v) },
    getAttribute(k) { return this._attrs[k] ?? null },
    setAttribute(k, v) { this._attrs[k] = v },
    removeAttribute(k) { delete this._attrs[k] },
    hasAttribute(k) { return k in this._attrs },
    addEventListener(t, fn) { (this._listeners[t] ??= []).push(fn) },
    removeEventListener() {},
    appendChild(c) { this.children.push(c); return c },
    /**
     * 从 innerHTML 里粗略提取带 data-* 的元素桩，
     * 让「渲染后绑定事件」的逻辑能被冒烟测试覆盖。
     */
    querySelector() { return this.querySelectorAll()[0] ?? null },
    querySelectorAll(sel) {
      const out = []
      const html = this._html
      if (!html) return out
      const attrRe = /data-([a-z-]+)="([^"]*)"/g
      let m
      while ((m = attrRe.exec(html))) {
        const key = m[1]
        const val = m[2]
        const child = makeEl()
        child.dataset[key] = val
        child._html = ''
        // 允许通过 innerHTML 里的 class 粗略判断
        out.push(child)
      }
      return out
    },
    closest() { return null },
    focus() {},
    setSelectionRange() {},
    get selectionStart() { return 0 },
  }
  return el
}

/**
 * 事件委托桩：模拟 `e.target.closest('.tab')` 的行为。
 * 命中条件由调用方通过 closestMatch 指定。
 */
function delegatedTarget(dataset) {
  const el = makeEl()
  el.dataset = { ...dataset }
  el.closest = (sel) => (sel === '.tab' || sel === '.cat' ? el : null)
  return el
}

const root = makeEl('body')
const byId = {}
for (const id of ['view', 'tabs', 'btn-pause', 'btn-stop', 'alarm-layer', 'stop-layer',
  'alarm-clock', 'alarm-unit', 'alarm-my-role', 'alarm-my-action', 'alarm-signal']) {
  const el = makeEl()
  byId[id] = el
  ids.set(id, el)
}

globalThis.document = {
  getElementById: (id) => byId[id] ?? null,
  createElement: makeEl,
  addEventListener() {},
  // 桩：从 innerHTML 里找带 id / class 的元素
  querySelector: (sel) => {
    const m = /^\.(.+)$/.exec(sel)
    if (!m) return null
    const cls = m[1]
    const el = makeEl()
    el.className = cls
    el.setAttribute = (k, v) => { el._attrs[k] = v }
    el.removeAttribute = (k) => { delete el._attrs[k] }
    return el
  },
  querySelectorAll: () => [],
  body: root,
}
globalThis.window = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout,
  localStorage: {
    _d: new Map(),
    getItem(k) { return this._d.has(k) ? this._d.get(k) : null },
    setItem(k, v) { this._d.set(k, String(v)) },
    removeItem(k) { this._d.delete(k) },
  },
}
globalThis.localStorage = globalThis.window.localStorage
globalThis.setInterval = () => 0
globalThis.clearInterval = () => {}
globalThis.location = { reload() {} }
globalThis.speechSynthesis = undefined
globalThis.SpeechSynthesisUtterance = function () {}

const errors = []
process.on('uncaughtException', (e) => errors.push(String(e)))
process.on('unhandledRejection', (e) => errors.push(String(e)))

// 桩的 getElementById 从 view.innerHTML 里找带 id 的元素
//
// 关键：每次渲染 innerHTML 都会换掉全部元素，监听器也随之消失。
// 因此桩不能永久缓存元素——否则同一元素会被反复叠加监听器，
// 触发「点击 → 渲染 → 再绑一次 → 再触发」的无限循环。
// 这里按「当前 innerHTML 内容」缓存：内容变了就重建元素。
const viewHtml = () => byId['view'].innerHTML
const realGet = globalThis.document.getElementById
const stubCache = { html: '', ids: new Map() }
globalThis.document.getElementById = (id) => {
  const html = viewHtml()
  // 视图内容变了：上一轮的桩全部作废（模拟真实 DOM 的元素替换）
  if (stubCache.html !== html) {
    stubCache.html = html
    stubCache.ids.clear()
  }
  if (html.includes(`id="${id}"`)) {
    const cached = stubCache.ids.get(id)
    if (cached) return cached
    const stub = makeEl()
    stub.id = id
    stub._listeners = {}
    stubCache.ids.set(id, stub)
    byId[id] = stub
    return stub
  }
  // 视图里没有这个 id，但全局元素（如 tabs）可能存在
  return byId[id] ?? realGet(id)
}

// ── 加载入口 ─────────────────────────────────────────
const entry = join(DIST, 'apps/web/src/main.js')
try {
  await import('file://' + entry)
} catch (err) {
  console.error('✘ 入口加载失败：', err.message)
  console.error(err.stack?.split('\n').slice(0, 6).join('\n'))
  process.exit(1)
}

await new Promise((r) => setTimeout(r, 300))

const results = []

function assert(cond, msg) {
  results.push({ ok: Boolean(cond), msg })
}

// 1. 无运行时异常
assert(errors.length === 0, `无运行时异常${errors.length ? '：' + errors.join(' | ') : ''}`)

// 2. 首次进入直接是首页（三栏），没有设置向导
assert(byId['view'].innerHTML.includes('当前进行中的日程'), '首次进入显示首页第一栏')
assert(byId['view'].innerHTML.includes('参考资料'), '首页第二栏是参考资料')
assert(byId['view'].innerHTML.includes('历史日程的心得'), '首页第三栏是历史日程的心得')
assert(!byId['view'].innerHTML.includes('data-mode'), '首次进入不再显示设置向导')
assert(byId['view'].innerHTML.includes('id="btn-begin"'), '首页有「开始」按钮')

// 3. 模块解析成功（core 被正确加载）
const core = await import('file://' + join(DIST, 'packages/core/src/index.js'))
assert(core.ALL_UNITS.length === 120, '核心包在浏览器产物中可用')

// 3.5 点「开始」入座
{
  const begin = globalThis.document.getElementById('btn-begin')
  assert(begin, '找到开始按钮')
  for (const fn of [...(begin._listeners.click ?? [])]) fn() // 快照=一次点击
  await new Promise((r) => setTimeout(r, 60))
  assert(byId['view'].innerHTML.includes('dial-ring'), '点开始后香轮出现（已入座）')
  const foot = globalThis.document.querySelector('.footbar')
  assert(foot && !foot.hasAttribute('hidden'), '入座后底栏出现')
}

// 4. 切换到日程界面
const tabs = byId['tabs']
if (tabs._listeners?.click) {
  tabs._listeners.click.forEach((fn) =>
    fn({ target: delegatedTarget({ tab: 'schedule' }) }))
}
await new Promise((r) => setTimeout(r, 50))
assert(byId['view'].innerHTML.includes('第 1 日'), '日程界面渲染')

// 5. 切换到仪轨库
if (tabs._listeners?.click) {
  tabs._listeners.click.forEach((fn) =>
    fn({ target: delegatedTarget({ tab: 'library' }) }))
}
await new Promise((r) => setTimeout(r, 50))
assert(byId['view'].innerHTML.includes('lib-search'), '仪轨库界面渲染')

// 6. 切换到历史
if (tabs._listeners?.click) {
  tabs._listeners.click.forEach((fn) =>
    fn({ target: delegatedTarget({ tab: 'archive' }) }))
}
await new Promise((r) => setTimeout(r, 50))
assert(byId['view'].innerHTML.includes('archive-grid') || byId['view'].innerHTML.includes('尚无记录'),
  '历史界面渲染')

// 6.5 打开手记面板（防回归：import 缺失会使 renderNotePanel 抛 ReferenceError）
{
  const noteBtn = globalThis.document.getElementById('btn-note-open')
  assert(noteBtn, '找到「记一笔」按钮')
  for (const fn of [...(noteBtn?._listeners.click ?? [])]) fn()
  await new Promise((r) => setTimeout(r, 50))
  assert(byId['view'].innerHTML.includes('notepanel'), '手记面板渲染')
  assert(byId['view'].innerHTML.includes('data-rating'), '手记面板含自评分')
}

// 7. 切换到分析
if (tabs._listeners?.click) {
  tabs._listeners.click.forEach((fn) =>
    fn({ target: delegatedTarget({ tab: 'analysis' }) }))
}
await new Promise((r) => setTimeout(r, 50))
assert(byId['view'].innerHTML.includes('总览') || byId['view'].innerHTML.includes('方见全貌'),
  '分析界面渲染')

// 7.5 切换到禅修计划
if (tabs._listeners?.click) {
  tabs._listeners.click.forEach((fn) =>
    fn({ target: delegatedTarget({ tab: 'plan' }) }))
}
await new Promise((r) => setTimeout(r, 50))
assert(byId['view'].innerHTML.includes('禅修计划'), '计划界面渲染')
assert(byId['view'].innerHTML.includes('data-preset'), '计划界面含模式选择')
assert(byId['view'].innerHTML.includes('plan-request'), '计划界面含需求输入框')

// 7.6 切换到开示
if (tabs._listeners?.click) {
  tabs._listeners.click.forEach((fn) =>
    fn({ target: delegatedTarget({ tab: 'teaching' }) }))
}
await new Promise((r) => setTimeout(r, 50))
assert(byId['view'].innerHTML.includes('参考资料'), '参考资料界面渲染')
assert(byId['view'].innerHTML.includes('data-ref'), '参考资料界面含条目')
assert(byId['view'].innerHTML.includes('data-ref-kind'), '参考资料界面含类别筛选')

// 8. 切回当下
if (tabs._listeners?.click) {
  tabs._listeners.click.forEach((fn) =>
    fn({ target: delegatedTarget({ tab: 'now' }) }))
}
await new Promise((r) => setTimeout(r, 50))
assert(
  byId['view'].innerHTML.includes('当前进行中的日程') &&
    byId['view'].innerHTML.includes('参考资料') &&
    byId['view'].innerHTML.includes('历史日程的心得'),
  '当下界面渲染（三栏齐备）')

// 7.7 切换到设置页
if (tabs._listeners?.click) {
  tabs._listeners.click.forEach((fn) =>
    fn({ target: delegatedTarget({ tab: 'settings' }) }))
}
await new Promise((r) => setTimeout(r, 50))
assert(byId['view'].innerHTML.includes('点评服务'), '设置页渲染')
assert(byId['view'].innerHTML.includes('llm-base-url'), '设置页含服务地址输入框')
assert(byId['view'].innerHTML.includes('llm-model'), '设置页含模型输入框')

// 6.6 禅修心得点评：路由、合成与渲染
// （防回归：语料与派生的 import 必须完整，否则这里会抛错）
{
  const rd = await import('file://' + join(DIST, 'apps/web/src/review-domain.js'))
  // 假服务：顶掉 fetch，模拟一个 OpenAI 兼容服务
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (String(url).includes('figures.json')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          format: 'chanxiu.skills',
          version: '1.0',
          generatedAt: '2026-12-11',
          router: { skill: '阿藏的路由规则', references: {} },
          figures: { 憨山德清: { id: '憨山德清', name: '憨山德清', description: '明末中兴之师', skill: '人物材料' } },
        }),
      }
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: '【有问题的地方】\n1. 模型说的问题\n【怎么办】\n1. 模型说的办法\n【做得好的地方】\n1. 模型认下的好\n【材料未及】\n无' } }],
      }),
    }
  }
  rd.initReviews({
    render: () => {},
    notes: () => ({
      's-smoke': {
        sessionId: 's-smoke',
        createdAt: 1,
        texts: {
          feeling: '今天坐得住', confusion: '老犯困，也走神',
          question: '腿麻怎么办', experience: '',
        },
        selfRating: 3,
        audio: null,
      },
    }),
    history: () => [],
    target: () => 's-smoke',
    settings: () => ({ llmBaseUrl: 'http://127.0.0.1:1/v1', llmApiKey: '', llmModel: 'stub' }),
  })
  rd.openReview()
  const html = rd.reviewPanelHtml()
  assert(html.includes('reviewpanel'), '点评面板渲染')
  assert(
    html.includes('有问题的地方') && html.includes('怎么办') && html.includes('做得好的地方'),
    '点评三段齐备',
  )
  assert(globalThis.localStorage.getItem(core.REVIEW_KEY), '点评已落盘')
  const ledger = rd.practiceSummaryView()
  assert(ledger.reviews === '1 篇', '功夫账数得出记录数')
  assert(ledger.pending.length === 1, '功夫账留得住「下次注意」')

  // 6.7 深评：配了服务之后，模型的回复应替换掉离线初评的三段
  await rd.askModel()
  await new Promise((r) => setTimeout(r, 400))
  const after = rd.reviewPanelHtml()
  assert(after.includes('模型说的问题'), '深评替换了「有问题的地方」')
  assert(after.includes('模型说的办法'), '深评替换了「怎么办」')
  assert(!after.includes('爱是主宰'), '深评后不该还留着离线初评的原话')
  globalThis.fetch = realFetch
}

// ── 输出 ──────────────────────────────────────────────
let bad = 0
for (const r of results) {
  console.log(`${r.ok ? '✔' : '✘'} ${r.msg}`)
  if (!r.ok) bad++
}
console.log('')
console.log(`浏览器冒烟：${results.length - bad}/${results.length} 通过`)
if (bad > 0 || errors.length > 0) process.exit(1)
