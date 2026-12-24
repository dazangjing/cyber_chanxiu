/**
 * 禅修 App · GitHub API 之 HTTP 层（零依赖，含 DNS 兜底）
 *
 * 供 `publish-release.mjs`（上传发行件）与 `release-meta.mjs`（生成发布元数据）
 * 共用 —— 二者皆须访问 GitHub，故其主机名解析之坑亦同。
 *
 * ⚠ **DNS 之坑（已踩，勿复）** —— `uploads.github.com` 在部分国内 DNS 下返
 * NXDOMAIN（`api.github.com` 偶尔亦然），故**所有**请求皆走 `https.request`
 * 并**自带 lookup 兜底**：系统解析失败即改用预置 IP（经 TLS 校验，故仍安全）。
 * 故此模块不依赖 hosts 之改动。
 *
 * ⚠ **Node 18+ 之 Happy Eyeballs**（autoSelectFamily）以
 * `lookup(host, { all: true }, cb)` 调用 —— 故回调**须返回地址数组**
 * （`[{ address, family }]`），返回单个字符串会报「Invalid IP address: undefined」
 * （此坑已踩，勿复）。
 */

import https from 'node:https'
import dns from 'node:dns'
import { createReadStream } from 'node:fs'
import { statSync } from 'node:fs'

/** uploads.github.com 与 api.github.com 之兜底 IP（系统 DNS 返 NXDOMAIN 时用之） */
export const FALLBACK_IPS = {
  'uploads.github.com': ['20.205.243.161', '172.182.252.130'],
  'api.github.com': ['140.82.116.5', '20.205.243.166'],
}

/**
 * 系统解析失败即改用兜底 IP（TLS 仍校验，故安全）
 */
export function fallbackLookup(hostname, options, callback) {
  const cb = typeof options === 'function' ? options : callback
  const opts = typeof options === 'function' ? {} : options
  const all = !!opts.all
  const family = opts.family ?? 4
  const ips = FALLBACK_IPS[hostname] ?? FALLBACK_IPS['uploads.github.com']
  const attempt = (list, i) => {
    if (i >= list.length) {
      cb(new Error(`无可用 IP 之 ${hostname}`))
      return
    }
    dns.lookup(list[i], family, (err, addr) => {
      if (err) return attempt(list, i + 1)
      if (all) cb(null, [{ address: addr, family }])
      else cb(null, addr, family)
    })
  }
  attempt(ips, 0)
}

/** 解析域名：系统优先，失败则兜底 IP */
export function resolvingLookup(hostname, opts, cb) {
  dns.lookup(hostname, opts, (err, addr, fam) => {
    if (!err) return cb(null, addr, fam)
    fallbackLookup(hostname, opts, cb)
  })
}

/**
 * 走 https.request 之 JSON 请求（api.github.com —— DNS 兜底）
 *
 * @param {string} token GitHub 令牌（**可空** —— 公开仓库之读取无需之）
 * @param {string} method
 * @param {string} path  以 / 开头之路径
 * @param {object} body  JSON 负载（无则不传）
 * @returns {Promise<{status: number, body: object|null, text: string}>}
 */
export function apiRequest(token, method, path, body) {
  return new Promise((resolvePromise, reject) => {
    const payload = body == null ? null : Buffer.from(JSON.stringify(body), 'utf8')
    const req = https.request(
      {
        hostname: 'api.github.com',
        path,
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'chanxiu-github-api',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
        },
        lookup: resolvingLookup,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json = null
          try {
            json = text ? JSON.parse(text) : null
          } catch {
            /* 非 JSON 之错误体 */
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolvePromise({ status: res.statusCode, body: json, text })
          } else {
            const err = new Error(
              `${method} ${path} 失败（HTTP ${res.statusCode}）：${text.slice(0, 300)}`,
            )
            err.status = res.statusCode
            err.body = json
            reject(err)
          }
        })
      },
    )
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

/** 上传一资产至 uploads.github.com */
export function uploadAsset(token, repo, releaseId, name, filePath) {
  return new Promise((resolvePromise, reject) => {
    const req = https.request(
      {
        hostname: 'uploads.github.com',
        path: `/repos/${repo}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream',
          'Content-Length': statSync(filePath).size,
          'User-Agent': 'chanxiu-github-api',
        },
        lookup: resolvingLookup,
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

/** 删除一资产 */
export async function deleteAsset(token, repo, assetId) {
  await apiRequest(token, 'DELETE', `/repos/${repo}/releases/assets/${assetId}`)
}
