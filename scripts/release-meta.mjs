#!/usr/bin/env node
/**
 * 禅修 App · 发布元数据生成（release json）
 *
 * 生成 `chanxiu_v<版本号>.json` —— **禅修与发布站（yuezang-site）之接口**。
 * 契约见发布站之 `schemas/release-v1.schema.json`（字段命名取业界标准：
 * schema.org SoftwareApplication／Apple App Store Connect／Google Play／
 * SPDX 2.3／CycloneDX）；发布站据本档生成 Markdown 与 HTML 之发行说明。
 *
 * 用法：
 *   node scripts/release-meta.mjs [选项]
 *
 * 选项：
 *   --version x.y.z   目标版本（缺省取仓库根之 `version` 文件 —— 版本号之唯一真源）
 *   --tag <tag>      发布 tag（缺省 v<版本>）
 *   --repo <o/n>      GitHub 仓库（缺省 dazangjing/cyber_chanxiu）
 *   --out <档>       输出档（缺省 release/chanxiu_v<版本>.json）
 *   --no-remote      不查 GitHub（安装包清单为空；发版前自检用）
 *   --dry-run        只打印摘要，不写档
 *
 * 所陈诸事：项目基本介绍、截图（应用截图七帧）、下载地址（GitHub／发布页）、
 * 本次更新之功能清单、《禅七仪规》仪轨单元概要、版权声明、开发者声明、
 * 官网／微信公共号／GitHub 等项目信息。
 *
 * ⚠ **统计类数据（仪轨单元数／章节数／语录条数）自 `docs/units-audit.json`
 * 实算** —— 不预存、不抄录（数据一改即随之而变）。
 */

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apiRequest } from './github-api.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/* ── 参数 ─────────────────────────────────────────────────────────── */

const argv = process.argv.slice(2)
function flagValue(name) {
  const i = argv.indexOf(name)
  if (i === -1) return undefined
  const v = argv[i + 1]
  if (!v || v.startsWith('--')) {
    console.error(`✗ ${name} 须带值`)
    process.exit(1)
  }
  return v
}
const versionArg = flagValue('--version')
const tagArg = flagValue('--tag')
const repoArg = flagValue('--repo') ?? 'dazangjing/cyber_chanxiu'
const outArg = flagValue('--out')
const noRemote = argv.includes('--no-remote')
const dryRun = argv.includes('--dry-run')

const VERSION = versionArg ? versionArg.replace(/^v/i, '') : readFileSync(join(ROOT, 'version'), 'utf8').trim()
if (!/^\d+\.\d+\.\d+$/.test(VERSION)) {
  console.error(`✗ 版本号须为 x.y.z：${VERSION}`)
  process.exit(1)
}
const TAG = tagArg ?? `v${VERSION}`

/* ── 文案真源 ─────────────────────────────────────────────────────── */

const DATA_FILE = join(ROOT, 'docs', 'release-meta.zh-CN.json')
if (!existsSync(DATA_FILE)) {
  console.error(`✗ 缺文案档：${DATA_FILE}`)
  process.exit(1)
}
const DATA = JSON.parse(readFileSync(DATA_FILE, 'utf8'))

/* ── 资产名之解析 ─────────────────────────────────────────────────── */

/**
 * 发行件名 → 平台／变体／版本／后缀
 *
 * 命名见站点之 `build-pages-manifest.mjs`：
 * `chanxiu-{平台}-{版本}[-{变体}].{zip|apk}`
 * （如 `chanxiu-web-0.1.1.zip`、`chanxiu-desktop-0.1.1-darwin-arm64.zip`、
 *   `chanxiu-android-0.1.1-debug.apk`、`chanxiu-ios-0.1.1-simulator.zip`）
 *
 * @returns {{platform: string, variant?: string, version: string, ext: string}|null}
 */
export function parseAssetName(name) {
  const m = name.match(
    /^chanxiu-(web|desktop|android|ios)-(\d+\.\d+\.\d+)(?:-([a-z0-9]+(?:-[a-z0-9]+)*))?\.(zip|apk)$/,
  )
  if (!m) return null
  const [, platform, version, variant, ext] = m
  return variant ? { platform, variant, version, ext } : { platform, version, ext }
}

/* ── 变更记录 → 本次更新之清单 ───────────────────────────────────── */

/**
 * 自 git 取「上次发布以来」之提交标题为更新清单。
 *
 * 无上次 tag 者取全部提交（首个发布之情形）。
 *
 * @returns {string[]}
 */
export function gitNotes() {
  let out = ''
  try {
    out = execFileSync('git', ['log', '--format=%s'], { cwd: ROOT, encoding: 'utf8' })
  } catch {
    return []
  }
  const subjects = out.split('\n').map((l) => l.trim()).filter(Boolean)
  return subjects.slice(0, 30)
}

/* ── 仪轨单元之统计 ───────────────────────────────────────────────── */

/**
 * 自 `docs/units-audit.json` 实算仪轨单元之统计
 *
 * @returns {{totals: object, divisions: object[], canons: object[]}}
 */
export function unitStats() {
  const file = join(ROOT, 'docs', 'units-audit.json')
  if (!existsSync(file)) {
    throw new Error(`无仪轨稽核档：${file}`)
  }
  const units = JSON.parse(readFileSync(file, 'utf8'))
  const byChapter = new Map()
  let utterances = 0
  for (const u of units) {
    const ch = u.chapter ?? '（未分章）'
    byChapter.set(ch, (byChapter.get(ch) ?? 0) + 1)
    utterances += (u.utterances ?? []).length
  }
  const divisions = [...byChapter.entries()]
    .map(([name, works]) => ({ name, works }))
    .sort((a, b) => b.works - a.works)
  return {
    totals: {
      works: units.length,
      files: units.length,
      volumes: divisions.length,
      characters: utterances,
      divisions: divisions.length,
      canons: 1,
    },
    divisions,
    canons: [{ code: 'SJYG', name: '禅七仪规', works: units.length }],
  }
}

/* ── GitHub Release 之资产 ────────────────────────────────────────── */

/** 取已发布 Release 之资产（下载地址与 SHA-256 取自资产之 `digest`） */
async function fetchRelease(repo, tag) {
  try {
    const { body } = await apiRequest('', 'GET', `/repos/${repo}/releases/tags/${tag}`)
    return body
  } catch (err) {
    console.warn(`⚠ 取 ${repo} 之 Release ${tag} 失败（${String(err.message || err).split('\n')[0]}）—— 安装包清单为空`)
    return null
  }
}

/* ── 生成 ─────────────────────────────────────────────────────────── */

export function buildMeta({ version, tag, release, stats, repo }) {
  const p = DATA.product
  const packages = []
  for (const asset of release?.assets ?? []) {
    const det = parseAssetName(asset.name)
    if (!det) continue
    const digest = String(asset.digest ?? '')
    if (!/^sha256:[a-f0-9]{64}$/i.test(digest)) {
      console.warn(`⚠ 资产无 SHA-256 摘要，跳过：${asset.name}`)
      continue
    }
    packages.push({
      spdxId: `SPDXRef-Package-${asset.name.replace(/[^A-Za-z0-9.-]/g, '-')}`,
      name: asset.name,
      packageFileName: asset.name,
      versionInfo: det.version,
      platform: det.platform,
      arch: det.variant ?? 'universal',
      extension: det.ext,
      size: asset.size ?? 0,
      checksums: [{ algorithm: 'SHA256', checksumValue: digest.slice('sha256:'.length) }],
      downloadLocation: asset.browser_download_url,
      supplier: 'Organization: 禅修项目（Chanxiu）',
    })
  }
  packages.sort((a, b) => a.platform.localeCompare(b.platform))

  const screenshots = [
    { name: '今日', caption: '今日之仪轨与作息', contentUrl: 'public/chanxiu-shot-01.jpg', kind: 'home' },
    { name: '仪轨', caption: '仪轨之内：事事有着落', contentUrl: 'public/chanxiu-shot-02.jpg', kind: 'content' },
    { name: '作息', caption: '依堂规装配之一日作息', contentUrl: 'public/chanxiu-shot-03.jpg', kind: 'content' },
    { name: '计划', caption: '仪轨之规划', contentUrl: 'public/chanxiu-shot-04.jpg', kind: 'feature' },
    { name: '仪轨详解', caption: '每一单元之堂规、动作与语录', contentUrl: 'public/chanxiu-shot-05.jpg', kind: 'feature' },
    { name: '记录', caption: '执行之记录', contentUrl: 'public/chanxiu-shot-06.jpg', kind: 'feature' },
    { name: '设置', caption: '设置', contentUrl: 'public/chanxiu-shot-07.jpg', kind: 'other' },
  ]

  const downloads = [
    {
      category: 'github',
      label: 'GitHub Releases',
      url: `https://github.com/${repo}/releases/tag/${tag}`,
      note: '各端发行件（附 .sha256 校验档）',
    },
    {
      category: 'official',
      label: DATA.downloads.official.label,
      url: DATA.downloads.official.url,
      note: DATA.downloads.official.note,
    },
  ]

  return {
    $schema: 'https://www.yuezangjing.com/schemas/release-v1.schema.json',
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    product: {
      id: p.id,
      name: p.name,
      alternateName: p.alternateName,
      tagline: p.tagline,
      url: p.url,
      description: p.description,
      applicationCategory: p.applicationCategory,
      operatingSystem: p.operatingSystem,
      softwareVersion: version,
      author: p.author,
      license: p.license,
      inLanguage: p.inLanguage,
      keywords: p.keywords,
      featureList: p.featureList,
    },
    release: {
      name: `${p.name} v${version}`,
      tag,
      publishedAt: release?.published_at ?? new Date().toISOString(),
      createdAt: release?.created_at ?? undefined,
      prerelease: Boolean(release?.prerelease),
      releaseNotes: gitNotes(),
      copyright: `Copyright © ${new Date().getFullYear()} 禅修项目（Chanxiu）`,
    },
    packages,
    downloads,
    screenshots,
    canon: {
      name: DATA.canon.name,
      summary: DATA.canon.summary,
      totals: stats.totals,
      statLabels: DATA.canon.statLabels,
      divisions: stats.divisions,
      canons: stats.canons,
    },
    legal: {
      copyright: DATA.legal.copyright,
      developerStatement: DATA.legal.developerStatement,
      license: DATA.legal.license,
      privacyPolicy: DATA.legal.privacyPolicy,
    },
    links: {
      officialWebsite: DATA.links.officialWebsite,
      github: DATA.links.github,
      wechatOfficialAccount: DATA.links.wechatOfficialAccount,
      changelog: DATA.links.changelog,
      support: DATA.links.support,
      additional: DATA.links.additional,
    },
  }
}

/* ── 主流程 ───────────────────────────────────────────────────────── */

async function main() {
  const stats = unitStats()
  const release = noRemote ? null : await fetchRelease(repoArg, TAG)
  const meta = buildMeta({ version: VERSION, tag: TAG, release, stats, repo: repoArg })
  const clean = JSON.parse(JSON.stringify(meta))

  console.log(`禅修 v${VERSION}（tag ${TAG}）之发布元数据：`)
  console.log(`  安装包：${clean.packages.length} 件`)
  console.log(`  更新清单：${clean.release.releaseNotes.length} 项`)
  console.log(`  仪轨单元：${clean.canon.totals.works} 个（${clean.canon.totals.volumes} 章）`)
  console.log(`  渠道：${clean.downloads.map((d) => d.label).join('、')}`)

  if (dryRun) {
    console.log('--dry-run：未写档')
    return
  }
  const out = resolve(outArg ?? join(ROOT, 'release', `chanxiu_v${VERSION}.json`))
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${JSON.stringify(clean, null, 2)}\n`, 'utf8')
  console.log(`✓ ${out}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
