#!/usr/bin/env node
/**
 * 构建脚本（零依赖）
 *
 * 做三件事：
 *   1. 用 Node 内置 stripTypeScriptTypes 剥离 TS 类型
 *   2. 重写 import 路径：.ts -> .js，并解析相对路径到 dist
 *   3. 产出 apps/web/dist/
 *
 * 用法：node scripts/build.mjs
 */
import { readFile, writeFile, mkdir, rm, cp, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve, relative, join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripTypeScriptTypes } from 'node:module'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const WEB = join(ROOT, 'apps/web')
const DIST = join(WEB, 'dist')

/** 需要参与构建的 TS 源码根 */
const SOURCE_ROOTS = [
  { from: join(ROOT, 'packages'), to: 'packages' },
  { from: join(WEB, 'src'), to: 'apps/web/src' },
]

/** 收集所有 .ts 文件（排除测试与声明） */
async function collect(dir, base = '') {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'test' || entry.name === '__tests__') continue
      out.push(...(await collect(full, join(base, entry.name))))
    } else if (
      entry.name.endsWith('.ts') &&
      !entry.name.endsWith('.d.ts') &&
      !entry.name.endsWith('.test.ts') &&
      // sw.ts 单独处理：产出到 dist 根目录（作用域才覆盖全应用）
      entry.name !== 'sw.ts'
    ) {
      out.push(join(base, entry.name))
    }
  }
  return out
}

/**
 * 重写 import/export-from 的模块说明符。
 * 规则：
 *   - 相对路径且以 .ts 结尾 -> 换成 .js
 *   - 相对路径且不带扩展名 -> 补 .js
 *   - 绝对/包路径 -> 保持
 */
function rewriteSpecifiers(code) {
  const re =
    /(\bfrom\s*|\bimport\s*\(\s*|\bexport\s+\*\s+from\s*|\bimport\s+)(['"])([^'"]+)\2/g
  return code.replace(re, (m, kw, q, spec) => {
    if (!spec.startsWith('.')) return m
    let s = spec
    if (s.endsWith('.ts')) s = s.slice(0, -3) + '.js'
    else if (!extname(s)) s = s + '.js'
    return `${kw}${q}${s}${q}`
  })
}

/** 处理 TS 特有语法：enum / namespace / 参数属性 */
function rejectUnsupported(code, file) {
  const problems = []
  if (/^\s*enum\s/m.test(code)) problems.push('enum')
  if (/^\s*(declare\s+)?namespace\s/m.test(code)) problems.push('namespace')
  if (/constructor\s*\([^)]*\b(private|public|protected|readonly)\s/m.test(code)) {
    problems.push('参数属性')
  }
  if (problems.length) {
    throw new Error(`${file}: 包含 Node strip-only 不支持的语法：${problems.join(', ')}`)
  }
}

async function build() {
  await rm(DIST, { recursive: true, force: true })
  await mkdir(DIST, { recursive: true })

  let count = 0
  const warnings = []

  for (const root of SOURCE_ROOTS) {
    if (!existsSync(root.from)) continue
    const files = await collect(root.from)
    for (const rel of files) {
      const src = join(root.from, rel)
      const code = await readFile(src, 'utf8')
      rejectUnsupported(code, rel)
      let js
      try {
        js = stripTypeScriptTypes(code, { mode: 'strip' })
      } catch (err) {
        throw new Error(`${rel}: 剥离类型失败 — ${err.message}`)
      }
      js = rewriteSpecifiers(js)
      const outRel = join(root.to, rel.replace(/\.ts$/, '.js'))
      const outPath = join(DIST, outRel)
      await mkdir(dirname(outPath), { recursive: true })
      await writeFile(outPath, js, 'utf8')
      count++
    }
  }

  // 静态资源
  for (const f of ['index.html', 'styles.css', 'manifest.webmanifest']) {
    await cp(join(WEB, f), join(DIST, f))
  }
  // 图标：按 apps/web/ 下实际存在的图标文件收集，不写死清单——
  // 写死过一次，apple-touch-icon.png 就漏进了产物（iOS 主屏会没图标）。
  for (const f of await readdir(WEB)) {
    if (!/\.(svg|png)$/.test(f)) continue
    await cp(join(WEB, f), join(DIST, f))
  }

  // 内置的佛教人物 Skill 库（随产物分发，供 App 内路由与点评用）
  {
    const skillsSrc = join(WEB, 'skills')
    if (existsSync(skillsSrc)) {
      await cp(skillsSrc, join(DIST, 'skills'), { recursive: true })
    }
  }

  // Service Worker 放到 dist 根目录（不是 apps/web/src/ 下）：
  // SW 的作用域默认是它所在目录及其以下，放在子目录里就管不到页面（/），
  // 注册会抛 SecurityError。放根目录才能覆盖整个应用，实现离线可用。
  {
    const swSrc = join(WEB, 'src', 'sw.ts')
    if (existsSync(swSrc)) {
      const swJs = stripTypeScriptTypes(await readFile(swSrc, 'utf8'), { mode: 'strip' })
      await writeFile(join(DIST, 'sw.js'), swJs, 'utf8')
    }
  }

  // index.html 里的模块入口改为打包后的相对路径
  const html = await readFile(join(DIST, 'index.html'), 'utf8')
  const patched = html
    .replace('./src/main.ts', './apps/web/src/main.js')
    .replace('./styles.css', './styles.css')
  await writeFile(join(DIST, 'index.html'), patched, 'utf8')

  console.log(`构建完成：${count} 个模块 -> ${relative(ROOT, DIST)}`)
  if (warnings.length) {
    for (const w of warnings) console.warn('  ! ' + w)
  }
}

build().catch((err) => {
  console.error('构建失败：', err.message)
  process.exit(1)
})
