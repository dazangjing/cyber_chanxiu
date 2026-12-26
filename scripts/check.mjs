#!/usr/bin/env node
/**
 * 全量检查
 *
 * 1. 单元库自检
 * 2. 全量测试
 * 3. 构建
 * 4. 契约校验（对照设计文档的关键指标）
 * 5. 静音策略审计
 */
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function run(cmd, args, label) {
  process.stdout.write(`\n── ${label} ──\n`)
  try {
    const out = execFileSync(cmd, args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    process.stdout.write(out)
    return { ok: true, out }
  } catch (err) {
    process.stdout.write(err.stdout ?? '')
    process.stderr.write(err.stderr ?? '')
    return { ok: false, out: err.stdout ?? '' }
  }
}

let failed = false

// 1. 全量测试
const t = run(
  process.execPath,
  [
    '--experimental-strip-types', '--test',
    'packages/core/test/*.test.ts',
    'packages/ui/test/*.test.ts',
    'packages/platform/web/test/*.test.ts',
    'apps/web/test/*.test.ts',
  ],
  '测试',
)
if (!t.ok) failed = true

// 2. 构建
const b = run(process.execPath, ['scripts/build.mjs'], '构建')
if (!b.ok) failed = true

// 3. 浏览器冒烟
const s = run(process.execPath, ['scripts/smoke.mjs'], '浏览器冒烟')
if (!s.ok) failed = true

// 4. 版本号：version 文件是真源，各处都要一致
{
  const { readFileSync: rf, writeFileSync: wf } = await import('node:fs')
  const { join: j } = await import('node:path')
  const version = rf(j(ROOT, 'version'), 'utf8').trim()
  const problems = []
  if (!/^\d+\.\d+\.\d+/.test(version)) problems.push(`version 文件格式不对：${version}`)

  // package.json 是 npm 元数据，由 version 文件同步（不是反过来）。
  // 先同步再校验，否则版本刚改过时必然报一次不一致。
  const pkgPath = j(ROOT, 'package.json')
  const pkg = JSON.parse(rf(pkgPath, 'utf8'))
  if (pkg.version !== version) {
    pkg.version = version
    wf(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
    console.log(`  · package.json 已同步到 ${version}`)
  }

  // 桌面端：构建时会注入，但源码里的默认值也跟着同步，
  // 免得「version 文件改了、桌面端还写着旧号」这种分裂。
  const deskPkgPath = j(ROOT, 'apps/desktop/package.json')
  const deskPkg = JSON.parse(rf(deskPkgPath, 'utf8'))
  if (deskPkg.version !== version) {
    deskPkg.version = version
    wf(deskPkgPath, JSON.stringify(deskPkg, null, 2) + '\n')
  }
  const preloadPath = j(ROOT, 'apps/desktop/preload.js')
  const preload = rf(preloadPath, 'utf8')
  // 两种写法都要认：
  //   旧 —— `window.__CHANXIU_DESKTOP__ = '0.1.1'`
  //   新 —— `contextBridge.exposeInMainWorld('__CHANXIU_DESKTOP__', '0.1.1')`
  const pm = /__CHANXIU_DESKTOP__['"]?\s*[,)]\s*'([^']*)'/.exec(preload)
    ?? /__CHANXIU_DESKTOP__\s*=\s*'([^']*)'/.exec(preload)
  if (!pm) problems.push('apps/desktop/preload.js 没有版本标记')
  else if (pm[1] !== version) {
    wf(preloadPath, preload.replace(
      /('__CHANXIU_DESKTOP__['"]?\s*[,)]\s*)'[^']*'/,
      `$1'${version}'`).replace(
      /(__CHANXIU_DESKTOP__\s*=\s*)'[^']*'/,
      `$1'${version}'`))
  }

  // iOS：构建时由 build.sh 注入；源码里的默认值也跟着同步
  const plistPath = j(ROOT, 'apps/ios/Chanxiu/Chanxiu/Info.plist')
  const plist = rf(plistPath, 'utf8')
  const sv = /(<key>CFBundleShortVersionString<\/key>\s*<string>)([^<]*)(<\/string>)/.exec(plist)
  if (!sv) problems.push('Info.plist 没有 CFBundleShortVersionString')
  else if (sv[2] !== version) {
    wf(plistPath, plist.replace(sv[0], sv[1] + version + sv[3]))
  }

  console.log(`\n── 版本号 ──`)
  console.log(`  ${problems.length ? '✘' : '✔'} version 文件：${version}` +
    (problems.length ? `\n     ${problems.join('\n     ')}` : ' · package.json / 桌面端一致'))
  if (problems.length) failed = true
}

// 5. 契约校验
const c = run(process.execPath, ['scripts/contract.mjs'], '契约校验')
if (!c.ok) failed = true

// 5. 点评引文逐字核对（人物库不在时自动跳过）
const a = run(process.execPath, ['scripts/review-audit.mjs', '--check'], '引文核对')
if (!a.ok) failed = true

// 5.5 仪轨释义核对：每个动作都有「为何如此」，引文逐字命中原书
const w = run(process.execPath, ['scripts/why-audit.mjs', '--check'], '仪轨释义核对')
if (!w.ok) failed = true

// 6. 图标资产：黑金与金黄两版，图形一致，apple-touch-icon 是 PNG
{
  const { readFileSync: rf, existsSync: ex } = await import('node:fs')
  const { join: j } = await import('node:path')
  const icon = rf(j(ROOT, 'apps/web/icon.svg'), 'utf8')
  const gold = rf(j(ROOT, 'apps/web/icon-gold.svg'), 'utf8')
  const shape = (t) => (t.match(/d="(M[^"]*)"/) ?? [])[1]
  const same = shape(icon) === shape(gold)
  const missing = ['apps/web/icon.svg', 'apps/web/icon-gold.svg', 'apps/web/apple-touch-icon.png']
    .filter((f) => !ex(j(ROOT, f)))
  const html = rf(j(ROOT, 'apps/web/index.html'), 'utf8')
  const touch = /<link rel="apple-touch-icon" href="([^"]+)"/.exec(html)?.[1] ?? ''
  const ok = same && missing.length === 0 && touch.endsWith('.png')
  console.log(`\n── 图标资产 ──`)
  console.log(`  ${ok ? '✔' : '✘'} 圆相：黑金 + 金黄两版，图形${same ? '一致' : '不一致'}；` +
    `apple-touch-icon：${touch || '缺'}${missing.length ? `；缺 ${missing.join('、')}` : ''}`)
  if (!ok) failed = true
}

console.log('')
if (failed) {
  console.error('检查未通过')
  process.exit(1)
}
console.log('全部检查通过')
