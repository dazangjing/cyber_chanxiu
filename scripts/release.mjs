#!/usr/bin/env node
/**
 * 构建 release 发行包（零依赖）
 *
 * 流程：
 *   1. 全量检查（测试 + 构建 + 冒烟 + 契约）必须通过
 *   2. 以 apps/web/dist 为底稿，装配 release/chanxiu-web-<版本>/
 *      （附 RELEASE.md 与 SHA256SUMS.txt）
 *   3. 纯 Node 实现 zip（deflate，条目排序、固定时间戳，可复现）
 *   4. 读回 zip 逐条 inflate + CRC32 比对，并核对与底稿字节一致
 *   5. 产出 release/chanxiu-web-<版本>.zip 与 .zip.sha256，删除暂存目录
 *
 * 用法：node scripts/release.mjs
 */
import { execFileSync } from 'node:child_process'
import {
  cp, mkdir, readdir, readFile, rm, writeFile, stat,
} from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { deflateRawSync, inflateRawSync } from 'node:zlib'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'apps/web/dist')
const RELEASE_DIR = join(ROOT, 'release')

// 版本号唯一真源：根目录的 version 文件（不是 package.json）
const VERSION = (await readFile(join(ROOT, 'version'), 'utf8')).trim()
if (!VERSION) throw new Error('version 文件是空的')
const STAGE = join(RELEASE_DIR, `chanxiu-web-${VERSION}`)
const ZIP_PATH = join(RELEASE_DIR, `chanxiu-web-${VERSION}.zip`)
const SHAS_PATH = ZIP_PATH + '.sha256'
const DATE = new Date().toLocaleDateString('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

// ── 1. 全量检查 ───────────────────────────────────────────
console.log('── 全量检查 ──')
try {
  const out = execFileSync(process.execPath, ['scripts/check.mjs'], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  })
  process.stdout.write(out)
} catch (err) {
  process.stdout.write(err.stdout ?? '')
  process.stderr.write(err.stderr ?? '')
  process.exit(1)
}

// ── 2. 装配 ───────────────────────────────────────────────
await rm(STAGE, { recursive: true, force: true })
await mkdir(STAGE, { recursive: true })
for (const f of await readdir(DIST)) {
  await cp(join(DIST, f), join(STAGE, f), { recursive: true })
}

async function collectFiles(dir, base = '') {
  const out = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, e.name)
    if (e.isDirectory()) out.push(...(await collectFiles(full, join(base, e.name))))
    else out.push(join(base, e.name))
  }
  return out.sort()
}

const siteFiles = await collectFiles(STAGE)
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

const RELEASE = `# 禅修 App · Web 发行包 ${VERSION}

- 发布日期：${DATE}
- 来源：version 文件 ${VERSION}（构建前已通过全量检查：测试 / 构建 / 冒烟 / 契约）
- 形态：PWA（纯静态站点，零运行时依赖、零外部请求）

## 部署

任何静态服务器均可，目录即站点根（需含本文件同级下的 index.html）：

\`\`\`bash
# 方式一：Node
node -e "console.log('用 serve.mjs 或任意静态服务器指向本目录')"
# 方式二：Python
python3 -m http.server 8080
# 方式三：Nginx/Caddy 等任意反代到本目录
\`\`\`

> 必须走 http(s)，PWA 安装与服务工作者注册在 file:// 下不可用。

## 安装

- Chrome / Edge：地址栏右侧「安装」图标，或菜单 → 安装禅修
- iOS Safari：分享 → 添加到主屏幕
- Android Chrome：菜单 → 安装应用

## 校验

\`\`\`bash
# 解压后
sha256sum -c SHA256SUMS.txt
\`\`\`

zip 包整体校验见同目录 \`chanxiu-web-${VERSION}.zip.sha256\`：

\`\`\`bash
sha256sum -c chanxiu-web-${VERSION}.zip.sha256
\`\`\`

## 说明

- 全部数据存于设备本地（localStorage + IndexedDB），无账号、无云端。
- 应用本体不向任何外部服务发起请求；「语音转文字」使用浏览器
  设备端识别，部分浏览器需要联网、Firefox 不支持，此时录音照常保存。
- 许可证与版权：《禅七仪规》原文引用属可引用范围；虚云、一诚法语
  段落需取得授权或仅索引不全文。
`

const sums = []
for (const rel of siteFiles) {
  const buf = await readFile(join(STAGE, rel))
  sums.push(`${sha256(buf)}  ${rel}`)
}
sums.push(`${sha256(Buffer.from(RELEASE))}  RELEASE.md`)
await writeFile(join(STAGE, 'RELEASE.md'), RELEASE)
await writeFile(join(STAGE, 'SHA256SUMS.txt'), sums.join('\n') + '\n')

const allFiles = [...siteFiles, 'RELEASE.md', 'SHA256SUMS.txt']
const payload = new Map()
for (const rel of allFiles) payload.set(rel, await readFile(join(STAGE, rel)))

// ── 3. 纯 Node zip（deflate，可复现） ─────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const DOS_TIME = 0
const DOS_DATE = 0x0021 // 1980-01-01，固定以保可复现
const entries = []
let offset = 0
const chunks = []
const cdChunks = []
const nameOf = (rel) => `chanxiu-web-${VERSION}/${rel}`

for (const rel of allFiles) {
  const raw = payload.get(rel)
  const name = Buffer.from(nameOf(rel), 'utf8')
  const data = raw.length ? deflateRawSync(raw, { level: 9 }) : Buffer.alloc(0)
  const crc = crc32(raw)

  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)          // version needed
  local.writeUInt16LE(0, 6)           // flags
  local.writeUInt16LE(8, 8)           // method: deflate
  local.writeUInt16LE(DOS_TIME, 10)
  local.writeUInt16LE(DOS_DATE, 12)
  local.writeUInt32LE(crc, 14)
  local.writeUInt32LE(data.length, 18)
  local.writeUInt32LE(raw.length, 22)
  local.writeUInt16LE(name.length, 26)
  local.writeUInt16LE(0, 28)          // extra length
  chunks.push(local, name, data)

  const cd = Buffer.alloc(46)
  cd.writeUInt32LE(0x02014b50, 0)
  cd.writeUInt16LE(20, 4)             // version made by
  cd.writeUInt16LE(20, 6)             // version needed
  cd.writeUInt16LE(0, 8)
  cd.writeUInt16LE(8, 10)
  cd.writeUInt16LE(DOS_TIME, 12)
  cd.writeUInt16LE(DOS_DATE, 14)
  cd.writeUInt32LE(crc, 16)
  cd.writeUInt32LE(data.length, 20)
  cd.writeUInt32LE(raw.length, 24)
  cd.writeUInt16LE(name.length, 28)
  // extra/comment/disk/attrs 保持 0
  cd.writeUInt32LE(offset, 42)
  cdChunks.push(cd, name)

  entries.push({ name: nameOf(rel), raw, offset, csize: data.length, crc })
  offset += local.length + name.length + data.length
}

const cdBuf = Buffer.concat(cdChunks)
const eocd = Buffer.alloc(22)
eocd.writeUInt32LE(0x06054b50, 0)
eocd.writeUInt16LE(entries.length, 8)
eocd.writeUInt16LE(entries.length, 10)
eocd.writeUInt32LE(cdBuf.length, 12)
eocd.writeUInt32LE(offset, 16)
eocd.writeUInt16LE(0, 20)

const zip = Buffer.concat([...chunks, cdBuf, eocd])
await writeFile(ZIP_PATH, zip)

// ── 4. 读回校验：inflate + CRC + 与底稿字节一致 ───────────
function readZip(buf) {
  // 定位 EOCD
  let eocdOff = -1
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocdOff = i; break }
  }
  if (eocdOff < 0) throw new Error('找不到 EOCD')
  const count = buf.readUInt16LE(eocdOff + 10)
  const cdOff = buf.readUInt32LE(eocdOff + 16)
  const out = []
  let p = cdOff
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('中央目录签名错误')
    const method = buf.readUInt16LE(p + 10)
    const crc = buf.readUInt32LE(p + 16)
    const csize = buf.readUInt32LE(p + 20)
    const usize = buf.readUInt32LE(p + 24)
    const nlen = buf.readUInt16LE(p + 28)
    const elen = buf.readUInt16LE(p + 30)
    const clen = buf.readUInt16LE(p + 32)
    const lfoff = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nlen)
    p += 46 + nlen + elen + clen
    // 本地头
    if (buf.readUInt32LE(lfoff) !== 0x04034b50) throw new Error('本地头签名错误')
    const lnlen = buf.readUInt16LE(lfoff + 26)
    const lelen = buf.readUInt16LE(lfoff + 28)
    const dataStart = lfoff + 30 + lnlen + lelen
    const data = buf.subarray(dataStart, dataStart + csize)
    const raw = method === 8 ? inflateRawSync(data) : Buffer.from(data)
    if (raw.length !== usize) throw new Error(`${name}: 解压长度不符`)
    if (crc32(raw) !== crc) throw new Error(`${name}: CRC 不符`)
    out.push({ name, raw })
  }
  return out
}

const zipEntries = readZip(zip)
const prefix = `chanxiu-web-${VERSION}/`
const zipByName = new Map(zipEntries.map((e) => [e.name.slice(prefix.length), e.raw]))
if (zipByName.size !== allFiles.length) {
  throw new Error(`zip 条目数 ${zipByName.size} ≠ 期望 ${allFiles.length}`)
}
for (const rel of allFiles) {
  const z = zipByName.get(rel)
  if (!z) throw new Error(`zip 缺 ${rel}`)
  if (!z.equals(payload.get(rel))) throw new Error(`${rel}: zip 内容与底稿不一致`)
}
// zip 内 SHA256SUMS.txt 必须与 RELEASE.md 声明一致
const sumsText = zipByName.get('SHA256SUMS.txt').toString('utf8')
for (const line of sumsText.trim().split('\n')) {
  const [hash, file] = line.split(/\s+/)
  if (file === 'RELEASE.md') {
    if (sha256(zipByName.get('RELEASE.md')) !== hash) throw new Error('RELEASE.md 校验和不符')
  } else {
    if (sha256(zipByName.get(file)) !== hash) throw new Error(`${file} 校验和不符`)
  }
}
console.log(`zip 自检：${zipEntries.length} 条目，inflate + CRC + 校验和全部通过`)

// ── 5. 收尾 ───────────────────────────────────────────────
await writeFile(SHAS_PATH, `${sha256(zip)}  ${ZIP_PATH.split('/').pop()}\n`)
await rm(STAGE, { recursive: true, force: true })

console.log('')
console.log(`发行包：release/${ZIP_PATH.split('/').pop()}（${(zip.length / 1024).toFixed(1)} KB）`)
console.log(`校验和：release/${SHAS_PATH.split('/').pop()}`)
console.log(`内容  ：${allFiles.length} 个文件（${siteFiles.length} 站点 + RELEASE.md + SHA256SUMS.txt）`)
