#!/usr/bin/env node
/**
 * 本地静态服务器（零依赖）
 *
 * 用于预览 apps/web/dist。
 */
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { dirname, join, resolve, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'apps/web/dist')
const PORT = Number(process.env.PORT ?? 4173)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`)
    let path = decodeURIComponent(url.pathname)
    if (path === '/') path = '/index.html'

    // 防目录穿越
    const safe = normalize(path).replace(/^(\.\.[/\\])+/, '')
    let file = join(DIST, safe)
    if (!file.startsWith(DIST)) {
      res.writeHead(403).end('forbidden')
      return
    }

    try {
      const s = await stat(file)
      if (s.isDirectory()) file = join(file, 'index.html')
    } catch {
      file = join(DIST, 'index.html')   // SPA 回退
    }

    const body = await readFile(file)
    res.writeHead(200, {
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    })
    res.end(body)
  } catch (err) {
    res.writeHead(500).end(String(err))
  }
})

server.listen(PORT, () => {
  console.log(`禅修 · 预览  http://127.0.0.1:${PORT}`)
})
