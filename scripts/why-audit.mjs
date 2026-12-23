#!/usr/bin/env node
/**
 * 仪轨释义核对
 *
 * 三件事：
 *   1. 每个仪轨单元都有「为何如此」——缺一条就是漏了一个动作
 *   2. 依据等级合法（text / tradition / app）
 *   3. 标为「原书自陈」的，quote 必须逐字命中《禅七仪规》
 *
 * 第 3 条是这套东西的底线：
 * 释义最大的风险是把通说冒充原话。引文逐字对不上，
 * 读者就没法分辨哪句是祖师的、哪句是我们加的。
 *
 * 用法：node scripts/why-audit.mjs [--check]
 */
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const CHECK_ONLY = process.argv.includes('--check')

const FILES = {
  CLK: 'why.clk.ts',
  BRD: 'why.brd.ts',
  RSE: 'why.rse.ts',
  RIT: 'why.rit.ts',
  COL: 'why.col.ts',
  LIF: 'why.lif.ts',
}

const problems = []
const note = (m) => problems.push(m)

/** 读一个 why 文件里的条目 */
function parseWhyFile(text) {
  const out = []
  // 匹配：'XXX.ID': { why: "...", effect: "...", basis: '...', quote: "..." }
  const re = /'([A-Z]+[._][A-Z0-9_]+)'\s*:\s*\{([\s\S]*?)\n  \}/g
  let m
  while ((m = re.exec(text))) {
    const id = m[1]
    const body = m[2]
    // 字符串可能是单引号也可能是双引号（值里用的是中文引号「」，不会混淆）
    const pick = (key) => {
      const q = new RegExp(key + ":\\s*(['\"])(.*?)\\1").exec(body)
      return q ? q[2] : null
    }
    const basisM = /basis:\s*['"](\w+)['"]/.exec(body)
    const quoteM = /quote:\s*(['\"])(.*?)\1/.exec(body)
    out.push({
      id,
      why: pick('why'),
      effect: pick('effect'),
      basis: basisM ? basisM[1] : null,
      quote: quoteM ? quoteM[2] : null,
    })
  }
  return out
}

const srcRaw = await readFile(join(ROOT, 'chantangyigui.md'), 'utf8')
const src = srcRaw.replace(/\s+/g, '')

let all = []
for (const [cat, file] of Object.entries(FILES)) {
  const p = join(ROOT, 'packages/core/src/units', file)
  if (!existsSync(p)) {
    note(`${cat}：缺少 ${file}`)
    continue
  }
  const items = parseWhyFile(await readFile(p, 'utf8'))
  if (items.length === 0) note(`${cat}：${file} 里没解析出条目`)
  all = all.concat(items)
}

// ── 覆盖：与实际单元比对 ────────────────────────────────
const coreIndex = await readFile(join(ROOT, 'packages/core/src/index.ts'), 'utf8')
void coreIndex
const unitIds = new Set()
for (const file of ['clock.ts', 'board.ts', 'rise.ts', 'ritual.ts', 'collective.ts', 'life.ts']) {
  const text = await readFile(join(ROOT, 'packages/core/src/units', file), 'utf8')
  for (const m of text.matchAll(/id:\s*'([A-Z]+[._][A-Z0-9_]+)'/g)) unitIds.add(m[1])
}

const covered = new Set(all.map((x) => x.id))
for (const id of unitIds) {
  if (!covered.has(id)) note(`单元 ${id} 没有「为何如此」`)
}
for (const x of all) {
  if (!unitIds.has(x.id)) note(`${x.id} 不在单元表里（多余条目）`)
}

// ── 逐条检查 ───────────────────────────────────────────
const stat = { text: 0, tradition: 0, app: 0 }
for (const x of all) {
  if (!x.why || !x.why.trim()) note(`${x.id}：why 为空`)
  if (!x.effect || !x.effect.trim()) note(`${x.id}：effect 为空`)
  if (!['text', 'tradition', 'app'].includes(x.basis)) {
    note(`${x.id}：basis 非法（${x.basis}）`)
    continue
  }
  stat[x.basis]++
  if (x.basis === 'text') {
    if (!x.quote) {
      note(`${x.id}：标为「原书自陈」却没有 quote`)
    } else if (!src.includes(x.quote.replace(/\s+/g, ''))) {
      note(`${x.id}：引文未逐字命中《禅七仪规》——「${x.quote.slice(0, 40)}…」`)
    }
  } else if (x.quote) {
    note(`${x.id}：basis 是 ${x.basis} 却带了 quote`)
  }
}

// ── 步骤级：索引不能越界 ────────────────────────────────
const stepsRaw = await readFile(join(ROOT, 'packages/core/src/units/steps.ts'), 'utf8')
const stepWhyRaw = existsSync(join(ROOT, 'packages/core/src/units/steps-why.ts'))
  ? await readFile(join(ROOT, 'packages/core/src/units/steps-why.ts'), 'utf8')
  : ''

// steps.ts 的条目数
const stepCounts = {}
for (const m of stepsRaw.matchAll(/'([A-Z]+[._][A-Z0-9_]+)'\s*:\s*\[([\s\S]*?)\n  \],/g)) {
  stepCounts[m[1]] = (m[2].match(/\{ text:/g) || []).length
}
// steps-why.ts 的索引数
for (const m of stepWhyRaw.matchAll(/'([A-Z]+[._][A-Z0-9_]+)'\s*:\s*\[([\s\S]*?)\n  \],/g)) {
  const id = m[1]
  const n = (m[2].match(/\n    \{/g) || []).length
  const total = stepCounts[id] ?? 0
  if (total === 0) note(`步骤释义 ${id}：steps.ts 里没有这个单元`)
  else if (n > total) note(`步骤释义 ${id}：索引 ${n} 条，超过该单元的 ${total} 步`)
  else if (n < total) note(`步骤释义 ${id}：只写了 ${n} 条，该单元有 ${total} 步`)
}

// ── 步骤级引文也要逐字命中 ──────────────────────────────
const stepQuoteRe = /quote:\s*(['\"])(.*?)\1/g
for (const m of stepWhyRaw.matchAll(stepQuoteRe)) {
  const q = m[2]
  if (!src.includes(q.replace(/\s+/g, ''))) {
    note(`步骤引文未逐字命中：「${q.slice(0, 40)}…」`)
  }
}

// ── 报告 ────────────────────────────────────────────────
const total = all.length
const coveredN = [...unitIds].filter((id) => covered.has(id)).length
const unitTotal = unitIds.size
const stepWhyN = Object.keys(stepCounts).filter((id) => {
  const m = new RegExp("'" + id + "'\\s*:\\s*\\[").exec(stepWhyRaw)
  return !!m
}).length
const stepTotal = Object.keys(stepCounts).length

// 引文核对计数（正文 + 步骤）
const textQuotes = all.filter((x) => x.basis === 'text')
let quoteHit = 0
for (const x of textQuotes) {
  if (x.quote && src.includes(x.quote.replace(/\s+/g, ''))) quoteHit++
}
const stepQuotes = [...stepWhyRaw.matchAll(/quote:\s*(['\"])(.*?)\1/g)].map((m) => m[2])
let stepQuoteHit = 0
for (const q of stepQuotes) {
  if (src.includes(q.replace(/\s+/g, ''))) stepQuoteHit++
}

console.log(`单元释义：${coveredN} / ${unitTotal} 个单元都有（文件条目 ${total} 条）`)
console.log(`  依据分级：原书自陈 ${stat.text} · 禅门通说 ${stat.tradition} · 今用解读 ${stat.app}`)
console.log(`  引文逐字命中：${quoteHit} / ${textQuotes.length}`)
console.log(`步骤释义：${stepWhyN} / ${stepTotal} 个有步骤的单元`)
console.log(`  步骤引文逐字命中：${stepQuoteHit} / ${stepQuotes.length}`)

// 报告文档（契约读它）
const md = [
  '# 仪轨释义核对',
  '',
  '> 由 `scripts/why-audit.mjs` 自动生成：每个仪轨单元是否都有「为何如此」，',
  '> 以及标为「原书自陈」的引文是否逐字命中《禅七仪规》。',
  '',
  `**单元释义：${coveredN} / ${unitTotal} 个单元都有（文件条目 ${total} 条）。**`,
  '',
  `**依据分级：原书自陈 ${stat.text} · 禅门通说 ${stat.tradition} · 今用解读 ${stat.app}。**`,
  '',
  `**引文逐字命中：${quoteHit} / ${textQuotes.length}。**`,
  '',
  `**步骤释义：${stepWhyN} / ${stepTotal} 个有步骤的单元；步骤引文逐字命中：${stepQuoteHit} / ${stepQuotes.length}。**`,
  '',
  problems.length ? `## 有 ${problems.length} 处问题（必须修）` : '## 无问题',
  '',
  ...(problems.length ? problems.map((p) => `- ${p}`) : []),
  '',
].join('\n')
await writeFile(join(ROOT, 'docs/why-audit.md'), md, 'utf8')

if (problems.length) {
  console.log(`\n✘ 有 ${problems.length} 处问题：`)
  for (const p of problems) console.log('  ' + p)
  process.exit(1)
}
console.log('\n✔ 全部通过：每个动作都有释义，引文逐字命中原文')
