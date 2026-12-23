import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  createHistoryStore, entryFrom, buildTrend, hasTrend, summarizeTrend,
  assessmentOf, metricSeries, HISTORY_KEY, HISTORY_LIMIT, TREND_MIN,
} from '../src/history.ts'
import { assess } from '../src/assessment.ts'
import { schedule, standardDay, localMidnight } from '../src/scheduler.ts'
import { TEMPLE_DEFAULT } from '../src/profiles/temple-default.ts'
import { createSession, tick } from '../src/session.ts'
import type { Session, SessionPlan, StorageAdapter, HistoryEntry } from '../src/types.ts'

const EPOCH = localMidnight(new Date(2026, 0, 5))

/** 内存存储适配器 */
function memStorage(): StorageAdapter & { dump: Map<string, unknown> } {
  const d = new Map<string, unknown>()
  return {
    dump: d,
    async get<T>(k: string) { return (d.get(k) as T) ?? null },
    async set<T>(k: string, v: T) { d.set(k, v) },
    async remove(k: string) { d.delete(k) },
    async keys() { return [...d.keys()] },
  }
}

function plan(): SessionPlan {
  return schedule({
    days: 1,
    dayPlans: [
      standardDay(1, [
        {
          name: '早课香',
          start: 5 * 3600,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'RSE.STOP_SILENCE' },
          ],
        },
      ]),
    ],
    profile: TEMPLE_DEFAULT,
    compression: 0,
    mergePolicy: 'none',
    epoch: EPOCH,
  })
}

function finishedSession(p: SessionPlan, dayOffset = 0): Session {
  const last = p.events[p.events.length - 1]
  let s = createSession(p, p.events[0].start + dayOffset * 86400000)
  s = tick(p, s, last.end + 1000 + dayOffset * 86400000)
  return s
}

describe('历史 · 条目生成', () => {
  test('条目含时长、支香数与评估', () => {
    const p = plan()
    const s = finishedSession(p)
    const e = entryFrom(p, s)
    assert.ok(e.id)
    assert.ok(e.minutes >= 0)
    assert.ok(e.scents >= 1)
    assert.ok(e.assessment)
    assert.equal(e.assessment.grade, '上')
  })

  test('可传入已有评估', () => {
    const p = plan()
    const s = finishedSession(p)
    const a = assess(p, s, 12345)
    const e = entryFrom(p, s, a)
    assert.equal(e.assessment.at, 12345)
  })
})

describe('历史 · 存取', () => {
  test('追加后可读出', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    await store.append(entryFrom(p, finishedSession(p)))
    const list = await store.list()
    assert.equal(list.length, 1)
  })

  test('按时间倒序（最近在前）', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    await store.append(entryFrom(p, finishedSession(p, 0)))
    await store.append(entryFrom(p, finishedSession(p, 1)))
    const list = await store.list()
    assert.ok(list[0].startedAt >= list[1].startedAt)
  })

  test('同 id 覆盖而非追加两条', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    const s = finishedSession(p)
    await store.append(entryFrom(p, s))
    await store.append(entryFrom(p, s))
    const list = await store.list()
    assert.equal(list.length, 1)
  })

  test('清空后为空', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    await store.append(entryFrom(p, finishedSession(p)))
    await store.clear()
    assert.equal((await store.list()).length, 0)
  })

  test('超过上限时丢弃最旧的', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      const s = finishedSession(p, i)
      await store.append({ ...entryFrom(p, s), id: `s${i}` })
    }
    const list = await store.list()
    assert.equal(list.length, HISTORY_LIMIT)
    // 最旧的应被丢弃
    assert.ok(!list.some((e) => e.id === 's0'))
    assert.ok(list.some((e) => e.id === `s${HISTORY_LIMIT + 4}`))
  })

  test('损坏的数据被忽略', async () => {
    const storage = memStorage()
    await storage.set(HISTORY_KEY, [null, { foo: 1 }, { id: 'x' }])
    const store = createHistoryStore(storage)
    const list = await store.list()
    assert.equal(list.length, 0)
  })
})

describe('历史 · 趋势', () => {
  test('少于 3 条不构成趋势', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    await store.append(entryFrom(p, finishedSession(p, 0)))
    await store.append(entryFrom(p, finishedSession(p, 1)))
    const points = buildTrend(await store.list())
    assert.equal(points.length, 2)
    assert.equal(hasTrend(points), false)
  })

  test('3 条以上构成趋势', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    for (let i = 0; i < 3; i++) {
      await store.append(entryFrom(p, finishedSession(p, i)))
    }
    const points = buildTrend(await store.list())
    assert.equal(points.length, 3)
    assert.equal(hasTrend(points), true)
    assert.equal(TREND_MIN, 3)
  })

  test('趋势按时间正序', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    for (let i = 0; i < 4; i++) {
      await store.append(entryFrom(p, finishedSession(p, i)))
    }
    const points = buildTrend(await store.list())
    for (let i = 1; i < points.length; i++) {
      assert.ok(points[i].index === i)
    }
    // buildTrend 输入是倒序列表，输出应为正序
    const dates = points.map((p) => p.date)
    assert.deepEqual([...dates].sort(), dates)
  })

  test('趋势点含全部绘制所需字段', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    await store.append(entryFrom(p, finishedSession(p, 0)))
    const [point] = buildTrend(await store.list())
    assert.ok(point.date)
    assert.ok(point.time)
    assert.equal(typeof point.index_, 'number')
    assert.equal(typeof point.completion, 'number')
    assert.equal(typeof point.sitMinutes, 'number')
    assert.ok(point.grade)
  })

  test('趋势摘要是统计，不含评价', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    for (let i = 0; i < 4; i++) {
      await store.append(entryFrom(p, finishedSession(p, i)))
    }
    const sum = summarizeTrend(buildTrend(await store.list()))
    assert.equal(sum.count, 4)
    assert.ok(sum.indexMax >= sum.indexMin)
    assert.ok(sum.sitTotal > 0)
  })

  test('空趋势的摘要为零值', () => {
    const sum = summarizeTrend([])
    assert.equal(sum.count, 0)
    assert.equal(sum.indexAvg, 0)
  })

  test('可取出单次评估明细', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    const e = entryFrom(p, finishedSession(p))
    await store.append(e)
    const a = assessmentOf(await store.list(), e.id)
    assert.ok(a)
    assert.equal(a!.dimensions.length, 6)
  })

  test('可提取单一指标序列', async () => {
    const store = createHistoryStore(memStorage())
    const p = plan()
    for (let i = 0; i < 3; i++) {
      await store.append(entryFrom(p, finishedSession(p, i)))
    }
    const points = buildTrend(await store.list())
    const series = metricSeries(points, 'sitMinutes')
    assert.equal(series.length, 3)
    assert.ok(series.every((v) => typeof v === 'number'))
  })
})

describe('历史 · 静默保证', () => {
  test('历史存储不产生任何通知通道', async () => {
    const storage = memStorage()
    const store = createHistoryStore(storage)
    const p = plan()
    await store.append(entryFrom(p, finishedSession(p)))
    // 只写了一个 key，且不含任何推送/通道字段
    const keys = await storage.keys()
    assert.deepEqual(keys, [HISTORY_KEY])
    const raw = storage.dump.get(HISTORY_KEY) as HistoryEntry[]
    for (const e of raw) {
      assert.ok(!('push' in e))
      assert.ok(!('notify' in e))
      assert.ok(!('toast' in e))
    }
  })

  test('评估对象不含推送字段', () => {
    const p = plan()
    const a = assess(p, finishedSession(p))
    assert.ok(!('notify' in a))
    assert.ok(!('push' in a))
  })
})
