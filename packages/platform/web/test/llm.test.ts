import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { createLlmClient } from '../index.ts'

/** 收到的请求（供断言） */
interface Received {
  path: string
  auth: string | undefined
  body: {
    model?: string
    messages?: Array<{ role: string; content: string }>
    temperature?: number
    stream?: boolean
  }
}

let server: Server
let port = 0
const received: Received[] = []
/** 服务端这次该怎么答 */
let reply = '好'
/** 服务端这次该返回的状态码 */
let status = 200

before(async () => {
  server = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      let body: Received['body'] = {}
      try { body = JSON.parse(raw) } catch { /* 留空 */ }
      received.push({
        path: req.url ?? '',
        auth: req.headers.authorization,
        body,
      })
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        choices: [{ message: { content: reply } }],
      }))
    })
  })
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r) })
  const addr = server.address()
  port = typeof addr === 'object' && addr ? addr.port : 0
})

after(async () => {
  await new Promise<void>((r) => { server.close(() => r()) })
})

function client(over: Partial<{ baseUrl: string; apiKey: string; model: string }> = {}) {
  return createLlmClient({
    baseUrl: over.baseUrl ?? `http://127.0.0.1:${port}/v1`,
    apiKey: over.apiKey ?? 'test-key',
    model: over.model ?? 'demo-model',
    temperature: 0.7,
  })
}

describe('大模型客户端 · OpenAI 兼容', () => {
  test('发到 /chat/completions，带上模型与消息', async () => {
    received.length = 0
    reply = '收到'
    const c = client()
    const text = await c.chat([{ role: 'user', content: '问一句' }])
    assert.equal(text, '收到')
    const r = received[0]
    assert.equal(r.path, '/v1/chat/completions')
    assert.equal(r.body.model, 'demo-model')
    assert.equal(r.body.messages?.[0]?.content, '问一句')
    assert.equal(r.body.stream, false)
  })

  test('有密钥时带 Authorization 头', async () => {
    received.length = 0
    await client({ apiKey: 'sk-abc' }).chat([{ role: 'user', content: 'x' }])
    assert.equal(received[0].auth, 'Bearer sk-abc')
  })

  test('本地服务无密钥时不带 Authorization 头', async () => {
    received.length = 0
    await client({ apiKey: '' }).chat([{ role: 'user', content: 'x' }])
    assert.equal(received[0].auth, undefined)
  })

  test('地址末尾多余的斜杠会被去掉', async () => {
    received.length = 0
    await client({ baseUrl: `http://127.0.0.1:${port}/v1/` })
      .chat([{ role: 'user', content: 'x' }])
    assert.equal(received[0].path, '/v1/chat/completions')
  })

  test('服务报错时抛出，并带状态码', async () => {
    received.length = 0
    status = 500
    await assert.rejects(
      () => client().chat([{ role: 'user', content: 'x' }]),
      /500/,
    )
    status = 200
  })

  test('没填地址或模型时直接报错，不发请求', async () => {
    received.length = 0
    await assert.rejects(
      () => client({ baseUrl: '' }).chat([{ role: 'user', content: 'x' }]),
      /未配置服务地址/,
    )
    await assert.rejects(
      () => client({ model: '' }).chat([{ role: 'user', content: 'x' }]),
      /未配置模型名/,
    )
    assert.equal(received.length, 0)
  })
})
