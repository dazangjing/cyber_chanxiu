#!/usr/bin/env node
/**
 * 禅修 App · 发布至 GitHub Releases
 *
 * 将 `release/` 下之发行件（zip／apk 及其 .sha256 校验档）
 * 与 `publish/` 下之上架素材（logo、截图、文案）上传为 GitHub Release
 * （tag 依 `version` 文件推导，`v<版本>`）。
 * 发布站 `dazangjing/yuezang-site` 之禅修页即自此 Release 取清单
 * （`sync-release.mjs` → `chanxiu-release.json`），故二者须同源。
 *
 * 用法：
 *   node scripts/publish-release.mjs [--tag v0.1.1] [--dry-run] [--note <档>]
 *                                    [--token-file <档>] [--force] [--no-materials]
 *
 * 令牌（**皆无则失败**，按下列之序取之）：
 *   1. 环境变量 `GITHUB_TOKEN` 或 `GH_TOKEN`
 *   2. `--token-file <档>`
 *   3. `gh auth token`（须已 `gh auth login`）
 *   4. git 凭据助手（`git credential fill` —— osxkeychain／gh auth git-credential）
 *   5. 本仓库 `keys/github-release-token.txt`
 *   6. `~/.github-token` 或 `~/github-token.txt`
 *   ⚠ **须具仓库 `dazangjing/cyber_chanxiu` 之 Contents: Read and write**
 *   （细粒度 PAT 须单独授权此仓库 —— 授权于 sutra-web 者不可用于此：
 *   实测其对本仓库之 PATCH 返回 403「Resource not accessible by personal
 *   access token」）。
 *
 * ⚠ **DNS 之坑（已踩，勿复）** —— `uploads.github.com` 在部分国内
 * DNS 下返 NXDOMAIN（`api.github.com` 偶尔亦然），故**所有**请求
 * （API 与上传）皆走 `https.request` 并**自带 lookup 兜底**：系统解析
 * 失败即改用预置 IP（经 TLS 校验，故仍安全）。故此脚本不依赖 hosts 之改动。
 *
 * 零依赖：只用 Node 内置模块。
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { readdir, copyFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RELEASE_DIR = join(ROOT, 'release')
const PUBLISH_DIR = join(ROOT, 'publish')
const VERSION = readFileSync(join(ROOT, 'version'), 'utf8').trim()
if (!VERSION) throw new Error('version 文件是空的')

// ── 参数 ──────────────────────────────────────────────────────
const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
const force = argv.includes('--force')
const withMaterials = !argv.includes('--no-materials')
function flagValue(name) {
  const i = argv.indexOf(name)
  if (i === -1) return undefined
  const v = argv[i + 1]
  if (!v || v.startsWith('--')) throw new Error(`${name} 须带值`)
  return v
}
const tag = flagValue('--tag') ?? `v${VERSION}`
const repo = flagValue('--repo') ?? 'dazangjing/cyber_chanxiu'
const noteFile = flagValue('--note')
const tokenFile = flagValue('--token-file')

// ── 令牌 ──────────────────────────────────────────────────────
function token() {
  const env = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  if (env) return env.trim()
  if (tokenFile) {
    if (!existsSync(tokenFile)) throw new Error(`令牌档不存在：${tokenFile}`)
    return readFileSync(tokenFile, 'utf8').trim()
  }
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim()
  } catch {
    /* gh 未装或未登录 —— 退到档位 */
  }
  // git 凭据助手（osxkeychain／gh auth git-credential）—— 常有可用之 OAuth 令牌
  try {
    const out = execFileSync('git', ['credential', 'fill'], {
      encoding: 'utf8',
      input: 'protocol=https\nhost=github.com\n\n',
    })
    const m = out.match(/^password=(.+)$/m)
    if (m) return m[1].trim()
  } catch {
    /* 无凭据助手 —— 退到档位 */
  }
  for (const p of [
    join(ROOT, 'keys/github-release-token.txt'),
    join(homedir(), '.github-token'),
    join(homedir(), 'github-token.txt'),
  ]) {
    if (existsSync(p)) {
      const t = readFileSync(p, 'utf8').trim()
      if (t) return t
    }
  }
  throw new Error(
    '未找到 GitHub 令牌 —— 请设环境变量 GITHUB_TOKEN（或 GH_TOKEN），\n' +
    '  或用 --token-file <档> 指定令牌档，或先 `gh auth login`。\n' +
    '  ⚠ 令牌须具本仓库之 Contents: Read and write。',
  )
}
const TOKEN = token()

// ── 产物 ──────────────────────────────────────────────────────
if (!existsSync(RELEASE_DIR)) throw new Error(`无产物目录：${RELEASE_DIR}`)
const ASSET_EXT = /\.(zip|apk|tar\.gz|sha256)$/
const files = (await readdir(RELEASE_DIR))
  .filter((f) => ASSET_EXT.test(f) && !f.endsWith('.tar.gz.sha256'))
  .filter((f) => statSync(join(RELEASE_DIR, f)).isFile())
  .sort()
if (!files.length) {
  throw new Error(
    `${RELEASE_DIR} 下无发行件 —— 请先构建：\n` +
    '  node scripts/release.mjs                 （Web 包）\n' +
    '  node scripts/desktop-release.mjs          （桌面包）\n' +
    '  bash scripts/build.sh                     （安卓／iOS）',
  )
}

// ── 上架素材（logo、截图、文案）──────────────────────────────
// 素材之真源在 `publish/`（入库），发布时**复制**入 `release/` 再上传，
// 故 `release/` 仍可整体重建，且 GitHub Release 之资产名与站内一致。
const MATERIALS = [
  // [publish 目录, 目标文件名]
  ['assets/icon-1024.png', `chanxiu-icon-1024.png`],
  ['assets/icon-512.png', `chanxiu-icon-512.png`],
  ['assets/icon-foreground-1024.png', `chanxiu-icon-foreground-1024.png`],
  ['assets/icon-background-1024.png', `chanxiu-icon-background-1024.png`],
  ['assets/screenshot-01-today.png', `chanxiu-screenshot-01-today.png`],
  ['assets/screenshot-02-session.png', `chanxiu-screenshot-02-session.png`],
  ['assets/screenshot-03-schedule.png', `chanxiu-screenshot-03-schedule.png`],
  ['assets/screenshot-04-plan.png', `chanxiu-screenshot-04-plan.png`],
  ['assets/screenshot-05-ritual.png', `chanxiu-screenshot-05-ritual.png`],
  ['assets/screenshot-06-history.png', `chanxiu-screenshot-06-history.png`],
  ['assets/screenshot-07-settings.png', `chanxiu-screenshot-07-settings.png`],
  ['android/listing.zh-CN.md', `chanxiu-listing-android.zh-CN.md`],
  ['android/listing.en.md', `chanxiu-listing-android.en.md`],
  ['android/UPLOAD.md', `chanxiu-upload-guide-android.md`],
  ['harmony/listing.zh-CN.md', `chanxiu-listing-harmony.zh-CN.md`],
  ['harmony/listing.en.md', `chanxiu-listing-harmony.en.md`],
  ['harmony/UPLOAD.md', `chanxiu-upload-guide-harmony.md`],
]

/** 把上架素材复制入 `release/`，并生成清单（含 SHA-256） */
async function stageMaterials() {
  if (!withMaterials) return []
  if (!existsSync(PUBLISH_DIR)) {
    console.warn('⚠ 无 publish/ 目录 —— 跳过上架素材（logo／截图／文案）')
    return []
  }
  const staged = []
  const list = []
  for (const [rel, name] of MATERIALS) {
    const src = join(PUBLISH_DIR, rel)
    if (!existsSync(src)) {
      console.warn(`⚠ 缺素材（跳过）：${rel}`)
      continue
    }
    const dst = join(RELEASE_DIR, name)
    await copyFile(src, dst)
    const body = readFileSync(dst)
    list.push({
      name,
      bytes: body.length,
      sha256: createHash('sha256').update(body).digest('hex'),
    })
    staged.push(name)
  }
  // 素材清单（自述其内容与校验值）
  const manifest = {
    _说明:
      '禅修之上架素材清单 —— logo（应用图标，含鸿蒙分层图标之前景／背景两层）' +
      '与应用截图（1080×1920），及 Android／鸿蒙之上架文案与上传指引。' +
      '真源见仓库 `publish/` 目录（生成方式：node scripts/publish-materials.mjs）。',
    version: VERSION,
    materials: list,
  }
  const manifestName = `chanxiu-store-materials-${VERSION}.json`
  await writeFileSafe(join(RELEASE_DIR, manifestName), JSON.stringify(manifest, null, 2) + '\n')
  staged.push(manifestName)
  return staged
}

async function writeFileSafe(file, body) {
  const { writeFile } = await import('node:fs/promises')
  await writeFile(file, body, 'utf8')
}

// ── 发行说明 ──────────────────────────────────────────────────
const notes = noteFile
  ? readFileSync(noteFile, 'utf8')
  : defaultNotes()

function defaultNotes() {
  return `## 禅修 App v${VERSION}

把《禅七仪规》拆成原子法仪单元，装配成可执行的作息闹钟，并让执行者始终有话可说。

| 平台 | 资产 |
| --- | --- |
| Web | \`chanxiu-web-${VERSION}.zip\`（PWA，纯静态站点；解压后以任意静态服务器托管即成） |
| 桌面 | \`chanxiu-desktop-${VERSION}-<平台>-<架构>.zip\` |
| Android | \`chanxiu-android-${VERSION}-debug.apk\`（**调试签名**，供侧载试用） |
| iOS | \`chanxiu-ios-${VERSION}-simulator.zip\`（**模拟器**包，未签名） |

⚠ 各安装包附 \`*.sha256\` 校验档 —— 下载后请核验：

\`\`\`bash
shasum -a 256 -c chanxiu-web-${VERSION}.zip.sha256
\`\`\`

### 上架素材（logo、应用截图、描述）

| 素材 | 文件 |
| --- | --- |
| 应用图标（1024×1024／512×512） | \`chanxiu-icon-1024.png\`、\`chanxiu-icon-512.png\` |
| 鸿蒙分层图标（前景／背景，各 1024×1024） | \`chanxiu-icon-foreground-1024.png\`、\`chanxiu-icon-background-1024.png\` |
| 应用截图（1080×1920 × 7） | \`chanxiu-screenshot-01-today.png\` … \`chanxiu-screenshot-07-settings.png\` |
| Android 上架文案（中／英） | \`chanxiu-listing-android.zh-CN.md\`、\`chanxiu-listing-android.en.md\` |
| 鸿蒙（AppGallery）上架文案（中／英） | \`chanxiu-listing-harmony.zh-CN.md\`、\`chanxiu-listing-harmony.en.md\` |
| 上传指引（Android／鸿蒙） | \`chanxiu-upload-guide-android.md\`、\`chanxiu-upload-guide-harmony.md\` |
| 素材清单（含各件 SHA-256） | \`chanxiu-store-materials-${VERSION}.json\` |

发布页：<https://www.yuezangjing.com/chanxiu.html>
`
}

// ── HTTP（走 https.request —— DNS 兜底）──────────────────────
// ⚠ 此层已抽为共用模块 `scripts/github-api.mjs`（发布元数据之生成器亦用之，
// 免 DNS 兜底之实现两处相左）—— 详见该档之注释。
const { apiRequest, uploadAsset, deleteAsset } = await import('./github-api.mjs')

/* ── 主流程 ──────────────────────────────────────────────────── */

// 先备素材（复制入 release/），再一并上传
const materialFiles = await stageMaterials()
const assets = [...files, ...materialFiles]

console.log(`版本 v${VERSION}，tag ${tag}，${assets.length} 件资产：`)
for (const f of assets) {
  console.log(`  ${f}  ${(statSync(join(RELEASE_DIR, f)).size / 1048576).toFixed(1)} MB`)
}

if (dryRun) {
  console.log(`\n[dry-run] 将创建/更新 ${repo} 之 Release ${tag}`)
  console.log(`[dry-run] 标题：禅修 ${tag}`)
  process.exit(0)
}

// 查既有 Release（无则创建）
let release = null
try {
  const found = await apiRequest(TOKEN, 'GET', `/repos/${repo}/releases/tags/${tag}`)
  release = found.body
} catch (err) {
  if (err.status !== 404) throw err
}

if (!release) {
  console.log(`\n── 创建 Release ${tag} ──`)
  const created = await apiRequest(TOKEN, 'POST', `/repos/${repo}/releases`, {
    tag_name: tag,
    name: `禅修 ${tag}`,
    body: notes,
    draft: false,
    prerelease: false,
  })
  release = created.body
  console.log(`✓ 已创建：${release.html_url}`)
} else {
  console.log(`\n── Release ${tag} 已存在（id ${release.id}）──`)
  // 发行说明随素材而变，故每次皆刷新之
  await apiRequest(TOKEN, 'PATCH', `/repos/${repo}/releases/${release.id}`, {
    name: `禅修 ${tag}`,
    body: notes,
  })
  console.log('✓ 发行说明已刷新')
}

// 已有资产之同名者：**内容有变才重传**（比对本地 sha256 与远端 digest）——
// 内容未变者跳过（重复上传会 422），故重跑此脚本不必重传数百 MB 之桌面包；
// 内容有变者先删后传（同名资产不可覆盖）。`--force` 则一律先删后传。
const existing = new Map((release.assets || []).map((a) => [a.name, a]))

/** 本地文件之 SHA-256（十六进制） */
function sha256Of(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

for (const name of assets) {
  const old = existing.get(name)
  if (old) {
    const local = sha256Of(join(RELEASE_DIR, name))
    const remote = String(old.digest || '').replace(/^sha256:/, '')
    if (!force && remote === local) {
      console.log(`· 跳过（内容未变）：${name}`)
      continue
    }
    console.log(`  × 删除旧资产（内容有变）：${name}`)
    await deleteAsset(TOKEN, repo, old.id)
  }
  process.stdout.write(`  ↑ 上传 ${name} …`)
  const asset = await uploadAsset(TOKEN, repo, release.id, name, join(RELEASE_DIR, name))
  console.log(` 完成（${(asset.size / 1048576).toFixed(1)} MB，sha256:${(asset.digest || '').slice(7, 19)}…）`)
}

console.log(`\n✓ 发布完成：${release.html_url}`)

// ── 交付发布站（生成发布元数据 → 收录 → 生成发行说明）─────────────
/**
 * 发布站（dazangjing/yuezang-site）与本工程之接口**唯 release json**
 * —— 故须生成 `chanxiu_v<版本>.json` 并交付之，站点据其生成发行说明。
 *
 * ⚠ **失败不阻断发布** —— release 已发布，站点可事后补跑。
 */
await deliverToSite()

/**
 * 生成发布元数据并交付发布站
 */
async function deliverToSite() {
  const metaOut = join(RELEASE_DIR, `chanxiu_v${VERSION}.json`)
  const siteDir = process.env.SUTRA_SITE_DIR || resolve(ROOT, '../yuezang-site')
  const syncScript = join(siteDir, 'sync-release.mjs')
  try {
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'release-meta.mjs'), '--version', VERSION, '--tag', tag, '--out', metaOut], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    })
    console.log(`  ✓ 发布元数据：${metaOut.replace(ROOT + '/', '')}`)
    if (!existsSync(syncScript)) {
      console.warn(`⚠ 找不到发布站同步脚本：${syncScript}\n` +
        '  发布站为独立仓库 dazangjing/yuezang-site —— 请检出为兄弟目录，\n' +
        '  或以环境变量 SUTRA_SITE_DIR 指向其检出位置。\n' +
        `  事后手动补跑：node <site>/sync-release.mjs --meta ${metaOut}`)
      return
    }
    execFileSync(process.execPath, [syncScript, '--meta', metaOut], {
      cwd: siteDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    })
    console.log('  ✓ 发布站已同步（发行说明已生成并推送）')
  } catch (err) {
    const out = `${err.stdout ?? ''}${err.stderr ?? ''}`.trim().split('\n').slice(0, 3).join('\n')
    console.warn(`⚠ 发布站交付失败（${String(err.message || err).split('\n')[0]}）—— 发布本身已成，未阻断。\n${out}\n` +
      `  事后手动补跑：node scripts/release-meta.mjs --version ${VERSION} --tag ${tag}\n` +
      `    node <site>/sync-release.mjs --meta ${metaOut}`)
  }
}
