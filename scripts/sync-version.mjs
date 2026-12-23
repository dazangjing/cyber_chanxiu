#!/usr/bin/env node
/**
 * 把根目录 version 文件的版本同步到 package.json。
 *
 * version 文件是唯一真源；package.json 的 version 字段是 npm 的元数据，
 * 两者必须一致——否则 npm 版本与发行版本对不上。
 *
 * 用法：
 *   node scripts/sync-version.mjs          # 同步（有变化则写回）
 *   node scripts/sync-version.mjs --check  # 只检查，不一致则退出码 1
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CHECK_ONLY = process.argv.includes('--check')

const version = readFileSync(join(ROOT, 'version'), 'utf8').trim()
if (!version) {
  console.error('version 文件是空的')
  process.exit(1)
}
if (!/^\d+\.\d+\.\d+([-+].+)?$/.test(version)) {
  console.error(`version 文件的格式不对：${version}（应形如 0.1.1）`)
  process.exit(1)
}

const pkgPath = join(ROOT, 'package.json')
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))

if (pkg.version === version) {
  console.log(`版本一致：${version}`)
  process.exit(0)
}

if (CHECK_ONLY) {
  console.error(`版本不一致：package.json 是 ${pkg.version}，version 文件是 ${version}`)
  process.exit(1)
}

pkg.version = version
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
console.log(`已同步：package.json → ${version}`)
