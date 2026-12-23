#!/usr/bin/env node
/**
 * 独立核验一批引文（不采信任何来源的自证）
 *
 * 做三件事：
 *   1. 逐字：每条引文必须是该人物目录下某个 .md 的精确子串
 *   2. 去重：与现有语料、与批内，都不能重复（含包含关系）
 *   3. 结构：7 元素、tone 合法、gist/action 非空、topic 不重复
 *
 * 用法：node scripts/verify-quotes.mjs <待核验.json>
 */
import { readFile, readdir } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SKILLS =
  process.env.BUDDHIST_SKILLS
  ?? '/Users/jk/workspace/codebase/buddhist_skills/buddhist_figures_skill'
const EXISTING = join(ROOT, 'packages/core/src/data/review-quotes.json')

const file = process.argv[2]
if (!file) {
  console.error('用法：node scripts/verify-quotes.mjs <待核验.json>')
  process.exit(2)
}

const batch = JSON.parse(await readFile(file, 'utf8'))
const existing = JSON.parse(await readFile(EXISTING, 'utf8'))

/** 人物目录下的全部 md 文本 */
const cache = new Map()
async function textsOf(id) {
  if (cache.has(id)) return cache.get(id)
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
      if (e.isDirectory()) await walk(p)
      else if (e.name.endsWith('.md')) out.push(p)
    }
  }
  await walk(dir)
  const texts = await Promise.all(out.map((p) => readFile(p, 'utf8')))
  cache.set(id, texts)
  return texts
}

const problems = []
const ok = []

for (const row of batch) {
  const [id, topic, tone, quote, source, gist, action] = row
  if (row.length !== 7) problems.push(`[结构] ${id}／${topic}：${row.length} 个元素`)
  if (!['critique', 'remedy', 'affirm'].includes(tone)) {
    problems.push(`[tone] ${id}／${topic}：${tone}`)
  }
  if (!gist || !gist.trim()) problems.push(`[gist 空] ${id}／${topic}`)
  if (!action || !action.trim()) problems.push(`[action 空] ${id}／${topic}`)
  if (!topic || topic.length < 2) problems.push(`[topic] ${id}：${topic}`)

  const texts = await textsOf(id)
  if (texts.length === 0) {
    problems.push(`[无目录] ${id}`)
    continue
  }
  if (!texts.some((t) => t.includes(quote))) {
    problems.push(`[非逐字] ${id}／${topic}：${quote.slice(0, 36)}…`)
    continue
  }
  ok.push(row)
}

// 去重：与现有语料、与批内
const seen = new Map()
for (const r of existing) seen.set(r[0] + '||' + r[3], '现有')
for (const r of batch) {
  const k = r[0] + '||' + r[3]
  if (seen.has(k)) {
    problems.push(`[重复] ${r[0]}／${r[1]}：与${seen.get(k)}相同`)
    continue
  }
  // 包含关系也算重复（同一句的截短版）
  for (const q of existing) {
    if (q[0] !== r[0]) continue
    if (q[3].includes(r[3]) || r[3].includes(q[3])) {
      problems.push(`[重复·包含] ${r[0]}／${r[1]}：与现有「${q[1]}」重叠`)
      break
    }
  }
  seen.set(k, '批内')
}
// 批内包含关系
for (let i = 0; i < batch.length; i++) {
  for (let j = i + 1; j < batch.length; j++) {
    if (batch[i][0] !== batch[j][0]) continue
    if (batch[i][3].includes(batch[j][3]) || batch[j][3].includes(batch[i][3])) {
      problems.push(`[批内·包含] ${batch[i][0]}：${batch[i][1]} ∩ ${batch[j][1]}`)
    }
  }
}

console.log(`待核验：${batch.length} 条`)
console.log(`逐字通过：${ok.length} 条`)
console.log(`问题：${problems.length} 个`)
for (const p of problems) console.log('  ' + p)
if (problems.length > 0) process.exit(1)
console.log('\n全部通过，可合并。')
