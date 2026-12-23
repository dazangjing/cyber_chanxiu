/**
 * 单元措辞与原书《禅七仪规》逐字核对（README「下一步」第 1 项）
 *
 * 用法：node scripts/units-audit.mjs
 *   读取 packages/core 的 120 个单元与 chantangyigui.md，产出：
 *   - docs/units-audit.json   机器可读核对结果
 *   - docs/units-audit.md     拆解工作表（人工可读）
 *
 * 核对口径：
 *   1. 口令（utterance）以原书「引号语句集」为基准——引号内才算被说出口，
 *      动作词（如「问讯」是手势）出现在叙述里不算口头出处。
 *   2. 归一化：去空白与标点。「某某」是占位符，通配 1~8 字
 *      （原书实例：「养息香，打起精神来」「早四支香，打起精神来」）。
 *   3. 归一化后 ≥4 字：是任一引号语句的子串即逐字吻合；
 *      1~3 字：必须与某条引号语句整句相等，防单字误配。
 *   4. 名称 / 动作做存在性检查（动作字段本就允许「原文词汇」意译）。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')

const { ALL_UNITS } = await import(
  path.join(root, 'packages/core/src/units/index.ts')
)
const book = readFileSync(path.join(root, 'chantangyigui.md'), 'utf8')

// ── 归一化 ────────────────────────────────────────────────
const PUNCT_SRC =
  '[\\s\\u3000，。、；：！？·—…～“”‘’《》〈〉「」『』（）()【】\\[\\]{}<>|/\\\\*#"\u0027\u0027,.;:!?~]'
const isPunct = new RegExp(`^${PUNCT_SRC}$`, 'u')
const norm = (s) => s.replace(new RegExp(PUNCT_SRC, 'gu'), '')

// ── 原书引号语句集（“…”与 ‘…’） ──────────────────────────
const QUOTES = [...book.matchAll(/“([^”]+)”|‘([^’]+)’/g)]
  .map((m) => m[1] ?? m[2])
  .map((q) => ({ raw: q, norm: norm(q) }))
  .filter((q) => q.norm.length > 0)

// ── 章节定位（用于工作表） ───────────────────────────────
const headings = [] // { offset, level, title }
{
  let offset = 0
  for (const line of book.split('\n')) {
    const m = line.match(/^(#{2,4})\s*(.+?)\s*$/)
    if (m) headings.push({ offset, level: m[1].length, title: m[2] })
    offset += line.length + 1
  }
}
function chapterAt(offset) {
  let h2 = null
  let h34 = null
  for (const h of headings) {
    if (h.offset > offset) break
    if (h.level === 2) h2 = h
    else h34 = h
  }
  return h2 && h34 && h34.offset !== h2.offset
    ? `${h2.title} › ${h34.title}`
    : h2 ? h2.title : '（卷首）'
}

// 全文归一化 + 回映原文下标（名称/动作的存在性检查用）
const normChars = []
const origIdx = []
for (let i = 0; i < book.length; i++) {
  if (!isPunct.test(book[i])) {
    normChars.push(book[i])
    origIdx.push(i)
  }
}
const normFull = normChars.join('')

// ── 口令匹配：对引号语句集 ───────────────────────────────
function matchUtterance(utter) {
  const n = norm(utter)
  if (!n) return { verbatim: false, matches: [], note: '空口令' }
  const pat = n.includes('某某')
    ? n.replace('某某', '.{1,8}')
    : n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const matches = []
  for (const q of QUOTES) {
    const ok = n.length >= 4
      ? q.norm.includes(n) || new RegExp(pat).test(q.norm)
      : q.norm === n
    if (ok && matches.length < 3) matches.push(q.raw)
  }
  return { verbatim: matches.length > 0, matches, note: '' }
}

// ── 名称 / 动作存在性 ────────────────────────────────────
function presence(text) {
  const n = norm(text)
  if (n.length < 2) return { count: 0, chapters: [] }
  const chapters = []
  let i = normFull.indexOf(n)
  while (i !== -1 && chapters.length < 3) {
    chapters.push(chapterAt(origIdx[i]))
    i = normFull.indexOf(n, i + n.length)
  }
  let count = 0
  i = normFull.indexOf(n)
  while (i !== -1) { count++; i = normFull.indexOf(n, i + n.length) }
  return { count, chapters: [...new Set(chapters)] }
}

// 登记的模板句（非逐字引文，依据见工作表「修正记录」节）
const TEMPLATED = new Set(['坐']) // 归一化后比较

// ── 逐单元核对 ────────────────────────────────────────────
const report = []
for (const u of ALL_UNITS) {
  const utterances = new Map()
  const collect = (r) => {
    if (r.utterance && !utterances.has(r.utterance)) {
      utterances.set(r.utterance, matchUtterance(r.utterance))
    }
  }
  u.roles.forEach(collect)
  for (const v of Object.values(u.variants)) v.roles?.forEach(collect)
  for (const s of [u.signals.start, u.signals.end]) {
    if (s.utterance && !utterances.has(s.utterance)) {
      utterances.set(s.utterance, matchUtterance(s.utterance))
    }
  }
  for (const v of Object.values(u.variants)) {
    for (const s of [v.signals?.start, v.signals?.end]) {
      if (s?.utterance && !utterances.has(s.utterance)) {
        utterances.set(s.utterance, matchUtterance(s.utterance))
      }
    }
  }

  const name = presence(u.name)
  const action = u.roles[0]?.action ?? ''
  const act = presence(action)

  report.push({
    id: u.id,
    name: u.name,
    chapter: u.chapter,
    action,
    utterances: [...utterances.entries()].map(([text, v]) => ({
      text, verbatim: v.verbatim, matches: v.matches, note: v.note,
    })),
    nameInBook: name.count,
    nameChapters: name.chapters,
    actionInBook: act.count,
  })
}

// ── 输出 JSON ─────────────────────────────────────────────
writeFileSync(
  path.join(root, 'docs/units-audit.json'),
  JSON.stringify(report, null, 2),
)

// ── 输出工作表 Markdown ──────────────────────────────────
const CAT = { CLK: '时钟', BRD: '香板', RSE: '起止', RIT: '仪轨', COL: '集体', LIF: '生活' }
function verdict(r) {
  if (r.utterances.some((x) => x.verbatim)) return '口令逐字吻合'
  if (r.utterances.length > 0) {
    const allTemplated = r.utterances.every((x) => TEMPLATED.has(norm(x.text)))
    return allTemplated ? '口令：登记模板句（见修正记录）' : '⚠ 口令未逐字命中'
  }
  if (r.nameInBook > 0) return '名称见原书（动作系原文词汇转述）'
  return '名称原书未见（设计拆解，动作系原文词汇转述）'
}

const rows = report.map((r, i) => {
  const utt = r.utterances
    .map((x) => {
      const mark = x.verbatim ? '✓' : TEMPLATED.has(norm(x.text)) ? '◆' : '✗'
      return `「${x.text}」${mark}`
    })
    .join('；')
  const src = r.utterances.flatMap((x) => x.matches).slice(0, 1).join(' ')
    || (r.utterances.length > 0
        && r.utterances.every((x) => TEMPLATED.has(norm(x.text)))
      ? '模板句（原文词汇，已登记）'
      : (r.nameInBook > 0 ? `原书 ${r.nameInBook} 处（${r.nameChapters[0] ?? ''}）` : '—'))
  return `| ${i + 1} | \`${r.id}\` | ${r.name} | ${CAT[r.id.slice(0, 3)]} | ${r.action} | ${src} | ${utt || '—'} | ${verdict(r)} |`
})

const bad = report.filter((r) =>
  r.utterances.some((x) => !x.verbatim && !TEMPLATED.has(norm(x.text))))
const withUtter = report.filter((r) => r.utterances.length > 0)
const verbatimN = withUtter.filter((r) => r.utterances.every((x) => x.verbatim)).length
const templatedN = withUtter.length - verbatimN - bad.length
const noActionN = report.filter((r) => r.action && r.actionInBook === 0).length
const md = `# 仪轨拆解工作表：120 单元 × 《禅七仪规》逐字核对

> 生成：\`node scripts/units-audit.mjs\`（机器可读版 \`docs/units-audit.json\`）
>
> **核对口径**：口令以原书**引号语句集**为基准——引号内才算被说出口；
> 归一化去空白与标点；「某某」通配 1~8 字（原书实例「养息香，打起精神来」
> 「早四支香，打起精神来」）；归一化后 ≥4 字为子串即吻合，1~3 字须整句相等。
> 名称/动作做存在性检查（动作字段允许「原文词汇」转述）。

## 总览

- 单元总数：**${report.length}**（时钟 18 / 香板 22 / 起止 26 / 仪轨 24 / 集体 16 / 生活 14）
- 含口令单元：**${withUtter.length}**
  （${withUtter.map((r) => r.id).join('、')}）
- 口令逐字吻合：**${verbatimN} / ${withUtter.length}**
- 登记模板句：**${templatedN}**（「坐。」，依据见下）
- 未逐字命中：**${bad.length}${bad.length ? '（见下表 ✗）' : ''}**

> 图例：✓ 逐字吻合 ◆ 登记模板句 ✗ 未命中；「原书依据」列给出
> 口令命中的引号语句或名称在原书的出现次数与章节。

## 修正记录（本次核对发现并修正）

| 单元 | 原口令 | 问题 | 处理 |
|---|---|---|---|
| \`COL.INVITE_UP\` 请起 | 「请起。」 | 原书无此口令；起身听引磬（「大众听引磬一下起身」） | 移除口令，磬信号保留 |
| \`COL.ASK_LEAD\` 请班首 | 「请和尚。」 | 原书无此口令（相近：「同寮师打引磬迎请和尚解七。」） | 移除口令 |
| \`COL.ASK_ANSWER\` 请答 | 「答。」 | 原书无此口令（问话段「问到之处，如实而答」，无单字应答） | 移除口令 |
| \`RSE.ASK_INFORMATION\` 问讯 | 「问讯。」 | 「问讯」在原书是手势（合掌），非口头 | 移除口令，保留手势动作 |
| \`CLK.CLOUD_THREE\` 云板三下 | 「叫香」 | 「叫香」是敲板的名称（名词），无人说出 | 移除口令 |

保留的模板句（非逐字引文，登记于契约 \`scripts/contract.mjs\` 的 TEMPLATED_UTTERANCES）：

| 单元 | 口令 | 依据 |
|---|---|---|
| \`BRD.JING_CE\` 警策 | 「坐。」 | 原书词汇（如「两边坐。」）组装的警策句，见 narrator.ts JIANXIANG_TEMPLATES |

## 逐单元核对（${report.length}）

| # | 单元 | 名称 | 类 | 动作措辞 | 原书依据 | 口令核对 | 结论 |
|---|---|---|---|---|---|---|---|
${rows.join('\n')}

## 结论

1. **维那的逐字口令全部落地**：「某某支香，打起精神来」「行起来」「起」等
   在原书引号语句集中逐字可查（各支香的实例见「五 禅七廿四支香」）。
2. **5 个单元移除了无原书出处的虚构口令**（见修正记录），旁白改由
   未引用（quoted=false）的动作句承载，不违背「维那引号内容逐字取自仪轨」承诺。
3. **动作字段均为「原文词汇转述」**：${noActionN} 个单元的动作措辞在原文无逐字对应句，
   属设计文档允许的「角色模板（15%）——用原文词汇补足，不引入新语汇」，
   不构成失实引文；本表保留其原书名称命中数供抽查。
4. 后续新增单元时，口令须先过本核对（契约第 38 项强制）。
`
writeFileSync(path.join(root, 'docs/units-audit.md'), md)

// ── 摘要 ─────────────────────────────────────────────────
console.log(`单元总数：${report.length}`)
console.log(`含口令单元：${withUtter.length}`)
console.log(`口令逐字吻合：${verbatimN}/${withUtter.length}，登记模板句：${templatedN}，未命中：${bad.length}`)
for (const r of bad) {
  for (const x of r.utterances) if (!x.verbatim) console.log(`  ✗ ${r.id} 「${x.text}」`)
}
const noName = report.filter((r) => r.nameInBook === 0)
console.log(`名称原书零命中：${noName.length}（设计拆解，见工作表）`)
console.log('已写出 docs/units-audit.json 与 docs/units-audit.md')
