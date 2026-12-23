import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  historyRows, historyDetail, trendView, sparkline,
} from '../src/history.ts'
import {
  schedule, standardDay, localMidnight, assess, entryFrom,
  createSession, tick, TEMPLE_DEFAULT,
} from '../../../packages/core/src/index.ts'
import type { HistoryEntry, SessionPlan } from '../../../packages/core/src/types.ts'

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

describe('历史 · 列表', () => {
  test('每行含日期、时间、时长、等第', () => {
    const rows = historyRows([mkEntry(0)])
    assert.equal(rows.length, 1)
    assert.match(rows[0].date, /^\d{2}-\d{2}$/)
    assert.match(rows[0].time, /^\d{2}:\d{2}$/)
    assert.ok(rows[0].grade)
    assert.ok(rows[0].units.includes('/'))
  })

  test('行数与记录数一致', () => {
    const rows = historyRows([mkEntry(0), mkEntry(1), mkEntry(2)])
    assert.equal(rows.length, 3)
  })
})

describe('历史 · 详情', () => {
  test('详情含全部维度与出处', () => {
    const d = historyDetail(mkEntry(0))
    assert.ok(d)
    assert.equal(d!.dimensions.length, 6)
    for (const dim of d!.dimensions) {
      assert.ok(dim.label.length > 0)
      assert.ok(dim.state.length > 0)
      assert.ok(dim.detail.length > 0)
      assert.ok(dim.source.length > 0)
    }
  })

  test('详情含等第与传统说明', () => {
    const d = historyDetail(mkEntry(0))!
    assert.ok(d.grade)
    assert.ok(d.gradeNote.length > 0)
  })

  test('无记录时返回 null', () => {
    assert.equal(historyDetail(undefined), null)
  })

  test('详情措辞不含评价词', () => {
    const d = historyDetail(mkEntry(0))!
    const banned = ['很好', '很差', '进步', '退步', '优秀', '失败']
    const all = d.dimensions.map((x) => x.detail).join('') + d.gradeNote
    for (const w of banned) {
      assert.ok(!all.includes(w), `含评价词「${w}」`)
    }
  })
})

describe('趋势视图', () => {
  test('少于三条时不可用并给出提示', () => {
    const v = trendView([mkEntry(0), mkEntry(1)])
    assert.equal(v.available, false)
    assert.ok(v.hint.length > 0)
  })

  test('三条以上可用', () => {
    const v = trendView([mkEntry(0), mkEntry(1), mkEntry(2)])
    assert.equal(v.available, true)
    assert.equal(v.hint, '')
  })

  test('含各指标序列', () => {
    const v = trendView([mkEntry(0), mkEntry(1), mkEntry(2)])
    assert.ok(v.series.length >= 5)
    for (const s of v.series) {
      assert.equal(s.values.length, 3)
    }
  })

  test('完成率转成百分比', () => {
    const v = trendView([mkEntry(0), mkEntry(1), mkEntry(2)])
    const completion = v.series.find((s) => s.key === 'completion')!
    assert.ok(completion.values.every((x) => x >= 0 && x <= 100))
    assert.equal(completion.unit, '%')
  })

  test('摘要只给统计不给评价', () => {
    const v = trendView([mkEntry(0), mkEntry(1), mkEntry(2)])
    assert.ok(v.summary.length >= 4)
    for (const s of v.summary) {
      assert.ok(s.label.length > 0)
      assert.ok(s.value.length > 0)
    }
  })

  test('横轴标签为日期', () => {
    const v = trendView([mkEntry(0), mkEntry(1), mkEntry(2)])
    assert.equal(v.labels.length, 3)
    for (const l of v.labels) assert.match(l, /^\d{2}-\d{2}$/)
  })

  test('空记录时各序列为空', () => {
    const v = trendView([])
    assert.equal(v.available, false)
    assert.equal(v.series[0].values.length, 0)
  })
})

describe('迷你走势图', () => {
  test('生成 path 与坐标点', () => {
    const s = sparkline([1, 3, 2, 5])
    assert.ok(s.d.startsWith('M'))
    assert.ok(s.d.includes('L'))
    assert.equal(s.xs.length, 4)
    assert.equal(s.ys.length, 4)
  })

  test('单点也能生成', () => {
    const s = sparkline([7])
    assert.ok(s.d.startsWith('M'))
    assert.equal(s.xs.length, 1)
  })

  test('空序列返回空', () => {
    const s = sparkline([])
    assert.equal(s.d, '')
    assert.equal(s.xs.length, 0)
  })

  test('值越大点越靠上', () => {
    const s = sparkline([0, 10])
    assert.ok(s.ys[1] < s.ys[0], '大值应在上方')
  })

  test('坐标在画布内', () => {
    const s = sparkline([3, 1, 4, 1, 5, 9, 2, 6])
    for (const x of s.xs) assert.ok(x >= 0 && x <= s.width)
    for (const y of s.ys) assert.ok(y >= 0 && y <= s.height)
  })
})
