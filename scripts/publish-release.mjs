#!/usr/bin/env node
/**
 * 禅修 App · 发布至 GitHub Releases
 *
 * 将 `release/` 下之发行件（zip／apk 及其 .sha256 校验档）
 * 上传为 GitHub Release（tag 依 `version` 文件推导，`v<版本>`）。
 * 发布站 `dazangjing/yuezang-site` 之禅修页即自此 Release 取清单
 * （`sync-release.mjs` → `chanxiu-release.json`），故二者须同源。
 *
 * 用法：
 *   node scripts/publish-release.mjs [--tag v0.1.1] [--dry-run] [--note <档>]
 *
 * 令牌（**两者皆无则失败**）：
 *   环境变量 `GITHUB_TOKEN` 或 `GH_TOKEN`；缺则退而取 `gh auth token`
 *   （须已 `gh auth login`）。
 *   ⚠ **须具仓库 `dazangjing/cyber_chanxiu` 之 Contents: Read and write**
 *   （细粒度 PAT 须单独授权此仓库 —— 授权于 sutra-web 者不可用于此）。
 *
 * ⚠ **DNS 之坑（已踩，勿复）** —— `uploads.github.com` 在部分国内
 * DNS 下返 NXDOMAIN（`api.github.com` 却正常），故上传走
 * `https.request` 并**自带 lookup 兜底**：系统解析失败即改用预置 IP
 * （经 TLS 校验，故仍安全）。故此脚本不依赖 hosts 之改动。
 *
 * 零依赖：只用 Node 内置模块。
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import dns from 'node:dns'
import https from 'node:https'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RELEASE_DIR = join(ROOT, 'release')
const VERSION = readFileSync(join(ROOT, 'version'), 'utf8').trim()
if (!VERSION) throw new Error('version 文件是空的')

// ── 参数 ──────────────────────────────────────────────────────
const argv = process.argv.slice(2)
const dryRun = argv.includes('--dry-run')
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

// ── 令牌 ──────────────────────────────────────────────────────
function token() {
  const env = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  if (env) return env.trim()
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim()
  } catch {
    throw new Error(
      '未找到 GitHub 令牌 —— 请设环境变量 GITHUB_TOKEN（或 GH_TOKEN），\n' +
      '  或先 `gh auth login`。⚠ 令牌须具本仓库之 Contents: Read and write。',
    )
  }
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

console.log(`版本 v${VERSION}，tag ${tag}，${files.length} 件资产：`)
for (const f of files) {
  console.log(`  ${f}  ${(statSync(join(RELEASE_DIR, f)).size / 1048576).toFixed(1)} MB`)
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

⚠ 各资产附 \`*.sha256\` 校验档 —— 下载后请核验：

\`\`\`bash
shasum -a 256 -c chanxiu-web-${VERSION}.zip.sha256
\`\`\`

发布页：<https://www.yuezangjing.com/chanxiu.html>
`
}

// ── HTTP（api 走 fetch；上传走 https.request + DNS 兜底）──────
const API = 'https://api.github.com'
const H = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'chanxiu-publish',
  Authorization: `Bearer ${TOKEN}`,
}

/** uploads.github.com 之兜底 IP（系统 DNS 返 NXDOMAIN 时用之） */
const FALLBACK_IPS = ['20.205.243.161', '172.182.252.130']

/**
 * 系统解析失败即改用兜底 IP（TLS 仍校验，故安全）
 *
 * ⚠ **Node 18+ 之 Happy Eyeballs**（autoSelectFamily）以
 * `lookup(host, { all: true }, cb)` 调用 —— 故回调**须返回地址数组**
 * （`[{ address, family }]`），返回单个字符串会报
 * 「Invalid IP address: undefined」（此坑已踩，勿复）。
 */
function fallbackLookup(hostname, options, callback) {
  const cb = typeof options === 'function' ? options : callback
  const opts = typeof options === 'function' ? {} : options
  const all = !!opts.all
  const family = opts.family ?? 4
  const attempt = (ips, i) => {
    if (i >= ips.length) {
      cb(new Error(`无可用 IP 之 ${hostname}`))
      return
    }
    dns.lookup(ips[i], family, (err, addr) => {
      if (err) return attempt(ips, i + 1)
      if (all) cb(null, [{ address: addr, family }])
      else cb(null, addr, family)
    })
  }
  attempt(FALLBACK_IPS, 0)
}

/** 上传一资产至 uploads.github.com */
function uploadAsset(releaseId, name, filePath) {
  return new Promise((resolvePromise, reject) => {
    const req = https.request(
      {
        hostname: 'uploads.github.com',
        path: `/repos/${repo}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          'Content-Type': 'application/octet-stream',
          'Content-Length': statSync(filePath).size,
          'User-Agent': 'chanxiu-publish',
        },
        lookup: (hostname, opts, cb) => {
          // 先试系统解析，失败则用兜底 IP
          dns.lookup(hostname, opts, (err, addr, fam) => {
            if (!err) return cb(null, addr, fam)
            fallbackLookup(hostname, opts, cb)
          })
        },
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8')
          if (res.statusCode === 201 || res.statusCode === 200) {
            resolvePromise(JSON.parse(body))
          } else {
            reject(new Error(`上传 ${name} 失败（HTTP ${res.statusCode}）：${body.slice(0, 300)}`))
          }
        })
      },
    )
    req.on('error', reject)
    createReadStream(filePath).pipe(req)
  })
}

// ── 主流程 ────────────────────────────────────────────────────
const apiRes = await fetch(`${API}/repos/${repo}/releases/tags/${tag}`, { headers: H })
if (!apiRes.ok && apiRes.status !== 404) {
  throw new Error(`查询 Release 失败（HTTP ${apiRes.status}）`)
}
let release = apiRes.ok ? await apiRes.json() : null

if (dryRun) {
  console.log(`\n[dry-run] 将创建/更新 ${repo} 之 Release ${tag}`)
  console.log(`[dry-run] 标题：禅修 ${tag}`)
  process.exit(0)
}

if (!release) {
  console.log(`\n── 创建 Release ${tag} ──`)
  const created = await fetch(`${API}/repos/${repo}/releases`, {
    method: 'POST',
    headers: { ...H, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag_name: tag,
      name: `禅修 ${tag}`,
      body: notes,
      draft: false,
      prerelease: false,
    }),
  })
  if (!created.ok) {
    throw new Error(`创建 Release 失败（HTTP ${created.status}）：${(await created.text()).slice(0, 300)}`)
  }
  release = await created.json()
  console.log(`✓ 已创建：${release.html_url}`)
} else {
  console.log(`\n── Release ${tag} 已存在（id ${release.id}）──`)
}

// 已有资产之同名者跳过（重复上传会 422）
const existing = new Map((release.assets || []).map((a) => [a.name, a]))

for (const name of files) {
  if (existing.has(name)) {
    console.log(`· 跳过（已存在）：${name}`)
    continue
  }
  process.stdout.write(`  ↑ 上传 ${name} …`)
  const asset = await uploadAsset(release.id, name, join(RELEASE_DIR, name))
  console.log(` 完成（${(asset.size / 1048576).toFixed(1)} MB，sha256:${(asset.digest || '').slice(7, 19)}…）`)
}

console.log(`\n✓ 发布完成：${release.html_url}`)
console.log('  发布站之禅修页须重新同步方见新版本：')
console.log('    cd ../yuezang-site && node sync-release.mjs')
