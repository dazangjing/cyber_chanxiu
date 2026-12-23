#!/usr/bin/env node
/**
 * 桌面端发行（跨平台）
 *
 * 官方 Electron 运行时 + 本仓库壳 + web 构建产物 → 可分发包
 *
 * 用法：
 *   node scripts/desktop-release.mjs              # 当前平台
 *   node scripts/desktop-release.mjs --platform=win32
 *   node scripts/desktop-release.mjs --platform=darwin --arch=x64
 *   node scripts/desktop-release.mjs --smoke-only # 只跑冒烟，不打包
 *
 * 依赖：
 *   /tmp/chanxiu-tools/electron-v<版本>-<平台>-<架构>.zip
 *   （Windows 用 .zip，Linux 用 .tar.gz——两者内部结构不同）
 *
 * 产物：
 *   macOS   release/chanxiu-desktop-<版本>-<平台>-<架构>.zip  （内含 禅修.app）
 *   Windows release/chanxiu-desktop-<版本>-<平台>-<架构>.zip  （内含 禅修.exe）
 *   Linux   release/chanxiu-desktop-<版本>-<平台>-<架构>.tar.gz
 *
 * 零依赖：只用 Node 内置模块。
 */
import { execFileSync } from 'node:child_process'
import {
  cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile,
} from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RELEASE = join(ROOT, 'release')

// 版本号唯一真源：根目录的 version 文件（不是 package.json）
const VERSION = readFileSync(join(ROOT, 'version'), 'utf8').trim()
if (!VERSION) throw new Error('version 文件是空的')

// ── 参数 ──────────────────────────────────────────────────────

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}

const PLATFORM = arg('platform', process.platform)
const ARCH = arg('arch', process.arch)

// 工具缓存目录：优先 CHANXIU_TOOLS 环境变量，其次 /tmp/chanxiu-tools，
// 最后才是系统临时目录（Windows 没有 /tmp）
const TOOLS = process.env.CHANXIU_TOOLS
  || (PLATFORM !== 'win32' && existsSync('/tmp/chanxiu-tools') ? '/tmp/chanxiu-tools' : join(tmpdir(), 'chanxiu-tools'))
const SMOKE_ONLY = process.argv.includes('--smoke-only')

// Electron 官方发行包的命名
const ELECTRON_VERSION = '45.6.0'
const PLATFORM_TAG = PLATFORM === 'win32' ? 'win32' : PLATFORM === 'darwin' ? 'darwin' : 'linux'
const ARCH_TAG = ARCH === 'x64' ? 'x64' : ARCH === 'arm64' ? 'arm64' : 'armv7l'
// Windows/Linux 的 Electron 发行版是 zip（Linux 也有 tar.gz，但 zip 更通用）
const EXT = PLATFORM === 'linux' ? 'zip' : 'zip'
const RUNTIME_NAME = `electron-v${ELECTRON_VERSION}-${PLATFORM_TAG}-${ARCH_TAG}.${EXT}`

// ── 输出辅助 ──────────────────────────────────────────────────

const say = (m) => console.log(`\n\x1b[1m==> ${m}\x1b[0m`)
const note = (m) => console.log(`    ${m}`)
const die = (m) => { console.error(`\x1b[31m错误：${m}\x1b[0m`); process.exit(1) }

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { stdio: 'inherit', cwd: ROOT, ...opts })
}

// ── 运行时准备 ────────────────────────────────────────────────

function runtimePath() {
  const p = join(TOOLS, RUNTIME_NAME)
  return existsSync(p) ? p : null
}

function downloadRuntime() {
  const url = `https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/${RUNTIME_NAME}`
  die(`缺少 Electron 运行时：${RUNTIME_NAME}
  下载：${url}
  放到：${TOOLS}/${RUNTIME_NAME}
  或设 CHANXIU_TOOLS 指向别的目录。`)
}

function extractRuntime(runtime, dest) {
  say(`解包运行时（${RUNTIME_NAME}）`)
  if (RUNTIME_NAME.endsWith('.zip')) {
    run('unzip', ['-q', runtime, '-d', dest])
  } else {
    run('tar', ['-xzf', runtime, '-C', dest])
  }
}

// ── 组装壳 ────────────────────────────────────────────────────

/**
 * 把壳文件与 web 产物放进 Electron 的 resources/app 目录。
 *
 * 三平台的资源位置不同：
 *   macOS   Electron.app/Contents/Resources/app
 *   Windows Electron-win32-x64/resources/app
 *   Linux   Electron-linux-x64/resources/app
 */
async function findElectronDir(stage) {
  const entries = await readdir(stage, { withFileTypes: true })
  for (const e of entries) {
    if (!e.isDirectory()) continue
    if (PLATFORM === 'darwin') {
      const app = join(stage, e.name, 'Contents', 'Resources')
      if (existsSync(app)) return { root: join(stage, e.name), resources: app }
    } else {
      const res = join(stage, e.name, 'resources')
      if (existsSync(res)) return { root: join(stage, e.name), resources: res }
    }
  }
  return null
}

async function assemble(stage) {
  const found = await findElectronDir(stage)
  if (!found) die('解包后找不到 Electron 目录（发行包结构与预期不符）')

  const resApp = join(found.resources, 'app')
  await rm(resApp, { recursive: true, force: true })
  await mkdir(resApp, { recursive: true })

  for (const f of ['main.js', 'preload.js', 'package.json']) {
    await cp(join(ROOT, 'apps', 'desktop', f), join(resApp, f))
  }
  // 版本号注入：preload.js 的版本标记与 package.json 的 version
  // 都改成 version 文件里的值，不各自硬编码。
  const preloadPath = join(resApp, 'preload.js')
  const preload = await readFile(preloadPath, 'utf8')
  await writeFile(
    preloadPath,
    preload.replace(/window\.__CHANXIU_DESKTOP__\s*=\s*'[^']*'/,
      `window.__CHANXIU_DESKTOP__ = '${VERSION}'`),
  )
  const deskPkgPath = join(resApp, 'package.json')
  const deskPkg = JSON.parse(await readFile(deskPkgPath, 'utf8'))
  deskPkg.version = VERSION
  await writeFile(deskPkgPath, JSON.stringify(deskPkg, null, 2) + '\n')
  // 布局须与 main.js 的 BUNDLED_DIST（app/web/dist）一致
  await mkdir(join(resApp, 'web'), { recursive: true })
  await cp(join(ROOT, 'apps', 'web', 'dist'), join(resApp, 'web', 'dist'), { recursive: true })

  return found
}

// ── 品牌化 ────────────────────────────────────────────────────

/** 图标：由外层脚本生成，经环境变量传入（各平台工具不同） */
const ICON_PATH = process.env.CHANXIU_DESKTOP_ICON || ''

/** macOS：改 Info.plist */
async function brandMac(found) {
  const plist = join(found.root, 'Contents', 'Info.plist')
  if (!existsSync(plist)) return
  if (ICON_PATH && existsSync(ICON_PATH)) {
    await cp(ICON_PATH, join(found.root, 'Contents', 'Resources', 'icon.icns'))
    try {
      run('/usr/libexec/PlistBuddy', ['-c', 'Set :CFBundleIconFile icon', plist])
      note('图标：已安装 icon.icns')
    } catch { /* 图标失败不影响运行 */ }
  }
  const PB = '/usr/libexec/PlistBuddy'
  if (!existsSync(PB)) { note('PlistBuddy 不可用，跳过品牌化'); return }
  // 唯一 bundle ID：Electron 默认 com.github.Electron 与本机其它 Electron 应用冲突，
  // LaunchServices 的 open 会按 ID 命中错误副本
  run(PB, ['-c', 'Set :CFBundleIdentifier com.chanxiu.desktop', plist])
  run(PB, ['-c', 'Set :CFBundleName 禅修', plist])
  run(PB, ['-c', 'Set :CFBundleDisplayName 禅修', plist])
  note('已品牌化：CFBundleIdentifier=com.chanxiu.desktop，名称=禅修')
}

/** Windows：改 exe 资源名与版本信息（用 rcedit 需外部工具，无则跳过名称） */
async function brandWindows(found) {
  if (ICON_PATH && existsSync(ICON_PATH)) {
    await cp(ICON_PATH, join(found.root, 'icon.ico'))
    note('图标：已安装 icon.ico')
  }
  // Windows 下 exe 仍叫 Electron.exe；Electron 靠 exe 名决定 userData 目录名。
  // 改名会让 Electron 找不到自己的资源，故保持 Electron.exe，
  // 改用 package.json 的 productName / name 决定窗口与安装器名。
  note('Windows：不改 exe 名（Electron 依赖它定位资源）；品牌由 package.json 的 name 决定')
}

/** Linux：改 .desktop 文件与可执行名 */
async function brandLinux(found) {
  const exe = join(found.root, 'electron')
  const renamed = join(found.root, '禅修')
  if (existsSync(exe)) {
    await cp(exe, renamed)
    await rm(exe)
    try { await run('chmod', ['+x', renamed]) } catch { /* 尽力而为 */ }
  }
  const desktopFile = join(found.root, 'electron.desktop')
  if (existsSync(desktopFile)) {
    let txt = readFileSync(desktopFile, 'utf8')
    txt = txt.replace(/^Name=.*$/m, 'Name=禅修')
      .replace(/^Exec=.*$/m, 'Exec=禅修 %U')
    await writeFile(join(found.root, '禅修.desktop'), txt, 'utf8')
    await rm(desktopFile)
  }
  note('已品牌化：可执行名与 .desktop 条目改为「禅修」')
}

// ── 冒烟 ──────────────────────────────────────────────────────

/**
 * 打包后冒烟：真的启动一次，确认界面渲染、导航可点。
 *
 * 冒烟协议（跨平台一致）：
 *   标记文件 /tmp/chanxiu-smoke 存在 → 主进程进入 SMOKE 模式
 *   结果写 /tmp/chanxiu-smoke-result
 *   成功以 "SMOKE OK" 开头
 *
 * macOS 走 LaunchServices（会话沙箱禁写 HOME，Electron 直跑会静默退出）；
 * Windows/Linux 直接跑 exe。
 */
async function smoke(found) {
  say('冒烟（启动一次，确认界面渲染 + 导航可点）')
  const marker = join(tmpdir(), 'chanxiu-smoke')
  const result = join(tmpdir(), 'chanxiu-smoke-result')
  await rm(marker, { force: true })
  await rm(result, { force: true })
  await writeFile(marker, '', 'utf8')

  if (PLATFORM === 'darwin') {
    const app = join(found.root, 'Contents', 'MacOS', 'Electron')
    try {
      // 排除 ELECTRON_RUN_AS_NODE：若 shell 设了它，Electron 会被强制跑成纯 Node
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      execFileSync('open', ['-W', found.root], { stdio: 'ignore', env })
    } catch {
      note('open 启动失败，改为直跑')
      try { execFileSync(app, [], { stdio: 'ignore', env }) } catch { /* 冒烟失败由结果文件体现 */ }
    }
  } else {
    const exe = PLATFORM === 'win32'
      ? join(found.root, 'Electron.exe')
      : join(found.root, 'electron')
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    try {
      execFileSync(exe, [], { stdio: 'ignore', env })
    } catch { /* 冒烟失败由结果文件体现 */ }
  }

  // 轮询结果
  let text = null
  for (let i = 0; i < 40; i++) {
    if (existsSync(result)) {
      text = readFileSync(result, 'utf8').trim()
      break
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  await rm(marker, { force: true })
  await rm(result, { force: true })

  if (!text) die('冒烟失败：无结果文件（进程未运行到断言）')
  if (!text.startsWith('SMOKE OK')) die(`冒烟失败：${text}`)
  note(`冒烟通过：${text}`)
}

// ── 打包 ──────────────────────────────────────────────────────

async function packageRelease(found, stage) {
  say('打包')
  await mkdir(RELEASE, { recursive: true })
  const base = `chanxiu-desktop-${VERSION}-${PLATFORM_TAG}-${ARCH_TAG}`

  if (PLATFORM === 'darwin') {
    const appDir = join(stage, '禅修.app')
    await cp(found.root, appDir, { recursive: true })
    const out = join(RELEASE, `${base}.zip`)
    await rm(out, { force: true })
    run('zip', ['-r', '-q', '-X', out, '禅修.app'], { cwd: stage })
    // macOS zip 不为非 ASCII 名置 UTF-8 标志位（否则 Windows/严格读取方乱码）
    try {
      run(process.execPath, [join(ROOT, 'scripts', 'zip-utf8-flag.mjs'), out])
    } catch { note('UTF-8 标志位补写失败（不影响 macOS 使用）') }
    return out
  }

  if (PLATFORM === 'win32') {
    const out = join(RELEASE, `${base}.zip`)
    await rm(out, { force: true })
    // Windows 上没有 zip 命令时用 Node 手写 zip 不可行——此处给出明确提示
    if (!hasCommand('zip')) {
      die('打包 Windows 需要 zip 命令（本机没有）。\n  可改用 7z：7z a -tzip <输出> <目录>')
    }
    run('zip', ['-r', '-q', '-X', out, '.'], { cwd: found.root })
    return out
  }

  // Linux：tar.gz
  const out = join(RELEASE, `${base}.tar.gz`)
  await rm(out, { force: true })
  run('tar', ['-czf', out, '-C', found.root, '.'], { stdio: 'inherit' })
  return out
}

function hasCommand(cmd) {
  try {
    execFileSync('command', ['-v', cmd], { stdio: 'ignore', shell: true })
    return true
  } catch {
    try {
      execFileSync('which', [cmd], { stdio: 'ignore' })
      return true
    } catch {
      return false
    }
  }
}

async function sha256File(path) {
  // 用 Node 内置 crypto，避免依赖 shasum/sha256sum 的平台差异
  const { createHash } = await import('node:crypto')
  const buf = await readFile(path)
  const h = createHash('sha256').update(buf).digest('hex')
  const sumPath = `${path}.sha256`
  await writeFile(sumPath, `${h}  ${path.split('/').pop()}\n`, 'utf8')
  return h
}

// ── 主流程 ────────────────────────────────────────────────────

async function main() {
  say(`桌面端发行 ${VERSION} · ${PLATFORM_TAG}-${ARCH_TAG}`)
  note(`产物名：${RUNTIME_NAME}`)

  const runtime = runtimePath()
  if (!runtime) downloadRuntime()

  say('刷新 web 构建产物')
  run(process.execPath, [join(ROOT, 'scripts', 'build.mjs')])

  const stage = await mkdtemp(join(TOOLS, 'desktop-stage-'))
  try {
    extractRuntime(runtime, stage)
    const found = await assemble(stage)

    say('品牌化')
    if (PLATFORM === 'darwin') await brandMac(found)
    else if (PLATFORM === 'win32') await brandWindows(found)
    else await brandLinux(found)

    await smoke(found)
    if (SMOKE_ONLY) {
      note('--smoke-only：只冒烟，不打包')
      return
    }

    const out = await packageRelease(found, stage)
    const h = await sha256File(out)
    const size = (await stat(out)).size
    say('完成')
    note(`${out.replace(ROOT + '/', '')}  ${(size / 1024 / 1024).toFixed(1)}M`)
    note(`sha256 ${h.slice(0, 16)}…`)
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

main().catch((err) => {
  console.error('\x1b[31m发行失败：', err.message, '\x1b[0m')
  process.exit(1)
})
