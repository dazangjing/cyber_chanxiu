#!/usr/bin/env node
/**
 * 把佛教人物 Skill 库装配进 App（零依赖）
 *
 * 做两件事：
 *   1. 读人物 Skill 库（阿藏 + 各位人物的 SKILL.md）
 *   2. 打成一份 `apps/web/skills/figures.json`，随 Web 产物分发
 *
 * App 装上这份库之后：
 *   - 离线也能按阿藏的路由表选人（路由表与人物材料都在本地）
 *   - 配了 API endpoint 时，可把「阿藏规则 + 选中人物的 SKILL.md」随请求发给模型，
 *     由模型按人物自己的材料与口吻点评
 *
 * 用法：
 *   node scripts/build-skills.mjs
 *   BUDDHIST_SKILLS=/path/to/buddhist_figures_skill node scripts/build-skills.mjs
 *
 * 源目录不存在时：保留已有产物（不报错），提示一次。
 */
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'apps/web/skills')
const OUT_FILE = join(OUT_DIR, 'figures.json')

/** 人物 Skill 库的位置 */
const SRC =
  process.env.BUDDHIST_SKILLS
  ?? '/Users/jk/workspace/codebase/buddhist_skills/buddhist_figures_skill'

/** 路由 Skill 的名字（它不是人物，是路由者） */
const ROUTER = '阿藏'

/** 读 frontmatter 里的 name 与 description */
function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---/.exec(text)
  if (!m) return { name: '', description: '' }
  const name = /^name:\s*(.+)$/m.exec(m[1])?.[1]?.trim() ?? ''
  const description = /^description:\s*([\s\S]*?)$/m.exec(m[1])?.[1]?.trim() ?? ''
  return { name, description }
}

async function main() {
  if (!existsSync(SRC)) {
    console.warn(`！找不到人物 Skill 库：${SRC}`)
    console.warn('  设置 BUDDHIST_SKILLS 指向该目录后重跑；本次保留已有产物。')
    if (existsSync(OUT_FILE)) {
      const s = await stat(OUT_FILE)
      console.warn(`  现有产物：apps/web/skills/figures.json（${Math.round(s.size / 1024)} KB）`)
    }
    return
  }

  const dirs = (await readdir(SRC, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()

  // 路由者（阿藏）：规则 + 索引
  const routerDir = join(SRC, ROUTER)
  let router = null
  if (existsSync(routerDir)) {
    const skill = await readFile(join(routerDir, 'SKILL.md'), 'utf8')
    const refs = {}
    const refDir = join(routerDir, 'references')
    if (existsSync(refDir)) {
      for (const f of await readdir(refDir)) {
        if (!f.endsWith('.md')) continue
        refs[f.replace(/\.md$/, '')] = await readFile(join(refDir, f), 'utf8')
      }
    }
    router = { skill, references: refs }
  }

  // 人物：SKILL.md 全文 + frontmatter
  const figures = {}
  for (const name of dirs) {
    if (name === ROUTER) continue
    const file = join(SRC, name, 'SKILL.md')
    if (!existsSync(file)) continue
    const text = await readFile(file, 'utf8')
    const fm = frontmatter(text)
    figures[name] = {
      id: name,
      name: fm.name || name,
      description: fm.description,
      skill: text,
    }
  }

  const doc = {
    format: 'chanxiu.skills',
    version: '1.0',
    generatedAt: new Date().toISOString().slice(0, 10),
    source: SRC,
    router,
    figures,
  }

  await mkdir(OUT_DIR, { recursive: true })
  const json = JSON.stringify(doc)
  await writeFile(OUT_FILE, json, 'utf8')

  const kb = Math.round(Buffer.byteLength(json, 'utf8') / 1024)
  console.log(
    `Skill 已装配：${Object.keys(figures).length} 位人物` +
    ` + ${router ? '路由（阿藏）' : '无路由'} -> apps/web/skills/figures.json（${kb} KB）`,
  )
}

main().catch((err) => {
  console.error('装配失败：', err.message)
  process.exit(1)
})
