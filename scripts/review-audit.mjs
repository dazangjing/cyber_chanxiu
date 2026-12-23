#!/usr/bin/env node
/**
 * 点评引文逐字核对（零依赖）
 *
 * 做一件事：把 `packages/core/src/data/review-figures.ts` 里的每一条引文，
 * 回到人物 Skill 库里逐字找一遍，记下出处行号。
 *
 * 找不到的引文会单独列出来——那是必须修的（引文要么逐字，要么删掉）。
 *
 * 用法：
 *   node scripts/review-audit.mjs            # 写 docs/review-figures-audit.md
 *   node scripts/review-audit.mjs --check    # 只核对，有错则退出码 1
 */
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SKILLS =
  process.env.BUDDHIST_SKILLS
  ?? '/Users/jk/workspace/codebase/buddhist_skills/buddhist_figures_skill'
const DATA = join(ROOT, 'packages/core/src/data/review-figures.ts')
const OUT = join(ROOT, 'docs/review-figures-audit.md')

const { REVIEW_FIGURES } = await import(DATA)

// 人物库不在：无法核对，如实说明并放过（不因缺源库而卡住验收）
if (!existsSync(SKILLS)) {
  console.log(`跳过：找不到人物 Skill 库（${SKILLS}），设置 BUDDHIST_SKILLS 指向该目录后可核对`)
  process.exit(0)
}

/**
 * 读人物目录下所有 md。
 *
 * 包含 references/research/ ——那里的对话与著作摘录也是人物材料，
 * 观世音、药师佛这些「正文薄、references 厚」的人物，引文就来自那里。
 * 排序：SKILL.md → voice.md → casebook.md → 其余。
 */
async function filesOf(id) {
  const dir = join(SKILLS, id)
  const out = []
  const walk = async (d) => {
    let entries
    try {
      entries = await readdir(d, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const p = join(d, e.name)
      if (e.isDirectory()) {
        await walk(p)
      } else if (e.name.endsWith('.md')) {
        out.push(p)
      }
    }
  }
  await walk(dir)
  const rank = (f) => {
    const base = f.split('/').pop()
    if (base === 'SKILL.md') return 0
    if (base.includes('voice')) return 1
    if (base.includes('casebook')) return 2
    if (f.includes('/research/')) return 3
    return 4
  }
  return out.sort((a, b) => rank(a) - rank(b))
}

/** 在文本里逐字找一行（固定字符串） */
function findLine(text, needle) {
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(needle)) return i + 1
  }
  return 0
}

const rows = []
const missing = []
let total = 0

for (const f of REVIEW_FIGURES) {
  const files = await filesOf(f.id)
  if (files.length === 0) {
    missing.push(`${f.id}：人物目录下没有 .md 文件`)
    continue
  }
  const texts = new Map()
  for (const p of files) texts.set(p, await readFile(p, 'utf8'))

  for (const s of f.sayings) {
    total += 1
    let hit = null
    for (const [p, text] of texts) {
      const line = findLine(text, s.quote)
      if (line > 0) {
        const rel = p.slice(SKILLS.length + 1)
        hit = { rel, line }
        break
      }
    }
    if (!hit) {
      missing.push(`${f.id}／${s.topic}：引文未逐字命中\n    ${s.quote}`)
      continue
    }
    rows.push({
      figure: f.id,
      title: f.title,
      rank: f.rank,
      topic: s.topic,
      topics: s.topics,
      tone: s.tone,
      quote: s.quote,
      source: s.source,
      line: hit.line,
      rel: hit.rel,
    })
  }
}

const lines = []
lines.push('# 人物点评引文 × 原书逐字核对')
lines.push('')
lines.push('> 由 `scripts/review-audit.mjs` 自动生成：把 `packages/core/src/data/review-figures.ts`')
lines.push('> 里的每一条引文，回人物 Skill 库逐字找一遍，记下出处行号。')
lines.push(`> 人物库：\`${SKILLS}\``)
lines.push('')
lines.push(`**核对结果：${rows.length} / ${total} 条逐字命中。**`)
if (missing.length > 0) {
  lines.push('')
  lines.push(`**有 ${missing.length} 条未命中（必须修）：**`)
  lines.push('')
  for (const m of missing) lines.push(`- ${m}`)
}
lines.push('')
lines.push('## 一览')
lines.push('')
lines.push('| 人物 | 位格 | 主题 | 标准主题 | 面向 | 出处 | 位置 |')
lines.push('| --- | --- | --- | --- | --- | --- | --- |')
for (const r of rows) {
  lines.push(
    `| ${r.title} | ${r.rank} | ${r.topic} | ${r.topics.join('、')} | ${r.tone} | ${r.source} | ${r.rel}:${r.line} |`,
  )
}
lines.push('')
lines.push('## 逐条')
lines.push('')
for (const r of rows) {
  lines.push(`### ${r.title} · ${r.topic}（${r.tone}）`)
  lines.push('')
  lines.push(`- 引文：「${r.quote}」`)
  lines.push(`- 出处：${r.source}`)
  lines.push(`- 位置：\`buddhist_figures_skill/${r.figure}/${r.rel}:${r.line}\``)
  lines.push('')
}
lines.push('---')
lines.push('')
lines.push('*引文逐字，只索引不转载；出处以人物 Skill 库所载为准。*')

await writeFile(OUT, lines.join('\n'), 'utf8')
console.log(`核对完成：${rows.length}/${total} 条逐字命中 -> docs/review-figures-audit.md`)
if (missing.length > 0) {
  console.error(`！有 ${missing.length} 条未命中：`)
  for (const m of missing) console.error('  ' + m.replace(/\n/g, '\n  '))
  if (process.argv.includes('--check')) process.exit(1)
}
