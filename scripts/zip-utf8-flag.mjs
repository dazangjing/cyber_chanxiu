#!/usr/bin/env node
/**
 * zip 后处理：为所有条目设置 UTF-8 文件名标志（general purpose bit 11）。
 *
 * 背景：macOS 的 zip / ditto 把非 ASCII 文件名按原始 UTF-8 字节存储，
 * 但不置 UTF-8 标志位，严格读取方（Windows 资源管理器、Python zipfile 等）
 * 按 CP437 解码出现乱码。本脚本只修改本地文件头（offset+6）与
 * 中央目录（offset+8）的 2 字节 flags 字段，不触碰压缩数据。
 * 前提：条目名确为 UTF-8 编码（本工程 zip 皆如此；ASCII 名两可，置位无害）。
 *
 * 用法：node scripts/zip-utf8-flag.mjs <file.zip>
 */
import { readFileSync, writeFileSync } from 'node:fs'

const file = process.argv[2]
if (!file) {
  console.error('用法：node scripts/zip-utf8-flag.mjs <file.zip>')
  process.exit(1)
}
const buf = readFileSync(file)

let eocd = -1
for (let i = buf.length - 22; i >= 0; i--) {
  if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
}
if (eocd < 0) {
  console.error('未找到 EOCD，不是合法 zip')
  process.exit(1)
}
const count = buf.readUInt16LE(eocd + 10)
const cdOff = buf.readUInt32LE(eocd + 16)
let p = cdOff
let patched = 0
for (let i = 0; i < count; i++) {
  if (buf.readUInt32LE(p) !== 0x02014b50) {
    console.error(`中央目录第 ${i} 项签名错误`)
    process.exit(1)
  }
  const nlen = buf.readUInt16LE(p + 28)
  const elen = buf.readUInt16LE(p + 30)
  const clen = buf.readUInt16LE(p + 32)
  const lfoff = buf.readUInt32LE(p + 42)
  if (buf.readUInt32LE(lfoff) !== 0x04034b50) {
    console.error(`条目 ${i} 本地头签名错误`)
    process.exit(1)
  }
  buf.writeUInt16LE(buf.readUInt16LE(p + 8) | 0x0800, p + 8)
  buf.writeUInt16LE(buf.readUInt16LE(lfoff + 6) | 0x0800, lfoff + 6)
  patched++
  p += 46 + nlen + elen + clen
}
writeFileSync(file, buf)
console.log(`已置 UTF-8 标志：${patched} 条目（${file}）`)
