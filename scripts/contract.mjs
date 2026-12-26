#!/usr/bin/env node
/**
 * 契约校验
 *
 * 对照设计文档的关键指标逐条断言。这些是"做没做到"的硬标准，
 * 与单元测试互补：单元测试验证逻辑，契约验证承诺。
 */
import { readdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const core = await import(join(ROOT, 'packages/core/src/index.ts'))
const uiNotes = await import(join(ROOT, 'packages/ui/src/notes.ts'))

const checks = []
async function check(name, fn) {
  try {
    const r = await fn()
    checks.push({ name, ok: true, detail: r ?? '' })
  } catch (err) {
    checks.push({ name, ok: false, detail: err.message })
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

// ── 需求 1：仪轨切分 + 组合 ─────────────────────────────
await check('单元库 120 个', async () => {
  assert(core.ALL_UNITS.length === 120, `实际 ${core.ALL_UNITS.length}`)
  return '120'
})

await check('六大类齐备', async () => {
  const want = { CLK: 18, BRD: 22, RSE: 26, RIT: 24, COL: 16, LIF: 14 }
  for (const [c, n] of Object.entries(want)) {
    const got = core.unitsByCategory(c).length
    assert(got === n, `${c} 期望 ${n} 实际 ${got}`)
  }
  return 'CLK18 BRD22 RSE26 RIT24 COL16 LIF14'
})

await check('单元库自检零问题', async () => {
  const p = core.validateLibrary()
  assert(p.length === 0, p.join('; '))
  return '通过'
})

await check('堂规可覆盖单元（组合能力）', async () => {
  const profile = {
    ...core.TEMPLE_DEFAULT,
    overrides: [
      { target: 'LIF.SIT_ZAZEN', enabled: false },
      { target: 'RIT.WALK_CIRCLE', variant: 'lay' },
    ],
  }
  const day = core.standardDay(1, [
    {
      name: 'x',
      start: 3600,
      segments: [{ unitId: 'LIF.SIT_ZAZEN' }, { unitId: 'RIT.WALK_CIRCLE' }],
    },
  ])
  const p = core.schedule({
    days: 1, dayPlans: [day], profile,
    compression: 0, mergePolicy: 'none', epoch: core.localMidnight(new Date()),
  })
  assert(!p.events.some((e) => e.unitId === 'LIF.SIT_ZAZEN'), '禁用未生效')
  assert(p.events.find((e) => e.unitId === 'RIT.WALK_CIRCLE').variant === 'lay', '变体未生效')
  return '禁用/变体均生效'
})

// ── 需求 2：闹钟 + 法器音 ─────────────────────────────
await check('每单元三条闹钟（预备/开始/结束）', async () => {
  const day = core.standardDay(1, [
    { name: 'x', start: 3600, segments: [{ unitId: 'RSE.CALL_START' }] },
  ])
  const p = core.schedule({
    days: 1, dayPlans: [day], profile: core.TEMPLE_DEFAULT,
    compression: 0, mergePolicy: 'none', epoch: core.localMidnight(new Date()),
  })
  assert(p.alarms.length === 3, `实际 ${p.alarms.length}`)
  const kinds = p.alarms.map((a) => a.kind).sort().join(',')
  assert(kinds === 'end,pre,start', kinds)
  return 'pre/start/end'
})

await check('法器音 16 种，语义齐备', async () => {
  const ids = Object.keys(core.AUDIO_SPECS)
  assert(ids.length === 16, `实际 ${ids.length}`)
  for (const id of ids) {
    assert(core.AUDIO_SPECS[id].meaning.length > 0, `${id} 无语义`)
  }
  return '16 种'
})

await check('磬=止，木鱼=起（声音身份编码）', async () => {
  assert(core.AUDIO_SPECS.qing.meaning.includes('止'))
  assert(core.AUDIO_SPECS.woodfish.meaning.includes('起'))
  assert(core.AUDIO_SPECS.woodfish.freq !== core.AUDIO_SPECS.board.freq)
  return '通过'
})

// ── 需求 3：家庭机动性 ───────────────────────────────
await check('lay 变体覆盖全部六大类', async () => {
  const missing = []
  for (const c of ['CLK', 'BRD', 'RSE', 'RIT', 'COL', 'LIF']) {
    const units = core.unitsByCategory(c)
    if (!units.some((u) => u.variants.lay)) missing.push(c)
  }
  assert(missing.length === 0, `缺少 lay 变体：${missing.join(',')}`)
  return '全覆盖'
})

await check('压缩守 min 下限且不压起止单元', async () => {
  const profile = {
    ...core.TEMPLE_DEFAULT,
    defaults: { ...core.TEMPLE_DEFAULT.defaults, compressionAllowed: 0.6 },
  }
  const day = core.standardDay(1, [
    {
      name: 'x', start: 3600,
      segments: [{ unitId: 'RSE.CALL_START' }, { unitId: 'LIF.SIT_ZAZEN' }],
    },
  ])
  const p = core.schedule({
    days: 1, dayPlans: [day], profile, compression: 0.6,
    mergePolicy: 'family', epoch: core.localMidnight(new Date()),
  })
  const call = p.events.find((e) => e.unitId === 'RSE.CALL_START')
  const zazen = p.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')
  assert(call.duration === 15, '起香被压缩')
  assert(zazen.duration < 1800, '坐禅未压缩')
  assert(zazen.duration >= core.requireUnit('LIF.SIT_ZAZEN').duration.min, '低于下限')
  return '通过'
})

// ── 需求 4：角色与旁白 ───────────────────────────────
await check('13 个执事全部有语音人格', async () => {
  for (const r of core.ALL_ROLES) {
    assert(core.VOICE_PROFILES[r], `${r} 缺语音参数`)
  }
  return `${core.ALL_ROLES.length} 个`
})

await check('旁白引原文口令', async () => {
  const day = core.standardDay(1, [
    { name: '早课香', start: 3600, segments: [{ unitId: 'RSE.CALL_START' }] },
  ])
  const p = core.schedule({
    days: 1, dayPlans: [day], profile: core.TEMPLE_DEFAULT,
    compression: 0, mergePolicy: 'none', epoch: core.localMidnight(new Date()),
  })
  const ns = core.narrate(p.events[0])
  assert(ns.length > 0, '无旁白')
  assert(ns[0].text.includes('打起精神来'), ns[0].text)
  return ns[0].text
})

await check('当值等只发声角色不发言', async () => {
  const day = core.standardDay(1, [
    { name: 'x', start: 3600, segments: [{ unitId: 'RSE.STOP_SILENCE' }] },
  ])
  const p = core.schedule({
    days: 1, dayPlans: [day], profile: core.TEMPLE_DEFAULT,
    compression: 0, mergePolicy: 'none', epoch: core.localMidnight(new Date()),
  })
  assert(core.narrate(p.events[0]).length === 0, '当值不应有文字旁白')
  return '静默'
})

// 登记的模板句：非逐字引文，但用原文词汇组装（依据见 docs/units-audit.md「修正记录」）
const TEMPLATED_UTTERANCES = {
  '坐。': '警策句，原书词汇（如「两边坐。」）组装，见 narrator.ts JIANXIANG_TEMPLATES',
}

await check('单元口令均原文逐字（模板句须显式登记）', async () => {
  // 核对口径与 scripts/units-audit.mjs 一致：
  // 以原书引号语句集为基准；归一化去空白标点；「某某」通配 1~8 字；
  // 归一化后 ≥4 字为子串即吻合，1~3 字须整句相等。
  const book = await readFile(join(ROOT, 'chantangyigui.md'), 'utf8')
  const PUNCT = /[\s\u3000，。、；：！？·—…～“”‘’《》〈〉「」『』（）()【】\[\]{}<>|/\\*#"'',.;:!?~]/gu
  const normU = (s) => s.replace(PUNCT, '')
  const QUOTES = [...book.matchAll(/“([^”]+)”|‘([^’]+)’/g)]
    .map((m) => normU(m[1] ?? m[2]))
    .filter(Boolean)
  const ok = (utter) => {
    const n = normU(utter)
    if (!n) return true
    if (Object.keys(TEMPLATED_UTTERANCES).some((k) => normU(k) === n)) return true
    if (n.includes('某某')) {
      const pat = new RegExp(n.replace('某某', '.{1,8}'), 'u')
      return QUOTES.some((q) => pat.test(q))
    }
    if (n.length >= 4) return QUOTES.some((q) => q.includes(n))
    return QUOTES.some((q) => q === n)
  }
  const bad = []
  for (const u of core.ALL_UNITS) {
    const roles = [...u.roles, ...Object.values(u.variants).flatMap((v) => v.roles ?? [])]
    for (const r of roles) {
      if (r.utterance && !ok(r.utterance)) bad.push(`${u.id}「${r.utterance}」`)
    }
    for (const s of [u.signals.start, u.signals.end]) {
      if (s.utterance && !ok(s.utterance)) bad.push(`${u.id}「${s.utterance}」`)
    }
    for (const v of Object.values(u.variants)) {
      for (const s of [v.signals?.start, v.signals?.end]) {
        if (s?.utterance && !ok(s.utterance)) bad.push(`${u.id}「${s.utterance}」`)
      }
    }
  }
  assert(bad.length === 0, `无原文出处且未登记的口令：${bad.join('，')}`)
  return `通过（登记模板句 ${Object.keys(TEMPLATED_UTTERANCES).length} 条）`
})

// ── 需求 5：停止与恢复 ───────────────────────────────
await check('三级中断模型齐备', async () => {
  const day = core.standardDay(1, [
    { name: 'x', start: 3600, segments: [{ unitId: 'LIF.SIT_ZAZEN' }] },
  ])
  const p = core.schedule({
    days: 1, dayPlans: [day], profile: core.TEMPLE_DEFAULT,
    compression: 0, mergePolicy: 'none', epoch: core.localMidnight(new Date()),
  })
  let s = core.createSession(p, core.localMidnight(new Date()))
  s = core.tick(p, s, p.events[0].start + 1000)
  for (const kind of ['L1', 'L2', 'L3']) {
    const i = core.interrupt(s, kind, 't', p.events[0].start + 2000)
    assert(i.interruptions.length === 1, `${kind} 未记录`)
    assert(i.cursor.unitIndex === s.cursor.unitIndex, `${kind} 丢失 cursor`)
  }
  return 'L1/L2/L3'
})

await check('恢复不补播（无遗漏提示）', async () => {
  const day = core.standardDay(1, [
    {
      name: 'x', start: 3600,
      segments: [
        { unitId: 'RSE.CALL_START' }, { unitId: 'RIT.WALK_CIRCLE' },
        { unitId: 'LIF.SIT_ZAZEN' },
      ],
    },
  ])
  const p = core.schedule({
    days: 1, dayPlans: [day], profile: core.TEMPLE_DEFAULT,
    compression: 0, mergePolicy: 'none', epoch: core.localMidnight(new Date()),
  })
  let s = core.createSession(p, core.localMidnight(new Date()))
  s = core.tick(p, s, p.events[0].start + 1000)
  s = core.interrupt(s, 'L2', '来电', p.events[0].start + 2000)
  const before = s.interruptions.length
  s = core.resume(p, s, p.events[2].start + 100)
  assert(s.interruptions.length === before, '恢复不应新增中断记录')
  const text = core.narrateResume(p.events[2])[0].text
  assert(!/错过|漏|未完成/.test(text), text)
  return '不补播'
})

// ── 需求 6：跨平台 ───────────────────────────────────
await check('核心包零运行时依赖', async () => {
  const src = join(ROOT, 'packages/core/src')
  const files = await collectFiles(src)
  for (const f of files) {
    const code = await readFile(f, 'utf8')
    const bad = code.match(/from\s+['"]([^.'"][^'"]*)['"]/g)
    if (bad) {
      for (const b of bad) {
        assert(!/node:/.test(b), `${f} 依赖了 node: 内置模块`)
        assert(!/from\s+['"]react|from\s+['"]vue/.test(b), `${f} 依赖了 UI 框架`)
      }
    }
  }
  return `${files.length} 个文件，无外部依赖`
})

// ── 需求 8：静音 ─────────────────────────────────────
await check('唯一允许的信息出口是闹钟', async () => {
  assert(core.ALLOWED_CHANNELS.length === 1, '允许多个通道')
  assert(core.ALLOWED_CHANNELS[0].kind === 'alarm')
  assert(core.ALLOWED_CHANNELS[0].escalate === false, '闹钟不得升级')
  return 'chan_unit only'
})

await check('10 类通道被明令禁止', async () => {
  assert(core.FORBIDDEN_CHANNELS.length === 10, `实际 ${core.FORBIDDEN_CHANNELS.length}`)
  for (const k of core.FORBIDDEN_CHANNELS) {
    assert(!core.isChannelAllowed(k), `${k} 未被禁止`)
  }
  return '10 类'
})

await check('启动即静音', async () => {
  const cfg = core.silentSessionConfig()
  assert(cfg.silent === true)
  assert(cfg.mixWithOthers === false)
  assert(cfg.duckOthers === false, '不应打扰其它 App')
  return 'playback/silent'
})

await check('界面约束覆盖四个场景', async () => {
  const screens = core.SCREEN_CONSTRAINTS.map((c) => c.screen)
  for (const s of ['now', 'alarm', 'completion', 'idle']) {
    assert(screens.includes(s), `缺 ${s}`)
  }
  return screens.join(',')
})

// ── 需求 9：历史记录 + 自动评估 ────────────────────────

await check('评估有六个维度且各有经典出处', async () => {
  assert(core.DIMENSION_KEYS.length === 6, `实际 ${core.DIMENSION_KEYS.length}`)
  for (const k of core.DIMENSION_KEYS) {
    const src = core.DIMENSION_SOURCES[k]
    assert(src && src.length > 10, `${k} 缺出处`)
  }
  const all = Object.values(core.DIMENSION_SOURCES).join('')
  assert(all.includes('止观'), '出处应引用止观类典籍')
  return '6 维，均引经典'
})

await check('评估不给百分比分数，只给等第', async () => {
  const plan = mkPlan()
  const a = core.assess(plan, runToEnd(plan))
  assert(['上', '中', '下', '未'].includes(a.grade), a.grade)
  assert(a.score === undefined, '不应有 score 字段')
  assert(a.rating === undefined, '不应有 rating 字段')
  return a.grade
})

await check('评估措辞只陈述现象，不含评价词', async () => {
  const plan = mkPlan()
  const a = core.assess(plan, runToEnd(plan))
  const banned = ['很好', '很差', '太差', '不错', '进步', '退步', '优秀', '失败']
  for (const d of a.dimensions) {
    for (const w of banned) {
      assert(!d.detail.includes(w), `${d.key} 含评价词「${w}」`)
    }
  }
  return '无评价词'
})

await check('评估静默：历史存储不含任何推送字段', async () => {
  const plan = mkPlan()
  const entry = core.entryFrom(plan, runToEnd(plan))
  for (const k of ['push', 'notify', 'toast', 'banner']) {
    assert(!(k in entry), `条目含推送字段 ${k}`)
    assert(!(k in entry.assessment), `评估含推送字段 ${k}`)
  }
  return '无推送字段'
})

await check('评估维度只取可观测项（无不可测维度）', async () => {
  const banned = ['悟性', '境界', '虔诚', '根器', '福德']
  for (const k of core.DIMENSION_KEYS) {
    for (const w of banned) {
      assert(!k.includes(w), `维度 ${k} 不可观测`)
    }
  }
  return '皆可测'
})

await check('历史可存取并按时间倒序', async () => {
  const mem = new Map()
  const storage = {
    async get(k) { return mem.has(k) ? mem.get(k) : null },
    async set(k, v) { mem.set(k, v) },
    async remove(k) { mem.delete(k) },
    async keys() { return [...mem.keys()] },
  }
  const store = core.createHistoryStore(storage)
  const plan = mkPlan()
  await store.append(core.entryFrom(plan, runToEnd(plan)))
  await store.append({ ...core.entryFrom(plan, runToEnd(plan)), id: 'later' })
  const list = await store.list()
  assert(list.length === 2, `实际 ${list.length}`)
  return `${list.length} 条`
})

await check('趋势需三次以上方成立', async () => {
  const plan = mkPlan()
  const entries = [0, 1, 2].map((d) => ({
    ...core.entryFrom(plan, runToEnd(plan)),
    id: `e${d}`,
    startedAt: d * 86400000,
  }))
  const points = core.buildTrend(entries)
  assert(core.hasTrend(points), '三条应构成趋势')
  assert(core.TREND_MIN === 3)
  const two = core.buildTrend(entries.slice(0, 2))
  assert(!core.hasTrend(two), '两条不应构成趋势')
  return '≥3'
})

await check('趋势只含自己的记录（无他人比较）', async () => {
  const plan = mkPlan()
  const entries = [0, 1, 2].map((d) => ({
    ...core.entryFrom(plan, runToEnd(plan)),
    id: `e${d}`,
    startedAt: d * 86400000,
  }))
  const points = core.buildTrend(entries)
  for (const p of points) {
    for (const k of ['rank', 'percentile', 'average', 'compare', 'leaderboard']) {
      assert(!(k in p), `趋势点含比较字段 ${k}`)
    }
  }
  return '无比较字段'
})

// ── 需求 10：禅修手记（跨端一致，见 ADR-007） ───────────

await check('手记四类文本齐备', async () => {
  assert(core.NOTE_FIELDS.length === 4, `实际 ${core.NOTE_FIELDS.length}`)
  return core.NOTE_FIELDS.join(',')
})

await check('自评分限定 1~5', async () => {
  const note = core.emptyNote('s1', 1000)
  assert(core.validateNote(note).length === 0)
  for (const bad of [0, 6, 3.5]) {
    assert(core.validateNote({ ...note, selfRating: bad }).length > 0, `应拒绝 ${bad}`)
  }
  return '1~5'
})

await check('手记与系统评估不合成总分', async () => {
  const note = { ...core.emptyNote('s1', 1), selfRating: 5 }
  const detail = uiNoteDetail(note, '上', 'x', [])
  assert(Object.keys(detail).length === 2, '应只有自述与观测两节')
  assert(!('total' in detail.self), '自述节不应有总分')
  assert(!('total' in detail.system), '观测节不应有总分')
  return '两节独立'
})

await check('自述与观测性质说明不同', async () => {
  const note = { ...core.emptyNote('s1', 1), selfRating: 3 }
  const detail = uiNoteDetail(note, '上', 'x', [])
  if (detail.self.note === detail.system.note) {
    throw new Error('自述与观测的性质说明不应相同')
  }
  assert(detail.self.title !== detail.system.title)
  return detail.self.title + ' / ' + detail.system.title
})

await check('空手记不展示自述节', async () => {
  const detail = uiNoteDetail(undefined, '上', 'x', [])
  assert(detail.self === null, '无手记时不应有自述节')
  return '正确'
})

await check('手记可挂在任意一次（补记往次）', async () => {
  const store = { notes: {} }
  const n = { ...core.emptyNote('old-session', 1), texts: { feeling: 'A', confusion: '', question: '', experience: '' } }
  const next = core.attachNote(store, n)
  assert(core.noteOf(next, 'old-session'), '应能挂在别的会话上')
  return '按 sessionId 关联'
})

await check('手记降级：文字始终可用', async () => {
  // 无录音、无转写时，文字输入仍应完整
  const caps = uiCapabilityNotice(false, false)
  assert(caps.message, '应给出说明')
  assert(!/MediaRecorder|SpeechRecognition/i.test(caps.message), '不应出现技术术语')
  return caps.message
})

await check('手记措辞不含评价词', async () => {
  const note = { ...core.emptyNote('s1', 1), selfRating: 5 }
  const labels = [1, 2, 3, 4, 5].map((r) => core.ratingLabel(r)).join('')
  const banned = ['很好', '很差', '优秀', '失败', '垃圾']
  for (const w of banned) {
    assert(!labels.includes(w), `自评分文案含评价词「${w}」`)
  }
  return '中性'
})

await check('手记导出格式跨端统一', async () => {
  const notes = { s1: { ...core.emptyNote('s1', 1), texts: { feeling: 'A', confusion: '', question: '', experience: '' } } }
  const doc = core.exportNotes(notes)
  assert(doc.format === 'chanxiu.notes', doc.format)
  const back = core.importNotes(JSON.parse(JSON.stringify(doc)))
  assert(back['s1'], '应能原样导入')
  return doc.format
})

await check('平台能力契约与实现分离', async () => {
  // core 不得包含任何平台 API
  const src = join(ROOT, 'packages/core/src')
  const files = await collectFiles(src)
  for (const f of files) {
    const code = await readFile(f, 'utf8')
    assert(!/MediaRecorder|SpeechRecognition|getUserMedia|indexedDB/.test(code),
      `${f} 含平台 API，应在 packages/platform`)
  }
  // platform 必须实现契约
  const platformFiles = await collectFiles(join(ROOT, 'packages/platform'))
  assert(platformFiles.length > 0, 'platform 包为空')
  return `${files.length} core 文件无平台 API`
})

// ── 需求 11：禅修心得点评（阿藏路由，见 ADR-008） ────────

const reviewNote = {
  ...core.emptyNote('s-review', 1000),
  texts: {
    feeling: '今天坐了四十分钟，比昨天稳',
    confusion: '中间老犯困，也走神',
    question: '腿麻得厉害，还能坚持吗',
    experience: '房间里有人走动',
  },
  selfRating: 3,
}

await check('点评三段齐备：问题、办法、好的地方', async () => {
  const r = core.buildReview(reviewNote, undefined, 2000)
  assert(Array.isArray(r.issues), '缺「有问题的地方」')
  assert(Array.isArray(r.remedies), '缺「解决办法」')
  assert(Array.isArray(r.merits), '缺「做得好的地方」')
  return `${r.issues.length}/${r.remedies.length}/${r.merits.length}`
})

await check('点评由一位人物主答并给出路由理由', async () => {
  const r = core.buildReview(reviewNote, undefined, 2000)
  assert(r.figureId, '应有主答人物')
  assert(r.figureTitle, '应有名号')
  assert(r.reason.length > 0, '应说明为什么请这一位')
  return `${r.figureTitle}（${r.figureRank}）`
})

await check('选人给得出线索，不凭感觉', async () => {
  const c = core.routeFigures(reviewNote)
  assert(c.length > 0, '应选出候选')
  for (const x of c) {
    assert(x.hits.length > 0, `${x.figure.title} 没有给出命中线索`)
  }
  return c[0].hits[0]
})

await check('引语带出处，不空口引', async () => {
  const r = core.buildReview(reviewNote, undefined, 2000)
  const quoted = [...r.issues, ...r.remedies, ...r.merits].filter((p) => p.quote)
  for (const p of quoted) {
    assert(p.source && p.source.length > 0, '引语必须有出处')
  }
  return `${quoted.length} 条引语皆带出处`
})

await check('材料没覆盖的要点破，不硬编', async () => {
  const r = core.buildReview(
    { ...reviewNote, texts: { ...reviewNote.texts, question: '量子力学与佛法是否相容' } },
    undefined, 2000,
  )
  assert(r.gaps.length > 0, '应点明材料未及')
  assert(r.gaps.some((g) => g.includes('未')), '应说明未覆盖')
  return r.gaps[0]
})

await check('点评措辞不含评价词', async () => {
  const r = core.buildReview(reviewNote, undefined, 2000)
  const text = [r.reason, ...r.issues, ...r.remedies, ...r.merits]
    .map((p) => (typeof p === 'string' ? p : p.gist))
    .join('')
  for (const w of ['很好', '很差', '优秀', '失败', '垃圾', '你应该']) {
    assert(!text.includes(w), `点评含评价词「${w}」`)
  }
  return '中性'
})

await check('点评可挂在任意一次（按 sessionId 关联）', async () => {
  const r = core.buildReview(reviewNote, undefined, 2000)
  const store = core.attachReview({}, r)
  assert(core.reviewOf(store, 's-review'), '应能挂在别的会话上')
  return '按 sessionId 关联'
})

await check('修学账只记自己，不与他人比较', async () => {
  const r = core.buildReview(reviewNote, undefined, 2000)
  const s = core.practiceSummary([r])
  assert(s.reviews === 1, '应数出记录数')
  assert(s.streak >= 1, '应数出连续天数')
  assert(!('compare' in s) && !('average' in s), '不应有比较字段')
  return `${s.reviews} 篇 / ${s.streak} 天`
})

await check('点评导出格式跨端统一', async () => {
  const r = core.buildReview(reviewNote, undefined, 2000)
  const doc = core.exportReviews(core.attachReview({}, r))
  assert(doc.format === 'chanxiu.reviews', doc.format)
  const back = core.importReviews(JSON.parse(JSON.stringify(doc)))
  assert(back['s-review'], '应能原样导入')
  return doc.format
})

await check('委托书带记录与初选人物（交阿藏复核）', async () => {
  const r = core.buildReview(reviewNote, undefined, 2000)
  const d = core.buildDelegation(reviewNote, r)
  assert(d.includes('犯困'), '应带上原始记录')
  assert(d.includes(r.figureTitle), '应带上初选人物供复核')
  return '可交阿藏'
})

await check('人物 Skill 库随产物分发（App 内置）', async () => {
  const file = join(ROOT, 'apps/web/dist/skills/figures.json')
  assert(existsSync(file), '产物里应有 skills/figures.json')
  const doc = JSON.parse(await readFile(file, 'utf8'))
  assert(doc.format === 'chanxiu.skills', doc.format)
  assert(doc.router?.skill, '应含路由者（阿藏）')
  const n = Object.keys(doc.figures ?? {}).length
  assert(n >= 100, `人物应不少于 100 位，实际 ${n}`)
  return `${n} 位人物 + 路由`
})

await check('不预置任何点评服务地址', async () => {
  const src = await readFile(join(ROOT, 'apps/web/src/store.ts'), 'utf8')
  assert(/llmBaseUrl:\s*''/.test(src), '默认地址应为空')
  const appFiles = await collectFiles(join(ROOT, 'apps/web/src'))
  for (const f of appFiles) {
    const code = await readFile(f, 'utf8')
    assert(!/https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(code), `${f} 里出现了预置的服务地址`)
  }
  return '发到哪里由用户自己填'
})

await check('未配置时不发请求（点评可离线）', async () => {
  // 离线初评不依赖网络：核心路径不碰 fetch
  const coreFiles = await collectFiles(join(ROOT, 'packages/core/src'))
  for (const f of coreFiles) {
    const code = await readFile(f, 'utf8')
    assert(!/\bfetch\s*\(/.test(code), `${f} 不该发网络请求`)
  }
  const r = core.buildReview(reviewNote, undefined, 2000)
  assert(r.figureId && r.reason, '离线也该能出点评')
  return '离线初评不依赖网络'
})

// ── 架构不变式（见 docs/ARCHITECTURE.md） ─────────────────

await check('依赖单向：core 不依赖 ui/platform/apps', async () => {
  const src = join(ROOT, 'packages/core/src')
  const files = await collectFiles(src)
  for (const f of files) {
    const code = await readFile(f, 'utf8')
    assert(!/from\s+['"][^'"]*(packages\/(ui|platform)|apps\/)/.test(code),
      `${f} 反向依赖上层，应移出 core`)
  }
  return `${files.length} core 文件依赖方向正确`
})

await check('依赖单向：ui 不依赖 apps/platform', async () => {
  const src = join(ROOT, 'packages/ui/src')
  const files = await collectFiles(src)
  for (const f of files) {
    const code = await readFile(f, 'utf8')
    assert(!/from\s+['"][^'"]*(packages\/platform|apps\/)/.test(code),
      `${f} 不应依赖 platform 或 apps`)
  }
  return `${files.length} ui 文件依赖方向正确`
})

await check('app 层不残留超大文件（上帝文件）', async () => {
  // 见 ARCHITECTURE 第九节：单文件超过 800 行说明职责过载
  const roots = [join(ROOT, 'apps/web/src'), join(ROOT, 'packages')]
  const big = []
  for (const root of roots) {
    for (const f of await collectFiles(root)) {
      if (f.includes('/test/')) continue
      const code = await readFile(f, 'utf8')
      const lines = code.split('\n').length
      if (lines > 800) big.push(`${f.replace(ROOT + '/', '')} ${lines} 行`)
    }
  }
  assert(big.length === 0, `文件过大：${big.join('、')}（应按职责拆分）`)
  return '无超过 800 行的源码文件'
})

await check('三端壳的 web 产物同源', async () => {
  // Android 壳把 web 产物拷进 assets，桌面壳打进 Resources/app/web/dist。
  // 两者必须是同一份构建产物——否则「同一功能不同表现」。
  const distMain = join(ROOT, 'apps/web/dist/apps/web/src/main.js')
  assert(existsSync(distMain), '先构建：node scripts/build.mjs')

  // Android：build.gradle 声明了 copyWeb 任务
  const gradle = await readFile(join(ROOT, 'apps/android/app/build.gradle'), 'utf8')
  assert(gradle.includes('copyWeb'), 'Android 未声明 copyWeb 任务')
  assert(gradle.includes('apps/web/dist'), 'Android 未从 apps/web/dist 取产物')

  // 桌面：main.js 优先用打包内的 web/dist，开发时回退仓库
  const desktop = await readFile(join(ROOT, 'apps/desktop/main.js'), 'utf8')
  assert(desktop.includes("join(__dirname, 'web', 'dist')"),
    '桌面壳未指向打包内的 web/dist')

  // 三端壳的页面入口必须一致
  const html = await readFile(join(ROOT, 'apps/web/dist/index.html'), 'utf8')
  const entry = /src="([^"]*main\.js)"/.exec(html)?.[1]
  assert(entry, 'dist/index.html 找不到入口脚本')
  assert(entry.includes('apps/web/src/main.js'), `入口路径异常：${entry}`)
  return `入口 ${entry}`
})

await check('三端品牌与主题色一致', async () => {
  // 配色改过之后，壳层的 theme-color / 背景色必须跟着改，
  // 否则装到手机上闪一下旧底色（曾出现 #0D0B09 残留在 8 处）。
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  // 基准取**默认主题**的底色（现在是墨夜），不是 CSS 里第一个 --bg-1
  const html = await readFile(join(ROOT, 'apps/web/index.html'), 'utf8')
  const def = /<html[^>]*data-theme="(\w+)"/.exec(html)?.[1]
  assert(def, 'index.html 的 <html> 上没有 data-theme')
  const block = new RegExp(`:root\\[data-theme='${def}'\\]\\s*\\{([\\s\\S]*?)\\n\\}`).exec(css)
  assert(block, `styles.css 找不到默认主题 ${def} 的 token 块`)
  const m = /--bg-1:\s*(#[0-9A-Fa-f]{6})/.exec(block[1])
  assert(m, `默认主题 ${def} 找不到 --bg-1`)
  const base = m[1]

  const targets = [
    'apps/web/index.html',
    'apps/web/manifest.webmanifest',
    'apps/desktop/main.js',
    'apps/android/app/src/main/res/values/themes.xml',
    'apps/android/app/src/main/java/com/chanxiu/app/MainActivity.java',
  ]
  for (const t of targets) {
    const code = await readFile(join(ROOT, t), 'utf8')
    const lower = code.toLowerCase()
    // Java 用 ARGB 整数形式（0xFF16132F），其余用 #16132F
    const hex = base.slice(1).toLowerCase()
    const ok = lower.includes(base.toLowerCase()) || lower.includes(`0xff${hex}`)
    assert(ok, `${t} 未使用当前底色 ${base}`)
  }
  return `三端统一底色 ${base}（默认主题 ${def}）`
})


await check('设计系统：六套主题齐备，各有所指', async () => {
  // 六套主题不是同一个东西换个亮度，每一套都从禅门里取一个具体的东西：
  //   晨光 宣纸的冷白 / 墨夜 松烟墨旧纸 / 夜修 夜空深水
  //   黄檗 寺院土墙老柏 / 汝窑 宋瓷天青釉 / 枯木 枯山水木石
  const THEMES = ['dawn', 'ink', 'night', 'huangbo', 'ruyao', 'kumoku']
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  for (const t of THEMES) {
    assert(css.includes(`[data-theme='${t}']`), `缺主题 ${t}`)
  }
  assert(/prefers-color-scheme:\s*dark/.test(css), '缺系统偏好兜底')
  assert(/--accent:[^;]+;/.test(css), '缺强调色')
  // 每个语义色在每套主题里都要给值
  for (const v of ['--bg-1', '--ink', '--ink-dim', '--ink-faint', '--accent', '--accent-2', '--accent-3', '--accent-4']) {
    const n = (css.match(new RegExp(v.replace('-', '\\-') + ':', 'g')) || []).length
    assert(n >= THEMES.length, `${v} 只定义了 ${n} 次（${THEMES.length} 套主题需各一份）`)
  }
  // 主题清单、类型、首屏内联脚本都要认全六套
  const theme = await readFile(join(ROOT, 'apps/web/src/theme.ts'), 'utf8')
  for (const t of THEMES) {
    assert(theme.includes(`'${t}'`), `theme.ts 不认主题 ${t}`)
  }
  const html = await readFile(join(ROOT, 'apps/web/index.html'), 'utf8')
  for (const t of THEMES) {
    assert(html.includes(`'${t}'`), `index.html 的首屏脚本不认主题 ${t}（会闪一下白底）`)
  }
  // 设置页要有色样卡片：光看名字分不出深底的几套
  const view = await readFile(join(ROOT, 'apps/web/src/settings-view.ts'), 'utf8')
  assert(view.includes('theme-grid'), '设置页没有主题色样卡片')
  assert(view.includes('THEME_SWATCH'), '设置页没有取主题色样')
  return '晨光 + 墨夜 + 夜修 + 黄檗 + 汝窑 + 枯木'
})

await check('深色主题不刺眼：强调色饱和度有上限', async () => {
  // 「深色底 + 霓虹彩色」是深色 UI 最常见的模板观感：
  // 珊瑚粉 / 亮蓝 / 亮金 / 亮青，全是 S80% 以上的纯度，
  // 在暖褐底上互相打架，看着像霓虹招牌而不像夜里的书斋。
  //
  // Apple color.md：深色环境下颜色本身就显得亮而饱和，要主动压下来。
  // 这里用饱和度当闸门：墨夜的强调色一律不得超过 S70%。
  // （判据不是审美，是可测的——S100% 的 #FF8878 就是霓虹，
  //   S62% 的 #D96A5C 是同一支朱丹压暗后的样子。）
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  // 深色主题：墨夜、夜修、枯木（亮底主题不受此限——亮底上需要更饱和才够分量）
  const DEEP = ['ink', 'night', 'kumoku']
  const sat = (hex) => {
    const n = hex.replace('#', '')
    const rgb = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    const max = Math.max(...rgb)
    const min = Math.min(...rgb)
    const l = (max + min) / 2
    if (max === min) return 0
    const d = max - min
    return (l > 0.5 ? d / (2 - max - min) : d / (max + min)) * 100
  }
  const out = []
  for (const t of DEEP) {
    const start = css.indexOf(`:root[data-theme='${t}']`)
    assert(start > 0, `缺主题 ${t}`)
    // 主题块到下一个主题块为止
    const rest = css.slice(start + 10)
    const nextIdx = rest.search(/:root\[data-theme='/)
    const block = nextIdx > 0 ? rest.slice(0, nextIdx) : rest
    for (const v of ['--accent', '--accent-2', '--accent-3', '--accent-4']) {
      const m = new RegExp(v + ':\\s*(#[0-9A-Fa-f]{6})').exec(block)
      assert(m, `${t} 主题找不到 ${v}`)
      const s = sat(m[1])
      assert(s <= 70, `${t} ${v} ${m[1]} 饱和度 S${s.toFixed(0)}% 超上限 70%（会变回霓虹观感）`)
      out.push(`${t}.${v} S${s.toFixed(0)}%`)
    }
  }
  return out.join(' / ')
})

await check('设计系统：默认主题是墨夜', async () => {
  const html = await readFile(join(ROOT, 'apps/web/index.html'), 'utf8')
  assert(/<html[^>]*data-theme="ink"/.test(html), 'index.html 的 <html> 未默认 data-theme="ink"')
  // 首屏内联脚本：读设置、套上，否则会闪白
  assert(/chanxiu\.theme/.test(html), 'index.html 没有读主题设置')
  const theme = await readFile(join(ROOT, 'apps/web/src/theme.ts'), 'utf8')
  assert(/DEFAULT_THEME[^=]*=\s*'ink'/.test(theme), 'theme.ts 的默认主题不是墨夜')
  return '墨夜'
})

await check('设计系统：正文对比度达标（≥4.5:1，三套主题各算一遍）', async () => {
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  const lum = (hex) => {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
  }
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
    return (x + 0.05) / (y + 0.05)
  }
  // 每一套主题各自的 token 块
  const blocks = {
    dawn: css.slice(0, css.indexOf(":root[data-theme='ink']")),
    ink: css.slice(css.indexOf(":root[data-theme='ink']"), css.indexOf(":root[data-theme='night']")),
    night: css.slice(css.indexOf(":root[data-theme='night']"), css.indexOf('/* 无 JS 时')),
  }
  const out = []
  for (const [name, block] of Object.entries(blocks)) {
    const grab = (v) => {
      const m = new RegExp(v + ':\\s*(#[0-9A-Fa-f]{6})').exec(block)
      return m ? m[1] : null
    }
    const bg = grab('--bg-1')
    assert(bg, `${name} 主题找不到 --bg-1`)
    for (const [v, min] of [['--ink', 4.5], ['--ink-dim', 4.5], ['--ink-faint', 4.5],
      ['--accent', 3.0], ['--accent-2', 3.0], ['--accent-3', 3.0], ['--accent-4', 3.0]]) {
      const c = grab(v)
      assert(c, `${name} 主题找不到 ${v}`)
      const r = ratio(c, bg)
      assert(r >= min, `${name} 主题 ${v} ${c} 对底色 ${bg} 只有 ${r.toFixed(2)}:1（需 ≥${min}:1）`)
    }
    out.push(`${name} ${bg}`)
  }
  return out.join(' / ')
})

/** 旧版单主题对比度检查（保留逻辑，仅供对照） */
await check('_unused: 单主题对比度', async () => {
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  const light = css.slice(0, css.indexOf(":root[data-theme='ink']"))
  const grab = (name) => {
    const m = new RegExp(name + ':\\s*(#[0-9A-Fa-f]{6})').exec(light)
    return m ? m[1] : null
  }
  const lum = (hex) => {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
  }
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
    return (x + 0.05) / (y + 0.05)
  }
  const bg = grab('--bg-1')
  const checks = [
    ['--ink', 4.5], ['--ink-dim', 4.5], ['--ink-faint', 4.5],
    ['--accent', 3.0], ['--accent-2', 3.0], ['--accent-3', 3.0], ['--accent-4', 3.0],
  ]
  const out = []
  for (const [name, min] of checks) {
    const c = grab(name)
    assert(c, `styles.css 找不到 ${name}`)
    const r = ratio(c, bg)
    assert(r >= min, `${name} ${c} 对 --bg-1 ${bg} 只有 ${r.toFixed(2)}:1（需 ≥${min}:1）`)
    out.push(`${name} ${r.toFixed(1)}`)
  }
  return out.join(' / ')
})

await check('设计系统：动效可关闭，尊重减弱动效偏好', async () => {
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  assert(/prefers-reduced-motion:\s*reduce/.test(css), '缺 prefers-reduced-motion 处理')
  assert(/prefers-color-scheme:\s*dark/.test(css), '缺深色主题')
  return '可关闭'
})

await check('设计系统：键盘焦点可见（桌面可用）', async () => {
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  assert(/:focus-visible/.test(css), '缺 :focus-visible 焦点样式')
  assert(/outline:\s*2px/.test(css), '焦点轮廓太弱')
  return 'focus-visible 可见'
})

await check('设计系统：文字不靠颜色单独表意（等第/状态带字）', async () => {
  const detail = await readFile(join(ROOT, 'apps/web/src/detail-view.ts'), 'utf8')
  assert(detail.includes('gradeClass'), '等第未按语义着色')
  assert(detail.includes('stateClass'), '维度状态未按语义着色')
  // 着色之外仍要有文字：等第本身就是「上/中/下」，状态是「安/略/昏/乱」
  const ui = await readFile(join(ROOT, 'packages/ui/src/history.ts'), 'utf8')
  assert(ui.includes('grade'), '等第缺文字形态')
  return '等第/状态都有文字 + 颜色'
})


await check('设计系统：支香各有其色（时间单位可视）', async () => {
  const ui = await readFile(join(ROOT, 'packages/ui/src/screens.ts'), 'utf8')
  assert(ui.includes('scentClassOf'), '缺香色映射')
  for (const t of ['早', '午', '晚', '养']) {
    assert(ui.includes(`'${t}'`), `缺「${t}」的香色`)
  }
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  for (const c of ['scent-早', 'scent-午', 'scent-晚', 'scent-养']) {
    assert(css.includes(`.${c}`), `styles.css 缺 ${c}`)
  }
  return '早/午/晚/养息 各一色'
})


await check('语料：三位语气齐备，且每位人物都能说得出「怎么办」', async () => {
  const { REVIEW_FIGURES } = await import(join(ROOT, 'packages/core/src/index.ts'))
  const thin = []
  for (const f of REVIEW_FIGURES) {
    const c = { critique: 0, remedy: 0, affirm: 0 }
    for (const s of f.sayings) c[s.tone] = (c[s.tone] ?? 0) + 1
    // 每类至少 2 条——点评面板的三段不能有整段空掉，也不该只剩一条
    if (c.critique < 2 || c.remedy < 2 || c.affirm < 2) {
      thin.push(`${f.title}(问${c.critique} 办${c.remedy} 夸${c.affirm})`)
    }
  }
  assert(thin.length === 0, `语料偏薄（三段会有空段）：${thin.join('、')}`)
  return `${REVIEW_FIGURES.length} 位人物，三段齐全`
})

await check('语料：每条引文都带标准主题（路由靠它）', async () => {
  const { REVIEW_FIGURES } = await import(join(ROOT, 'packages/core/src/index.ts'))
  const missing = []
  for (const f of REVIEW_FIGURES) {
    for (const s of f.sayings) {
      if (!s.topics || s.topics.length === 0) missing.push(`${f.title}／${s.topic}`)
    }
  }
  assert(missing.length === 0, `缺标准主题：${missing.slice(0, 5).join('、')}`)
  return '全部有标准主题'
})

await check('语料：引文逐字（回原书核对）', async () => {
  const doc = await readFile(join(ROOT, 'docs/review-figures-audit.md'), 'utf8')
  const m = /核对结果：(\d+) \/ (\d+) 条逐字命中/.exec(doc)
  assert(m, '审计报告里没有核对结果')
  assert(m[1] === m[2], `有 ${Number(m[2]) - Number(m[1])} 条未逐字命中`)
  return `${m[1]} / ${m[2]} 逐字命中`
})


await check('仪轨：每个动作都有「为何如此」，引文逐字回原书核对', async () => {
  // 用户要的是「禅堂仪轨的每个动作，增加原因解释——为何这么做、
  // 要达到的目的和效果」。所以每个单元都必须有释义，缺一条就是漏了一个动作。
  //
  // 底线在引文：标为「原书自陈」的 quote 必须逐字命中《禅七仪规》。
  // 释义最大的风险是把通说冒充原话——逐字对不上，读者就分不清
  // 哪句是祖师的、哪句是我们加的。
  const audit = await readFile(join(ROOT, 'docs/why-audit.md'), 'utf8')
  const m = /单元释义：(\d+) \/ (\d+) 个单元都有/.exec(audit)
  assert(m, '释义审计报告里没有覆盖数据')
  assert(m[1] === m[2], `有 ${Number(m[2]) - Number(m[1])} 个单元没有释义`)

  const q = /引文逐字命中：(\d+) \/ (\d+)/.exec(audit)
  assert(q, '释义审计报告里没有引文核对数据')
  assert(q[1] === q[2], `有 ${Number(q[2]) - Number(q[1])} 条引文未逐字命中`)

  // 依据分级必须三种都在，且界面把依据标出来
  const b = /原书自陈 (\d+) · 禅门通说 (\d+) · 今用解读 (\d+)/.exec(audit)
  assert(b, '审计报告里没有依据分级数据')
  assert(Number(b[1]) > 0, '没有一条「原书自陈」——释义全成了自己的话')
  assert(Number(b[2]) > 0, '没有一条「禅门通说」')
  assert(Number(b[3]) > 0, '没有一条「今用解读」')

  const view = await readFile(join(ROOT, 'apps/web/src/library-view.ts'), 'utf8')
  assert(view.includes('basis-'), '界面没有标出依据等级')
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  for (const k of ['basis-text', 'basis-tradition', 'basis-app']) {
    assert(css.includes(`.${k}`), `样式里缺 ${k}（三种依据要看起来不一样）`)
  }
  return `${m[1]} 单元全有 · 引文 ${q[1]}/${q[2]} 逐字命中`
})

await check('主题：切换会落到 <html data-theme>，且三套名都认', async () => {
  const theme = await readFile(join(ROOT, 'apps/web/src/theme.ts'), 'utf8')
  for (const t of ['dawn', 'ink', 'night', 'auto']) {
    assert(theme.includes(`'${t}'`), `主题表缺 ${t}`)
  }
  assert(/setAttribute\('data-theme'/.test(theme), '没有把主题写到 <html> 上')
  assert(/localStorage/.test(theme), '主题没有落盘')
  const settings = await readFile(join(ROOT, 'apps/web/src/settings-view.ts'), 'utf8')
  assert(settings.includes('data-theme-opt'), '设置页没有主题选择器')
  const domain = await readFile(join(ROOT, 'apps/web/src/settings-domain.ts'), 'utf8')
  assert(/setTheme/.test(domain), '设置页没有接上主题切换')
  return '晨光 / 墨夜 / 夜修 / 跟随系统'
})

await check('主题：首屏不闪白（内联脚本先定主题）', async () => {
  const html = await readFile(join(ROOT, 'apps/web/index.html'), 'utf8')
  // 内联脚本必须在 stylesheet 之后、body 之前
  const cssAt = html.indexOf('rel="stylesheet"')
  const scriptAt = html.indexOf('chanxiu.theme')
  const bodyAt = html.indexOf('<body')
  assert(cssAt > 0 && scriptAt > cssAt, '内联脚本要在样式表之后')
  assert(scriptAt < bodyAt, '内联脚本要在 <body> 之前（否则会闪）')
  return '首屏即定主题'
})


await check('图标：禅宗圆相，无十字，黑金与金黄两版齐备', async () => {
  const icon = await readFile(join(ROOT, 'apps/web/icon.svg'), 'utf8')
  // 圆相：一条闭合的环带路径
  assert(/<path d="M[^"]*"/.test(icon), '图标里没有圆相路径')
  assert(icon.includes('#E8B54A'), '黑金版缺少金黄描边色')
  assert(icon.includes('#012B36'), '黑金版缺少墨夜底色')
  // 十字已被去掉：不得出现横竖相交的十字笔
  const strokes = icon.match(/<path[^>]*stroke="[^"]*"[^>]*\/>/g) ?? []
  for (const st of strokes) {
    assert(!/d="M[^"]*V[^"]*"/.test(st) && !/d="M[^"]*H[^"]*"/.test(st),
      `图标里还有十字笔画：${st.slice(0, 60)}`)
  }
  // 金黄版：同一套元素，只换主色
  const gold = await readFile(join(ROOT, 'apps/web/icon-gold.svg'), 'utf8')
  assert(gold.includes('#012B36'), '金黄版缺少墨黑描边色')
  assert(gold.includes('#E8B54A'), '金黄版缺少金黄底色')
  const shapeOf = (t) => (t.match(/d="(M[^"]*)"/) ?? [])[1]
  assert(shapeOf(icon) === shapeOf(gold), '两版图形的圆相不一致（应只换主色）')

  // 圆相的形制（用户定的）：
  //   - 中心留白，不放任何东西——「内部留白是无，不能塞满」
  //   - 笔画要粗：环带 ~27px，太细在 24~40px 小尺寸上就散了
  //   - 外径不变（构图与 maskable 安全区）
  //
  // 这里量的是环带宽度：取圆相路径的顶点，算到圆心的半径范围。
  const bandOf = (t) => {
    const d = /<path d="([^"]+)"/.exec(t)?.[1]
    if (!d) return null
    const pts = (d.match(/-?\d+\.?\d*\s+-?\d+\.?\d*/g) ?? []).map((s) => {
      const [a, b] = s.trim().split(/\s+/)
      return [Number(a), Number(b)]
    })
    if (pts.length < 10) return null
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    // 按角度分桶量每一段的带宽，取中位数——
    // 全局极差会被起笔的顿挫拉大，量不出「典型笔画有多粗」
    const buckets = new Map()
    for (const [x, y] of pts) {
      const ang = (Math.atan2(y - cy, x - cx) * 180) / Math.PI
      const key = Math.floor(((ang + 360) % 360) / 15)
      const r = Math.hypot(x - cx, y - cy)
      const b = buckets.get(key) ?? []
      b.push(r)
      buckets.set(key, b)
    }
    const bands = [...buckets.values()].map((rs) => Math.max(...rs) - Math.min(...rs)).sort((a, b) => a - b)
    const median = bands[Math.floor(bands.length / 2)]
    const rs = pts.map(([x, y]) => Math.hypot(x - cx, y - cy))
    return { min: Math.min(...rs), max: Math.max(...rs), band: median }
  }

  // 中心不能有东西：只允许起笔那一个墨痕（它在圆周上，不在圆心）
  const circles = [...icon.matchAll(
    /<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="(#\w+)"/g)]
  for (const m of circles) {
    const cx = Number(m[1]), cy = Number(m[2]), r = Number(m[3])
    const atCenter = Math.abs(cx - 256) < 12 && Math.abs(cy - 256) < 12 && r >= 12
    assert(!atCenter, '圆心又放东西了——内部留白是无，不放任何具象物')
  }

  const band = bandOf(icon)
  assert(band, '读不出圆相的环带')
  assert(band.band >= 24, `环带只有 ${band.band.toFixed(1)}px，太细（小尺寸上会散），需 ≥24px`)
  assert(band.max <= 170, `外径 ${band.max.toFixed(1)} 太大，会出 maskable 安全区`)

  // 起笔的墨痕要退成半透明，别喧宾夺主
  const startDot = /<circle cx="[\d.]+" cy="[\d.]+" r="[\d.]+" fill="#\w+" fill-opacity="([\d.]+)"/.exec(icon)
  assert(startDot, '起笔的墨痕没有退成半透明')
  assert(Number(startDot[1]) <= 0.6, `起笔墨痕不透明度 ${startDot[1]} 太高，会喧宾夺主`)

  // 两版只换主色，不换元素
  const bandGold = bandOf(gold)
  assert(bandGold, '读不出金黄版的环带')
  assert(Math.abs(bandGold.band - band.band) < 1, '两版环带宽度不一致（应只换主色）')

  return `圆相 · 环带 ${band.band.toFixed(0)}px · 中心留白 · 黑金 + 金黄`
})

await check('图标：各端资产齐备且引用正确', async () => {
  const html = await readFile(join(ROOT, 'apps/web/index.html'), 'utf8')
  // iOS 的 apple-touch-icon 不支持 SVG，必须是 PNG
  const touch = /<link rel="apple-touch-icon" href="([^"]+)"/.exec(html)?.[1]
  assert(touch, 'index.html 缺 apple-touch-icon')
  assert(touch.endsWith('.png'), `apple-touch-icon 用了 SVG（iOS 不认）：${touch}`)
  assert(existsSync(join(ROOT, 'apps/web', touch)), `apple-touch-icon 文件不存在：${touch}`)

  const manifest = JSON.parse(await readFile(join(ROOT, 'apps/web/manifest.webmanifest'), 'utf8'))
  const srcs = manifest.icons.map((i) => i.src)
  assert(srcs.includes('./icon.svg'), 'manifest 缺 icon.svg')
  assert(srcs.includes('./icon-gold.svg'), 'manifest 缺金黄版')
  for (const s of srcs) {
    assert(existsSync(join(ROOT, 'apps/web', s)), `manifest 引用了不存在的图标：${s}`)
  }

  // Android adaptive icon：前景矢量 + 背景色
  const fg = await readFile(
    join(ROOT, 'apps/android/app/src/main/res/drawable/ic_launcher_foreground.xml'), 'utf8')
  assert(fg.includes('android:viewportWidth="108"'), 'Android 前景的坐标系不对')
  assert(fg.includes('#E8B54A'), 'Android 前景缺金黄描边')
  const bg = await readFile(
    join(ROOT, 'apps/android/app/src/main/res/values/ic_launcher_background.xml'), 'utf8')
  assert(bg.includes('#012B36'), 'Android 背景色与黑金版不一致')

  // iOS：1024 PNG 两张
  const assets = join(ROOT, 'apps/ios/Chanxiu/Chanxiu/Assets.xcassets')
  assert(existsSync(join(assets, 'AppIcon.appiconset/AppIcon-1024-black.png')), 'iOS 缺黑金 1024 图标')
  assert(existsSync(join(assets, 'AppIconGold.appiconset/AppIcon-1024-gold.png')), 'iOS 缺金黄 1024 图标')
  // 备用图标要在 Info.plist 里声明，否则系统不认
  const plist = await readFile(join(ROOT, 'apps/ios/Chanxiu/Chanxiu/Info.plist'), 'utf8')
  assert(plist.includes('AppIconGold'), 'Info.plist 未声明备用图标 AppIconGold')
  return 'Web / Android / iOS 齐备'
})


await check('壳层底色与主题一致（不残留旧主题色）', async () => {
  // 壳里硬编码的底色若忘了改，启动时会闪一下旧主题——
  // 曾出现 iOS 壳写着 #16132F（暮色寺院时期的紫黑）而主题早已改成墨夜
  const html = await readFile(join(ROOT, 'apps/web/index.html'), 'utf8')
  const def = /<html[^>]*data-theme="(\w+)"/.exec(html)?.[1]
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  const blockText = new RegExp(`:root\\[data-theme='${def}'\\]\\s*\\{([\\s\\S]*?)\\n\\}`).exec(css)
  const base = /--bg-1:\s*(#[0-9A-Fa-f]{6})/.exec(blockText[1])[1]
  const hex = base.toLowerCase()   // 带 #，与下面算出的 got 同形

  // iOS 壳里 UIColor 的分量写法
  const ios = await readFile(
    join(ROOT, 'apps/ios/Chanxiu/Chanxiu/ViewController.swift'), 'utf8')
  const m = /UIColor\(red:\s*([\d.]+)\s*\/\s*255\.0,\s*green:\s*([\d.]+)\s*\/\s*255\.0,\s*blue:\s*([\d.]+)\s*\/\s*255\.0/.exec(ios)
  assert(m, 'iOS 壳里找不到 UIColor 的底色写法')
  const got = ('#' + [1, 2, 3]
    .map((i) => Math.round(Number(m[i])).toString(16).padStart(2, '0'))
    .join('')).toLowerCase()
  assert(got === hex, `iOS 壳底色 ${got} 与主题 ${base} 不一致（启动会闪旧底色）`)

  // 文档里也不该留旧色
  const readme = await readFile(join(ROOT, 'apps/android/README.md'), 'utf8')
  assert(!readme.includes('#16132F'), 'apps/android/README.md 还写着旧主题色 #16132F')
  return `${base} 三处一致`
})


await check('跨端一致：各端底色与当前主题相同', async () => {
  // 壳层底色散落在 5 个文件里，改主题色时漏一处就闪一下旧底色。
  // 曾经 iOS 壳写着 #16132F（暮色寺院时期的紫黑）而主题早已是墨夜。
  const html = await readFile(join(ROOT, 'apps/web/index.html'), 'utf8')
  const def = /<html[^>]*data-theme="(\w+)"/.exec(html)?.[1]
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  const blockText = new RegExp(`:root\\[data-theme='${def}'\\]\\s*\\{([\\s\\S]*?)\\n\\}`).exec(css)
  const base = /--bg-1:\s*(#[0-9A-Fa-f]{6})/.exec(blockText[1])[1].toLowerCase()

  const shells = [
    ['apps/desktop/main.js', base],
    ['apps/android/app/src/main/res/values/themes.xml', base],
    ['apps/android/app/src/main/res/values-night/themes.xml', base],
    ['apps/android/app/src/main/java/com/chanxiu/app/MainActivity.java', base],
    ['apps/ios/Chanxiu/Chanxiu/ViewController.swift', base],
    ['apps/harmony/entry/src/main/ets/pages/Index.ets', base],
    ['apps/harmony/entry/src/main/resources/base/element/color.json', base],
  ]
  for (const [file, want] of shells) {
    const text = await readFile(join(ROOT, file), 'utf8')
    // 颜色可能被写成 0xFF012B36 或 UIColor 分量，逐个认
    const hex = want.slice(1)
    const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 10))
    const ok =
      text.toLowerCase().includes(want) ||
      text.toLowerCase().includes(`0xff${hex}`) ||
      text.toLowerCase().includes(`0x${hex.toUpperCase()}`) ||
      rgb.every((v) => text.includes(`${v.toFixed(1)} / 255.0`))
    assert(ok, `${file} 的底色与主题 ${want} 不一致（启动会闪旧底色）`)
  }
  return `五端壳 + 鸿蒙两处 = ${base}`
})

await check('跨端一致：安全区四边都处理了', async () => {
  // 刘海/灵动岛在顶部，横屏时在左右——只处理底部的话，iPhone 上顶栏会被压住。
  //
  // 安全区统一收敛到 --sa-* 四个 CSS 变量：env() 在部分宿主取不到值
  // （Android 10 以下的 WebView、鸿蒙 ArkWeb），原生可用 inline style 覆盖。
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  for (const side of ['top', 'bottom', 'left', 'right']) {
    assert(
      css.includes(`--sa-${side}: env(safe-area-inset-${side}`),
      `CSS 未定义 --sa-${side}（安全区统一入口）`,
    )
    // 用到它的地方：顶栏要有顶部，内容/底栏要有左右与底部
    assert(css.includes(`var(--sa-${side})`), `CSS 没有用到 --sa-${side}`)
  }
  // 窄屏断点会覆盖 padding——那里也必须留安全区
  const narrow = css.slice(css.indexOf('@media (max-width: 560px)'))
  assert(narrow.includes('var(--sa-top)'), '窄屏断点把顶栏安全区覆盖掉了')
  assert(narrow.includes('var(--sa-left)'), '窄屏断点把左侧安全区覆盖掉了')
  // 原生注入：iOS/Android/鸿蒙都要把安全区写进 --sa-*
  for (const [file, needle] of [
    ['apps/ios/Chanxiu/Chanxiu/ViewController.swift', '--sa-top'],
    ['apps/android/app/src/main/java/com/chanxiu/app/MainActivity.java', '--sa-top'],
    ['apps/harmony/entry/src/main/ets/pages/Index.ets', '--sa-top'],
  ]) {
    const text = await readFile(join(ROOT, file), 'utf8')
    assert(text.includes(needle), `${file} 没有把安全区注入 --sa-* 变量`)
  }
  return '四边齐备 · 三端原生注入'
})

await check('跨端一致：原生外观桥四端都在', async () => {
  // 状态栏明暗与触感：iOS 没有 navigator.vibrate，鸿蒙 ArkWeb 也没有——
  // 没有原生桥，这些端按按钮就没有反馈，与 Android 不一致。
  const targets = [
    ['apps/web/src/native-appearance.ts', 'chanxiuNative'],
    ['apps/ios/Chanxiu/Chanxiu/AppearanceBridge.swift', 'chanxiuNative'],
    ['apps/android/app/src/main/java/com/chanxiu/app/AppearanceBridge.java', 'chanxiuNative'],
    ['apps/harmony/entry/src/main/ets/pages/Index.ets', 'chanxiuNative'],
  ]
  for (const [file, name] of targets) {
    const text = await readFile(join(ROOT, file), 'utf8')
    assert(text.includes(name), `${file} 没有 ${name} 桥`)
  }
  // iOS：状态栏样式必须随主题变，不能写死
  const ios = await readFile(join(ROOT, 'apps/ios/Chanxiu/Chanxiu/ViewController.swift'), 'utf8')
  assert(ios.includes('preferredStatusBarStyle'), 'iOS 没有状态栏样式控制')
  assert(!/preferredStatusBarStyle:\s*\{\s*\.lightContent\s*\}/.test(ios),
    'iOS 状态栏写死了浅色图标（浅色主题下看不见）')

  // 底色也要能按主题换：六套主题各有各的底，
  // 壳若一律用墨黑或一律用晨光，换到第三套时就对不上了。
  const barColorTargets = [
    'apps/web/src/native-appearance.ts',
    'apps/ios/Chanxiu/Chanxiu/AppearanceBridge.swift',
    'apps/android/app/src/main/java/com/chanxiu/app/AppearanceBridge.java',
    'apps/harmony/entry/src/main/ets/pages/Index.ets',
  ]
  for (const file of barColorTargets) {
    const text = await readFile(join(ROOT, file), 'utf8')
    assert(text.includes('setBarColor'), `${file} 没有 setBarColor（状态栏底色无法随主题换）`)
  }
  const harmonyAbility = await readFile(
    join(ROOT, 'apps/harmony/entry/src/main/ets/entryability/EntryAbility.ets'), 'utf8')
  assert(harmonyAbility.includes('setBarColor'), '鸿蒙 Ability 没有 setBarColor')

  // 页面侧必须真的调它，且六套主题的底色都对得上
  const theme = await readFile(join(ROOT, 'apps/web/src/theme.ts'), 'utf8')
  assert(theme.includes('syncBarColor'), 'theme.ts 没调 syncBarColor')
  const THEMES = ['dawn', 'ink', 'night', 'huangbo', 'ruyao', 'kumoku']
  for (const t of THEMES) {
    assert(new RegExp(`${t}:\\s*'#`).test(theme), `theme.ts 缺主题 ${t} 的底色`)
  }
  return '四端齐备 · 底色随主题换'
})

await check('跨端一致：页面认得 iOS 的注入形态', async () => {
  // WKScriptMessageHandler 注入的是 window.webkit.messageHandlers.X，
  // 不是 window.X。页面若只认后者，iOS 上的闹钟桥与外观桥就都是死的——
  // 息屏闹钟不响、状态栏不变色，而其它端都正常。
  for (const [file, name] of [
    ['apps/web/src/native-alarm.ts', 'chanxiuAlarm'],
    ['apps/web/src/native-appearance.ts', 'chanxiuNative'],
  ]) {
    const text = await readFile(join(ROOT, file), 'utf8')
    assert(
      text.includes('webkit?.messageHandlers'),
      `${file} 不认 window.webkit.messageHandlers 形态（iOS 上原生桥会失灵）`,
    )
    assert(text.includes(name), `${file} 没有 ${name} 桥`)
  }
  return 'iOS 形态已认'
})

await check('跨端一致：各端闹钟桥都真的注册了', async () => {
  // 鸿蒙曾把 JavaScriptProxy 声明成死变量，从没注册过——
  // 页面里 window.chanxiuAlarm 不存在，息屏闹钟在鸿蒙上根本不响。
  const harmony = await readFile(
    join(ROOT, 'apps/harmony/entry/src/main/ets/pages/Index.ets'), 'utf8')
  assert(harmony.includes('registerJavaScriptProxy'), '鸿蒙没有注册原生代理')
  assert(harmony.includes("'chanxiuAlarm'"), '鸿蒙没有注册闹钟桥')
  const android = await readFile(
    join(ROOT, 'apps/android/app/src/main/java/com/chanxiu/app/MainActivity.java'), 'utf8')
  assert(android.includes('"chanxiuAlarm"'), 'Android 没有注册闹钟桥')
  const ios = await readFile(join(ROOT, 'apps/ios/Chanxiu/Chanxiu/ViewController.swift'), 'utf8')
  assert(ios.includes('AlarmBridge.name'), 'iOS 没有注册闹钟桥')
  return '三端都注册'
})

await check('跨端一致：各端语音桥（chanxiuTts）齐备', async () => {
  // 「仪轨开始时念一声它的名字」是核心体验，而 WebView/ArkWeb 里的
  // speechSynthesis 多半没音色（念了没声）—— 故各端原生壳皆须实现
  // **同一签名**的 TTS 桥（speak(text, rate, chant) + stop()）。
  // 缺一端，那一端就「哑」了——功能不一致，且不易察觉。
  const web = await readFile(join(ROOT, 'apps/web/src/native-tts.ts'), 'utf8')
  assert(web.includes('chanxiuTts'), '页面侧不认 chanxiuTts')
  // iOS 形态：window.webkit.messageHandlers（iOS 上原生桥会失灵）
  assert(web.includes('webkit?.messageHandlers'),
    '语音桥不认 window.webkit.messageHandlers 形态（iOS 上会失灵）')

  const android = await readFile(
    join(ROOT, 'apps/android/app/src/main/java/com/chanxiu/app/MainActivity.java'), 'utf8')
  assert(android.includes('"chanxiuTts"'), 'Android 没有注册语音桥')
  const androidTts = await readFile(
    join(ROOT, 'apps/android/app/src/main/java/com/chanxiu/app/TtsBridge.java'), 'utf8')
  assert(androidTts.includes('public void speak(String text'), 'Android 语音桥签名不对')
  assert(androidTts.includes('public void stop()'), 'Android 语音桥缺 stop')

  const ios = await readFile(join(ROOT, 'apps/ios/Chanxiu/Chanxiu/ViewController.swift'), 'utf8')
  assert(ios.includes('TtsBridge.name'), 'iOS 没有注册语音桥')
  const iosTts = await readFile(join(ROOT, 'apps/ios/Chanxiu/Chanxiu/TtsBridge.swift'), 'utf8')
  assert(iosTts.includes('func speak(_ text: String, rate: Double, chant: Bool)'),
    'iOS 语音桥签名不对')

  const harmony = await readFile(
    join(ROOT, 'apps/harmony/entry/src/main/ets/pages/Index.ets'), 'utf8')
  assert(harmony.includes("'chanxiuTts'"), '鸿蒙没有注册语音桥')

  const desktop = await readFile(join(ROOT, 'apps/desktop/preload.js'), 'utf8')
  assert(desktop.includes('chanxiuTts'), '桌面端没有暴露语音桥')
  return '安卓 / iOS / 鸿蒙 / 桌面 四端齐备'
})

await check('跨端一致：念诵节奏（语速 ×0.85、句读留白）四端同参', async () => {
  // 各端原生壳各自实现念诵节奏，若参数各写一份，改一处就散——
  // 于是「各端念法不一」。故此处逐一核对同一组数值。
  const CHANT = '0.85'
  const android = await readFile(
    join(ROOT, 'apps/android/app/src/main/java/com/chanxiu/app/TtsBridge.java'), 'utf8')
  assert(android.includes(`CHANT_RATE = ${CHANT}f`), `Android 的唱诵语速系数不是 ${CHANT}`)
  assert(android.includes('replace("，", "，，")'), 'Android 的句读留白规则缺失')

  const ios = await readFile(join(ROOT, 'apps/ios/Chanxiu/Chanxiu/TtsBridge.swift'), 'utf8')
  assert(ios.includes(`chantRate = ${CHANT}`), `iOS 的唱诵语速系数不是 ${CHANT}`)
  assert(ios.includes('chantPitch = 0.85'), 'iOS 的唱诵音高不是 0.85')
  assert(ios.includes('case "，"'), 'iOS 的句读留白规则缺失')

  const harmony = await readFile(
    join(ROOT, 'apps/harmony/entry/src/main/ets/pages/Index.ets'), 'utf8')
  assert(harmony.includes('rate * 0.85'), '鸿蒙的唱诵语速系数不是 0.85')
  assert(harmony.includes('pitch = chant ? 0.85 : 1'), '鸿蒙的唱诵音高不是 0.85')

  const desktop = await readFile(join(ROOT, 'apps/desktop/preload.js'), 'utf8')
  assert(desktop.includes(`CHANT_RATE = ${CHANT}`), `桌面的唱诵语速系数不是 ${CHANT}`)
  assert(desktop.includes('.replace(/，/g, '), '桌面的句读留白规则缺失')
  return '语速 ×0.85 / 句读留白 —— 四端同参'
})

await check('跨端一致：声音设置字段（voice 等五项）各端同源', async () => {
  // 五端载同一份 web 产物，故设置字段天然同源；此处守的是「字段别被改散」——
  // 五项字段散落两处（类型与默认值）时，改一处就只对一半。
  const domain = await readFile(join(ROOT, 'apps/web/src/settings-domain.ts'), 'utf8')
  for (const f of ['voice:', 'voiceRate:', 'voiceName:', 'voiceModel:', 'voiceEngine:']) {
    assert(domain.includes(f), `settings-domain 缺字段 ${f}`)
  }
  const store = await readFile(join(ROOT, 'apps/web/src/store.ts'), 'utf8')
  for (const f of ['voice', 'voiceRate', 'voiceName', 'voiceModel', 'voiceEngine']) {
    assert(store.includes(f), `store 的 Settings 类型缺字段 ${f}`)
  }
  // 引擎三档
  const voice = await readFile(join(ROOT, 'apps/web/src/voice.ts'), 'utf8')
  for (const e of ['local', 'system', 'openai']) {
    assert(voice.includes(`'${e}'`), `声音页缺引擎 ${e}`)
  }
  return 'voice / voiceRate / voiceName / voiceModel / voiceEngine —— 五项'
})


await check('版本号：version 文件是唯一真源，各处一致', async () => {
  const version = (await readFile(join(ROOT, 'version'), 'utf8')).trim()
  assert(/^\d+\.\d+\.\d+/.test(version), `version 文件格式不对：${version}`)

  // package.json（npm 元数据）
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'))
  assert(pkg.version === version, `package.json 是 ${pkg.version}，version 文件是 ${version}`)

  // 桌面端
  const desk = JSON.parse(
    await readFile(join(ROOT, 'apps/desktop/package.json'), 'utf8'))
  assert(desk.version === version, `apps/desktop/package.json 是 ${desk.version}`)
  const preload = await readFile(join(ROOT, 'apps/desktop/preload.js'), 'utf8')
  // 桌面端现在经 contextBridge 暴露（故须认两种写法）
  const pm = /__CHANXIU_DESKTOP__['"]?\s*[,)]\s*'([^']*)'/.exec(preload)
    ?? /__CHANXIU_DESKTOP__\s*=\s*'([^']*)'/.exec(preload)
  assert(pm && pm[1] === version, `preload.js 版本标记是 ${pm ? pm[1] : '（无）'}`)

  // iOS：构建时注入，但源码里也不能写死旧值
  const plist = await readFile(
    join(ROOT, 'apps/ios/Chanxiu/Chanxiu/Info.plist'), 'utf8')
  const sv = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]*)<\/string>/
    .exec(plist)
  assert(sv && sv[1] === version,
    `Info.plist 的 CFBundleShortVersionString 是 ${sv ? sv[1] : '（无）'}，应为 ${version}`)

  // Android：versionName 由 gradle 从 version 文件读，这里只查兜底路径存在
  const gradle = await readFile(
    join(ROOT, 'apps/android/app/build.gradle'), 'utf8')
  assert(gradle.includes("'version'"), 'Android build.gradle 没有从 version 文件取版本')
  assert(gradle.includes('chanxiu.version'), 'Android build.gradle 没有版本注入入口')

  return `${version} · 五处一致`
})

await check('版本号：构建脚本都从 version 文件读', async () => {
  // 版本号只能有一个真源。构建脚本若从 package.json 读，
  // 就会出现「version 文件改了、包名里的没改」的分裂。
  for (const [file, needle] of [
    ['scripts/build.sh', 'version'],
    ['scripts/desktop-release.sh', 'version'],
    ['scripts/release.mjs', "'version'"],
    ['scripts/desktop-release.mjs', "'version'"],
  ]) {
    const text = await readFile(join(ROOT, file), 'utf8')
    assert(text.includes(needle), `${file} 没有引用 version 文件`)
    assert(!/require\(.\.\/package\.json.\)\.version/.test(text),
      `${file} 还在从 package.json 取版本（真源应是 version 文件）`)
  }
  return '四个脚本都读 version 文件'
})

await check('移动端：屏幕保活与触感反馈已接', async () => {
  // 移动端的核心痛点：熄屏后页面在跑但屏幕是黑的，熄屏全屏闹钟等于没有。
  // 必须申请 Wake Lock；停止时释放；前后台切换时重新申请。
  const platform = await readFile(
    join(ROOT, 'packages/platform/web/index.ts'), 'utf8')
  assert(platform.includes('requestWakeLock'), '平台层缺 Wake Lock 申请')
  assert(platform.includes('releaseWakeLock'), '平台层缺 Wake Lock 释放')

  // 触感反馈：走原生桥（iOS 没有 navigator.vibrate，只能原生给），
  // 没有原生桥时降级到 navigator.vibrate。
  const appearance = await readFile(join(ROOT, 'apps/web/src/native-appearance.ts'), 'utf8')
  assert(appearance.includes('nativeHaptic'), '缺触感反馈接口')
  assert(appearance.includes('navigator'), '触感没有 navigator.vibrate 降级')
  const mainSrc = await readFile(join(ROOT, 'apps/web/src/main.ts'), 'utf8')
  assert(mainSrc.includes('nativeHaptic'), 'main.ts 未使用触感反馈')
  assert(!mainSrc.includes('hapticLight'), 'main.ts 还在用已移除的旧触感接口')

  const keep = await readFile(join(ROOT, 'apps/web/src/screen-keep.ts'), 'utf8')
  assert(keep.includes('visibilitychange'),
    '未处理前后台切换（回到前台锁不会自动重新申请）')
  assert(keep.includes('acquireWakeLock'), 'screen-keep 未提供申请接口')
  assert(keep.includes('releaseWakeLockNow'), 'screen-keep 未提供释放接口')

  const main = await readFile(join(ROOT, 'apps/web/src/main.ts'), 'utf8')
  assert(main.includes('bindVisibility('), 'main.ts 未绑定前后台切换')
  assert(main.includes('acquireWakeLock()'), '禅修开始时未申请屏幕保活')
  return 'Wake Lock + 触感反馈 + 前后台重申请'
})

await check('移动端：窄屏布局不溢出、触控目标够大', async () => {
  const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')
  // 七个标签在 390px 手机上放不下，导航必须能横向滚，且不撑破页面
  assert(/\.tabs\s*\{[^}]*overflow-x:\s*auto/.test(css),
    '导航未设横向滚动（窄屏会把标签挤出屏幕）')
  assert(/\.tabs\s*\{[^}]*min-width:\s*0/.test(css),
    '导航未设 min-width:0（会被内容撑破）')
  // 窄屏断点
  assert(css.includes('@media (max-width: 560px)'),
    '缺窄屏断点（手机宽度没有专门布局）')
  // 触控目标 ≥44px
  const mq = css.slice(css.indexOf('@media (max-width: 560px)'))
  assert(/min-height:\s*44px/.test(mq), '窄屏未放大触控目标（手指点不准）')
  // iOS PWA 元标签
  const html = await readFile(join(ROOT, 'apps/web/index.html'), 'utf8')
  assert(html.includes('apple-mobile-web-app-capable'),
    '缺 iOS PWA 元标签（加到主屏后不全屏）')
  assert(html.includes('apple-touch-icon'), '缺 iOS 主屏图标')
  return '导航可滚 + 触控 44px + iOS PWA 标签'
})

await check('熄屏闹钟：安卓具备亮屏条件', async () => {
  // 桌面的窗口常驻；安卓需要 showWhenLocked + turnScreenOn 才可能亮屏。
  // 缺了这两个，熄屏全屏闹钟在安卓上等于没有。
  const manifest = await readFile(
    join(ROOT, 'apps/android/app/src/main/AndroidManifest.xml'), 'utf8')
  assert(manifest.includes('android:showWhenLocked="true"'),
    'Android Activity 缺 showWhenLocked（锁屏不显示）')
  assert(manifest.includes('android:turnScreenOn="true"'),
    'Android Activity 缺 turnScreenOn（不亮屏）')

  const java = await readFile(
    join(ROOT, 'apps/android/app/src/main/java/com/chanxiu/app/MainActivity.java'), 'utf8')
  assert(java.includes('setKeepScreenOn(true)'),
    'Android WebView 未常亮（熄屏闹钟看不见）')
  return 'showWhenLocked + turnScreenOn + keepScreenOn'
})

await check('离线能力：Service Worker 已注册且作用域覆盖全应用', async () => {
  // sw.ts 一直在构建产物里，但页面从不注册 —— 离线能力形同虚设。
  const main = await readFile(join(ROOT, 'apps/web/src/main.ts'), 'utf8')
  assert(main.includes('serviceWorker.register'),
    '页面未注册 Service Worker（sw.ts 白建）')
  // 桌面用 app:// 自定义 scheme，SW 不支持，须排除
  assert(main.includes("proto !== 'http:'"),
    '未排除非 http(s) 协议（Electron app:// 下注册会报错）')

  // SW 必须在 dist 根目录：放在 apps/web/src/ 下时作用域只覆盖该子目录，
  // 注册页面（/）会抛 SecurityError（实测过）。
  const build = await readFile(join(ROOT, 'scripts/build.mjs'), 'utf8')
  assert(build.includes("join(DIST, 'sw.js')"),
    '构建未把 sw.js 放到 dist 根目录（作用域不足，注册必失败）')
  const distSw = join(ROOT, 'apps/web/dist/sw.js')
  assert(existsSync(distSw), 'dist 根目录缺 sw.js（先构建）')
  // 且注册路径必须指向根目录那份
  assert(main.includes("register('./sw.js')"),
    '页面注册的 sw.js 路径不是根目录那份')
  return '注册于 dist 根，作用域覆盖全应用'
})

await check('构建与清理脚本齐备且已写入 README', async () => {
  // 手动构建 / 清理脚本是交付物的一部分：
  // 存在、语法正确、且 README 里写清了用法。
  const buildPath = join(ROOT, 'scripts/build.sh')
  const cleanPath = join(ROOT, 'scripts/clean.sh')
  assert(existsSync(buildPath), '缺 scripts/build.sh')
  assert(existsSync(cleanPath), '缺 scripts/clean.sh')

  const readme = await readFile(join(ROOT, 'README.md'), 'utf8')
  assert(readme.includes('bash scripts/build.sh'), 'README 未写构建命令')
  assert(readme.includes('bash scripts/clean.sh'), 'README 未写清理命令')
  assert(readme.includes('手动构建与清理'), 'README 缺「手动构建与清理」章节')

  // 脚本里列的目标，README 也要有
  const build = await readFile(buildPath, 'utf8')
  for (const target of ['check', 'web', 'desktop', 'android']) {
    assert(readme.includes(target), `README 未提到 build.sh 的 ${target} 目标`)
    assert(build.includes(target), `build.sh 未实现 ${target} 目标`)
  }

  // `all` 必须真的包含 Android（曾被写成「跳过 Android」，用户明确要求改）
  const allBranch = build.slice(build.indexOf('  all)'))
  assert(allBranch.includes('run_android'),
    'build.sh 的 all 目标没有构建 Android')

  // 三端的产物都要出现在 README 的发行包表里
  for (const artifact of ['chanxiu-web', 'chanxiu-desktop', 'chanxiu-android']) {
    assert(readme.includes(artifact), `README 发行包表缺 ${artifact}`)
  }

  // 清理脚本必须支持 --dry-run（删东西前先看）
  const clean = await readFile(cleanPath, 'utf8')
  assert(clean.includes('--dry-run'), 'clean.sh 缺 --dry-run')

  return 'build.sh / clean.sh 齐备，README 已同步'
})

await check('app 层导入完整（无未定义符号）', async () => {
  // 曾出现「import 没加上 → 运行时 ReferenceError → 该页面白屏」，
  // 而单元测试与构建都发现不了。这里做一次静态对账：
  // main.ts 里用到的、由本地模块导出的函数，必须有对应的 import。
  const mainPath = join(ROOT, 'apps/web/src/main.ts')
  const main = await readFile(mainPath, 'utf8')
  // 收集所有本地 import 的名字
  const imported = new Set()
  const importRe = /import\s*\{([^}]*)\}\s*from\s*['"][^'"]+['"]/g
  let m
  while ((m = importRe.exec(main))) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim()
      if (name) imported.add(name)
    }
  }
  // main.ts 里以函数调用的形式出现、且不是本地定义的名字
  const localDefs = new Set()
  const defRe = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm
  while ((m = defRe.exec(main))) localDefs.add(m[1])
  const constRe = /^const\s+([A-Za-z_$][\w$]*)\s*=/gm
  while ((m = constRe.exec(main))) localDefs.add(m[1])

  // renderXxx / bindXxx 这类由 app 层模块导出的界面函数
  const viewCalls = new Set()
  const callRe = /\b(render[A-Z][\w]*|bind[A-Z][\w]*)\s*\(/g
  while ((m = callRe.exec(main))) viewCalls.add(m[1])
  for (const name of viewCalls) {
    if (localDefs.has(name)) continue
    assert(imported.has(name), `main.ts 用了 ${name} 但没有 import（运行时 ReferenceError）`)
  }
  return `${viewCalls.size} 个界面调用均有对应 import`
})

await check('开示摘句逐字出自原书', async () => {
  // 防止编造引文：每条摘句都必须能在 chantangyigui.md 里找到
  const core = await import(join(ROOT, 'packages/core/src/index.ts'))
  const src = await readFile(join(ROOT, 'chantangyigui.md'), 'utf8')
  // 去掉空白差异后比对
  const flat = src.replace(/\s+/g, '')
  for (const t of core.TEACHINGS) {
    const flatExcerpt = t.excerpt.replace(/\s+/g, '')
    assert(flatExcerpt.length > 4, `${t.title} 摘句过短`)
    assert(flat.includes(flatExcerpt), `${t.title} 的摘句不在原书中：${t.excerpt}`)
  }
  return `${core.TEACHINGS.length} 条摘句均逐字出自原书`
})

await check('开示只索引不全文转载', async () => {
  const core = await import(join(ROOT, 'packages/core/src/index.ts'))
  const src = await readFile(join(ROOT, 'chantangyigui.md'), 'utf8')
  const flat = src.replace(/\s+/g, '')
  for (const t of core.TEACHINGS) {
    const flatExcerpt = t.excerpt.replace(/\s+/g, '')
    // 摘句不得超过原书长度的一定比例（防止整段搬运）
    assert(flatExcerpt.length < flat.length / 100,
      `${t.title} 摘句过长，可能是整段转载`)
  }
  return '仅索引首句，未转载正文'
})

await check('导航不会「点了没反应」', async () => {
  // 没入座时底栏必须藏起来：
  // 否则用户能点到「暂停」却没东西可暂停（曾被实测报为「点击没反应」）
  const main = await readFile(join(ROOT, 'apps/web/src/main.ts'), 'utf8')
  assert(/footbar\?\.setAttribute\('hidden', ''\)/.test(main),
    '未入座时未隐藏底栏（点了没反应）')
  assert(/footbar\?\.removeAttribute\('hidden'\)/.test(main),
    '入座后未恢复底栏')
  assert(/tabsEl\?\.removeAttribute\('hidden'\)/.test(main),
    '导航栏未显示')

  // 桌面冒烟必须真的点一遍标签页
  const desktop = await readFile(join(ROOT, 'apps/desktop/main.js'), 'utf8')
  assert(/querySelectorAll\("\.tab"\)/.test(desktop),
    '桌面冒烟未验证标签页可点击')
  assert(/NO-CHANGE/.test(desktop),
    '桌面冒烟未检出「点了没反应」')

  return '未入座藏底栏 + 桌面冒烟点标签'
})

await check('首次打开直接进首页，不设门槛', async () => {
  // 首次打开不该有必须走完的向导：
  // 想坐禅的人打开就该能坐（Apple HIG：launch instantly, teach through use）
  const store = await readFile(join(ROOT, 'apps/web/src/store.ts'), 'utf8')
  const dflt = /onboarded:\s*(true|false)/.exec(store)
  assert(dflt && dflt[1] === 'true',
    '默认仍要求先走向导（首次打开被挡住）')

  // 向导文件不该还在（其功能已并入设置页）
  assert(!existsSync(join(ROOT, 'apps/web/src/setup-view.ts')),
    'setup-view.ts 还在，但已无人调用')

  // 首页要有「开始」，点了直接入座
  const home = await readFile(join(ROOT, 'apps/web/src/home-view.ts'), 'utf8')
  assert(home.includes('id="btn-begin"'), '首页缺「开始」按钮')
  assert(home.includes('begin: () => void'), '首页的「开始」没有接上入座动作')
  const mainSrc = await readFile(join(ROOT, 'apps/web/src/main.ts'), 'utf8')
  assert(mainSrc.includes('begin: beginSession'), '入座动作没有接进首页上下文')

  // 启动时不该自动建会话（会话代表「正在坐」，该由「开始」触发）
  const main = await readFile(join(ROOT, 'apps/web/src/main.ts'), 'utf8')
  // 只看 boot 的函数体（boot 与 render 之间还夹着别的函数）
  const bootStart = main.indexOf('async function boot')
  const bootEnd = main.indexOf('\n}\n', bootStart)
  const boot = main.slice(bootStart, bootEnd)
  assert(!boot.includes('createSession('),
    '启动时自动建了会话（首次打开计时器已经在跑）')

  // 模式 / 天数 / 旁白改到设置页里
  const settings = await readFile(join(ROOT, 'apps/web/src/settings-view.ts'), 'utf8')
  for (const opt of ['data-set-mode', 'data-set-days', 'data-set-narration']) {
    assert(settings.includes(opt), `设置页缺 ${opt}（原来在向导里）`)
  }
  return '直接进首页 + 设置里可改'
})

await check('首页：状态区 + 仪轨清单（进行中／已完成两段）', async () => {
  // 2026-12-25 首页改版：香轮与四格统计收进状态区，
  // 仪轨清单并入首页并分「进行中」「已完成」两段（旧的「参考资料／历史心得」
  // 两栏移入「更多」菜单——仪轨与历史各有其页，不必再挤在首页）。
 const home = await readFile(join(ROOT, 'apps/web/src/home-view.ts'), 'utf8')
  assert(home.includes('id="btn-plan"'), '首页缺调整日程入口')
  assert(home.includes('id="btn-begin"'), '首页缺开始入口')
  // 两段清单
  assert(home.includes('>进行中<') || home.includes('">进行中</div>'),
    '首页的仪轨清单缺「进行中」段')
  assert(home.includes('已完成'), '首页的仪轨清单缺「已完成」段')
  // 香轮即运行开关：停止态要有专门的样式钩子
  assert(home.includes('is-paused'), '首页的香轮缺停止态（点击可继续）')
  // 仪轨行可念其名（喇叭）
  assert(home.includes('speak'), '首页没有念出仪轨名的入口')

  // 手记在 noteState 里，不在 state 里——取错了会让整个首页渲染失败
  // （曾因此白屏：Cannot read properties of undefined）
  const main = await readFile(join(ROOT, 'apps/web/src/main.ts'), 'utf8')
  const renderNow = main.slice(main.indexOf('function renderNow'))
  assert(/notes:\s*noteState\.notes/.test(renderNow.slice(0, 400)),
    '首页的手记取错了来源（应取 noteState.notes）')
  return '状态区（香轮＋统计） / 进行中 / 已完成'
})

await check('计划页：模式（居家／禅七）与原子活动', async () => {
  // 2026-12-25 计划页改版：删去「按需求自动排」输入区，
  // 改为**居家模式**（早/中/晚三卡 + 周期 1/3/7 天）与
  // **禅七模式**（国内 TOP10 禅堂，点击即按其作息铺满当前天数）。
  const plan = await readFile(join(ROOT, 'packages/ui/src/plan.ts'), 'utf8')
  assert(/export function applyPreset/.test(plan), '缺模式套用')
  assert(/export function applyTemple/.test(plan), '缺禅堂铺排')
  assert(/export const TEMPLE_PRESETS/.test(plan), '缺国内禅堂预设')
  assert(/export function addSegment/.test(plan), '缺原子活动增删')
  assert(/export function moveSlot/.test(plan), '缺时段微调')

  const view = await readFile(join(ROOT, 'apps/web/src/plan-view.ts'), 'utf8')
  assert(view.includes('data-preset'), '计划页缺模式选择')
  assert(view.includes('data-temple'), '计划页缺禅堂选择')
  assert(view.includes('data-cycle'), '计划页缺周期选择')
  assert(view.includes('data-pick-unit'), '计划页缺原子活动选择')
  return '居家（周期）/ 禅七（禅堂）/ 原子活动 / 时段微调'
})

await check('一日作息：支香与生活行齐备', async () => {
  // 用户要求：设定 24 小时日程，含一日三餐、吃茶、休息、安息香，
  // 每支香有确切名字与对应时长。
  const core = await import(join(ROOT, 'packages/core/src/index.ts'))
  const day = core.ZEN7_DAY
  assert(day.scents.length >= 8, `只有 ${day.scents.length} 支香`)
  for (const s of day.scents) {
    assert(s.name && s.name.length > 0, '有香缺名字')
    assert(s.duration > 0, `${s.name} 缺时长`)
  }
  const kinds = new Set(day.tasks.map((t) => t.kind))
  for (const k of ['meal', 'tea', 'rest', 'sleep']) {
    assert(kinds.has(k), `一日作息缺 ${k} 类（三餐/吃茶/休息/安息）`)
  }
  // 时刻不越界
  for (const s of day.scents) {
    assert(s.start >= 0 && s.start + s.duration <= 86400, `${s.name} 越界`)
  }
  return `${day.scents.length} 支香 + ${day.tasks.length} 项生活行`
})

await check('仪轨动作细节：来源可查', async () => {
  // 仪轨要「详细到动作细节（鞋子摆放、坐姿）」——
  // 每条细节须注明出处，且出处须指向真实存在的篇章。
  const core = await import(join(ROOT, 'packages/core/src/index.ts'))
  const withSteps = core.ALL_UNITS.filter((u) => (u.steps?.length ?? 0) > 0)
  assert(withSteps.length >= 5, `只有 ${withSteps.length} 个仪轨有动作细节`)
  for (const u of withSteps) {
    const steps = u.steps || []
    assert(steps.length >= 3, `${u.name} 动作细节太少（${steps.length}）`)
    for (const s of steps) {
      assert(s.text && s.text.length > 4, `${u.name} 有空的动作细节`)
      assert(s.source, `${u.name} 的动作细节缺出处`)
    }
  }
  return `${withSteps.length} 个仪轨带动作细节`
})

await check('参考资料：四类齐备且摘句逐字出自原书', async () => {
  const core = await import(join(ROOT, 'packages/core/src/index.ts'))
  const kinds = new Set(core.TEACHINGS.map((t) => t.kind))
  for (const k of ['sutra', 'quote', 'realm']) {
    assert(kinds.has(k), `参考资料缺「${k}」类`)
  }
  // 摘句逐字核对（已有契约覆盖，这里只确认分类后仍成立）
  const src = await readFile(join(ROOT, 'chantangyigui.md'), 'utf8')
  const flat = src.replace(/\s+/g, '')
  for (const t of core.TEACHINGS) {
    const e = t.excerpt.replace(/\s+/g, '')
    assert(flat.includes(e), `${t.title} 的摘句不在原书：${t.excerpt}`)
  }
  return `${core.TEACHINGS.length} 条，${[...kinds].join('/')}`
})

await check('三端原生精确闹钟能力齐备', async () => {
  // ADR-005：平台壳只做三件事，精确闹钟是其中之一。
  // 四端都必须有对应的实现（Web 没有原生能力是合理的降级）。
  const android = join(ROOT, 'apps/android/app/src/main/java/com/chanxiu/app')
  const ios = join(ROOT, 'apps/ios/Chanxiu/Chanxiu')
  const harmony = join(ROOT, 'apps/harmony/entry/src/main/ets')

  // Android：AlarmManager 精确闹钟 + JS 桥
  const aSvc = await readFile(join(android, 'ExactAlarmService.java'), 'utf8')
  assert(aSvc.includes('setExactAndAllowWhileIdle'), 'Android 未用精确闹钟')
  assert(aSvc.includes('canScheduleExactAlarms'), 'Android 未处理精确闹钟授权')
  const aBridge = await readFile(join(android, 'AlarmBridge.java'), 'utf8')
  assert(aBridge.includes('scheduleAlarms'), 'Android 桥缺 scheduleAlarms')
  assert(aBridge.includes('cancelAll'), 'Android 桥缺 cancelAll')

  // Android 清单：权限 + 接收器
  const aManifest = await readFile(
    join(ROOT, 'apps/android/app/src/main/AndroidManifest.xml'), 'utf8')
  assert(aManifest.includes('SCHEDULE_EXACT_ALARM'), 'Android 清单缺精确闹钟权限')
  assert(aManifest.includes('AlarmReceiver'), 'Android 清单缺闹钟接收器')

  // iOS：本地通知
  const iBridge = await readFile(join(ios, 'AlarmBridge.swift'), 'utf8')
  assert(iBridge.includes('UNUserNotificationCenter'), 'iOS 未用本地通知')
  assert(iBridge.includes('UNTimeIntervalNotificationTrigger'), 'iOS 未用定时触发器')
  assert(iBridge.includes('scheduleAlarms'), 'iOS 桥缺 scheduleAlarms')

  // 鸿蒙：后台提醒代理
  const hAbility = await readFile(join(harmony, 'entryability/EntryAbility.ets'), 'utf8')
  assert(hAbility.includes('reminderAgentManager'), '鸿蒙未用后台提醒代理')
  assert(hAbility.includes('publishReminder'), '鸿蒙缺 publishReminder')
  const hPage = await readFile(join(harmony, 'pages/Index.ets'), 'utf8')
  assert(hPage.includes('chanxiuAlarm') || hPage.includes('NativeAlarmProxy'),
    '鸿蒙页缺原生桥')

  // 页面侧：统一接口
  const web = await readFile(join(ROOT, 'apps/web/src/native-alarm.ts'), 'utf8')
  assert(web.includes('scheduleAlarms'), '页面侧缺 scheduleAlarms')
  assert(web.includes('cancelAll'), '页面侧缺 cancelAll')
  assert(web.includes('supported'), '页面侧缺 supported')

  return 'Android / iOS / 鸿蒙 均有精确闹钟实现，页面侧接口统一'
})

await check('原生能力缺失时静默降级', async () => {
  // 没有原生能力时，页面必须继续工作（只损失息屏精度），
  // 不能抛错、不能白屏。
  const web = await readFile(join(ROOT, 'apps/web/src/native-alarm.ts'), 'utf8')
  assert(web.includes('return 0'), '无原生能力时未静默返回')
  assert(/catch\s*\{/.test(web), '原生桥异常未捕获')

  // core 侧的空实现
  const shared = await readFile(join(ROOT, 'packages/platform/shared/index.ts'), 'utf8')
  assert(shared.includes('nullExactAlarm'), '缺空实现')
  assert(shared.includes('exactAlarm'), '平台能力集合缺 exactAlarm')
  return '静默降级路径齐备'
})

await check('手记状态由单一对象持有（无状态分裂）', async () => {
  // 见 ARCHITECTURE 规则 2：一个事实只存一份
  // app 与 notes-domain 必须共享同一个 noteState 对象，不能各拷一份
  const main = await readFile(join(ROOT, 'apps/web/src/main.ts'), 'utf8')
  assert(/const\s+noteState\s*=\s*\{/.test(main),
    'main.ts 未定义共享的 noteState')
  assert(/state:\s*noteState/.test(main),
    'noteCtx 未直接引用 noteState（拷贝会导致模块写入丢失）')
  const domain = await readFile(join(ROOT, 'apps/web/src/notes-domain.ts'), 'utf8')
  assert(/state:\s*NoteState/.test(domain),
    'notes-domain 的 NoteState 应为引用而非拷贝')
  return 'noteState 单一持有'
})

// ── 辅助 ──────────────────────────────────────────────

function uiNoteDetail(note, grade, gradeNote, dims) {
  // 直接复用 ui 包的派生，保证契约与实现一致
  return uiNotes.noteDetail(note, grade, gradeNote, dims)
}

function uiCapabilityNotice(canRecord, canTranscribe) {
  return uiNotes.capabilityNotice(canRecord, canTranscribe)
}

function mkPlan() {
  return core.schedule({
    days: 1,
    dayPlans: [
      core.standardDay(1, [
        {
          name: '早课香',
          start: 5 * 3600,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'BRD.JING_CE' },
            { unitId: 'RSE.STOP_SILENCE' },
          ],
        },
      ]),
    ],
    profile: core.TEMPLE_DEFAULT,
    compression: 0,
    mergePolicy: 'none',
    epoch: core.localMidnight(new Date()),
  })
}

function runToEnd(plan) {
  const last = plan.events[plan.events.length - 1]
  let s = core.createSession(plan, plan.events[0].start)
  s = core.tick(plan, s, last.end + 1000)
  return s
}

async function collectFiles(dir) {
  const out = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, e.name)
    if (e.isDirectory()) out.push(...(await collectFiles(full)))
    else if (e.name.endsWith('.ts')) out.push(full)
  }
  return out
}

// ── 输出 ──────────────────────────────────────────────
let bad = 0
for (const c of checks) {
  const mark = c.ok ? '✔' : '✘'
  console.log(`${mark} ${c.name}${c.detail ? '  — ' + c.detail : ''}`)
  if (!c.ok) bad++
}
console.log('')
console.log(`契约校验：${checks.length - bad}/${checks.length} 通过`)
if (bad > 0) process.exit(1)
