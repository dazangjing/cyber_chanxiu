import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { analysisView } from '../src/analysis.ts'
import {
  schedule, standardDay, localMidnight, assess, entryFrom,
  createSession, tick, TEMPLE_DEFAULT, emptyNote,
} from '../../../packages/core/src/index.ts'
import type { HistoryEntry, SessionPlan, ZenNote } from '../../../packages/core/src/types.ts'

const EPOCH = localMidnight(new Date(2026, 0, 5))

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

function mkEntry(dayOffset: number): HistoryEntry {
  const p = plan()
  const last = p.events[p.events.length - 1]
  const base = p.events[0].start + dayOffset * 86400000
  let s = createSession(p, base)
  s = tick(p, s, last.end + 1000 + dayOffset * 86400000)
  return entryFrom(p, s, assess(p, s, base + 1000))
}

describe('分析视图', () => {
  test('少于三次：available 为假并给出门槛提示', () => {
    const v = analysisView([mkEntry(0)], {})
    assert.equal(v.available, false)
    assert.ok(v.hint.includes('三次'))
  })

  test('三次以上：总览含回次、累计、单次平均', () => {
    const v = analysisView([mkEntry(0), mkEntry(1), mkEntry(2)], {})
    assert.equal(v.available, true)
    const labels = v.overview.map((o) => o.label)
    assert.deepEqual(labels, ['回次', '累计', '单次平均', '平均完成率'])
    assert.equal(v.overview[0].value, '3 回')
  })

  test('累计与平均是事实运算', () => {
    const e = [mkEntry(0), mkEntry(1), mkEntry(2)]
    const total = e.reduce((s, x) => s + x.minutes, 0)
    const v = analysisView(e, {})
    assert.equal(v.overview[1].value, `${total} 分`)
    assert.equal(v.overview[2].value, `${Math.round(total / 3)} 分`)
  })

  test('等第按 上/中/下/未 聚合', () => {
    const v = analysisView([mkEntry(0), mkEntry(1)], {})
    assert.deepEqual(v.grades.map((g) => g.grade), ['上', '中', '下', '未'])
    const sum = v.grades.reduce((s, g) => s + g.count, 0)
    assert.equal(sum, 2)
  })

  test('自评只统计有内容的手记，空手记不计', () => {
    const notes: Record<string, ZenNote> = {
      a: { ...emptyNote('a', 1), selfRating: 3 },
      b: emptyNote('b', 2), // 空
      c: { ...emptyNote('c', 3), selfRating: 3 },
      d: { ...emptyNote('d', 4), selfRating: 5 },
    }
    const v = analysisView([mkEntry(0)], notes)
    assert.equal(v.notesCount, 3)
    const r3 = v.ratings.find((r) => r.rating === 3)!
    const r5 = v.ratings.find((r) => r.rating === 5)!
    assert.equal(r3.count, 2)
    assert.equal(r5.count, 1)
  })

  test('维度状态按维度聚合各状态计数', () => {
    const v = analysisView([mkEntry(0), mkEntry(1)], {})
    assert.ok(v.dimensions.length > 0)
    for (const d of v.dimensions) {
      const sum = Object.values(d.counts).reduce((s, c) => s + (c ?? 0), 0)
      assert.equal(sum, 2, `维度 ${d.label} 的状态计数总和应等于记录数`)
    }
  })

  test('空输入：全零不报错', () => {
    const v = analysisView([], {})
    assert.equal(v.overview[0].value, '0 回')
    assert.equal(v.dimensions.length, 0)
    assert.equal(v.notesCount, 0)
  })

  test('文案不含评价词', () => {
    const v = analysisView([mkEntry(0), mkEntry(1), mkEntry(2)], {})
    const text = JSON.stringify(v)
    for (const word of ['优秀', '良好', '差', '进步', '退步']) {
      assert.ok(!text.includes(word), `不应出现「${word}」`)
    }
  })
})
