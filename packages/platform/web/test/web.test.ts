import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  requestWakeLock, releaseWakeLock, supportsWakeLock,
} from '../index.ts'

/**
 * 临时替换 globalThis.navigator。
 *
 * Node 的 navigator 是只读 getter，必须用 defineProperty 覆盖；
 * 每次都要还原，否则会污染其它测试。
 */
async function withNavigator(value: unknown, fn: () => void | Promise<void>): Promise<void> {
  const g = globalThis as any
  const had = Object.getOwnPropertyDescriptor(g, 'navigator')
  Object.defineProperty(g, 'navigator', { value, configurable: true, writable: true })
  try {
    await fn()
  } finally {
    if (had) Object.defineProperty(g, 'navigator', had)
    else delete (g as any).navigator
  }
}

describe('平台能力 · 屏幕保活', () => {
  test('不支持时静默返回 null', async () => {
    await withNavigator({}, async () => {
      assert.equal(await requestWakeLock(), null)
      assert.equal(supportsWakeLock(), false)
    })
  })

  test('申请失败（被拒）不抛错', async () => {
    await withNavigator({
      wakeLock: { request: async () => { throw new Error('denied') } },
    }, async () => {
      assert.equal(await requestWakeLock(), null)
    })
  })

  test('申请成功返回哨兵', async () => {
    const sentinel = { released: false, release: async () => { sentinel.released = true } }
    await withNavigator({ wakeLock: { request: async () => sentinel } }, async () => {
      const got = await requestWakeLock()
      assert.equal(got, sentinel)
      assert.equal(supportsWakeLock(), true)
    })
  })

  test('释放只调一次，已释放的不再调', async () => {
    let n = 0
    const sentinel = { released: false, release: async () => { n++; sentinel.released = true } }
    await withNavigator({}, async () => {
      await releaseWakeLock(sentinel)
      assert.equal(n, 1)
      await releaseWakeLock(sentinel)
      assert.equal(n, 1, '已释放的哨兵不应重复释放')
    })
  })

  test('释放 null 不报错', async () => {
    await releaseWakeLock(null)
    await releaseWakeLock(undefined)
  })
})
