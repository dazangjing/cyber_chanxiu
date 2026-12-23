import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  assess, observe, computeGrade, computeMetrics, summaryOf,
  DIMENSION_KEYS, DIMENSION_SOURCES,
} from '../src/assessment.ts'
import {
  schedule, standardDay, localMidnight,
} from '../src/scheduler.ts'
import { TEMPLE_DEFAULT } from '../src/profiles/temple-default.ts'
import {
  createSession, tick, interrupt, emptyStats,
} from '../src/session.ts'
import type { Session, SessionPlan } from '../src/types.ts'

const EPOCH = localMidnight(new Date(2026, 0, 5))

/** 造一份含警策、下位的日程 */
function planWithWarnings(): SessionPlan {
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
            { unitId: 'BRD.JING_CE' },
            { unitId: 'BRD.JING_CE_FOLLOW' },
            { unitId: 'RSE.RELEASE_LEGS' },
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

function planClean(): SessionPlan {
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

/** 走完全程，返回已结束的会话 */
function runToEnd(plan: SessionPlan): Session {
  const last = plan.events[plan.events.length - 1]
  let s = createSession(plan, plan.events[0].start)
  s = tick(plan, s, last.end + 1000)
  return s
}

describe('评估 · 维度定义', () => {
  test('六个维度齐备', () => {
    assert.equal(DIMENSION_KEYS.length, 6)
  })

  test('每个维度都有经典出处', () => {
    for (const k of DIMENSION_KEYS) {
      const src = DIMENSION_SOURCES[k]
      assert.ok(src && src.length > 10, `${k} 缺出处`)
    }
  })

  test('出处引用了止观类典籍', () => {
    const all = Object.values(DIMENSION_SOURCES).join('')
    assert.ok(all.includes('止观'))
  })
})

describe('评估 · 可观测量提取', () => {
  test('统计警策与下位次数', () => {
    const p = planWithWarnings()
    const s = runToEnd(p)
    const o = observe(p, s)
    assert.ok(o.warnings >= 1, '应统计到警策')
    assert.ok(o.demotions >= 1, '应统计到下位')
  })

  test('统计完成与略过', () => {
    const p = planClean()
    const s = runToEnd(p)
    const o = observe(p, s)
    assert.equal(o.planned, p.events.length)
    assert.equal(o.done, p.events.length)
    assert.equal(o.skipped, 0)
  })

  test('静坐与行香分钟分离', () => {
    const p = planClean()
    const s = runToEnd(p)
    const o = observe(p, s)
    assert.ok(o.sitMinutes > 0, '应有静坐时长')
    assert.ok(o.walkMinutes > 0, '应有行香时长')
  })
})

describe('评估 · 维度判定', () => {
  test('无警策无下位 -> 不落昏沉为安', () => {
    const p = planClean()
    const s = runToEnd(p)
    const a = assess(p, s)
    const d = a.dimensions.find((x) => x.key === '不落昏沉')!
    assert.equal(d.state, '安')
  })

  test('警策后仍不移位 -> 判为昏', () => {
    const p = planWithWarnings()
    const s = runToEnd(p)
    const a = assess(p, s)
    const d = a.dimensions.find((x) => x.key === '不落昏沉')!
    assert.equal(d.state, '昏')
  })

  test('坐中被打断 -> 不掉举降级', () => {
    const p = planClean()
    const zazen = p.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    let s = createSession(p, p.events[0].start)
    s = tick(p, s, zazen.start + 1000)
    s = interrupt(s, 'L2', '来电', zazen.start + 2000)
    s = tick(p, s, zazen.end + 1000)
    const a = assess(p, s)
    const d = a.dimensions.find((x) => x.key === '不掉举')!
    assert.notEqual(d.state, '安')
  })

  test('维度描述只陈述现象，不含评价词', () => {
    const p = planWithWarnings()
    const s = runToEnd(p)
    const a = assess(p, s)
    // 用成词形式匹配，避免误伤「偏差」这类中性术语
    const banned = [
      '很好', '很差', '太差', '不错', '进步', '退步',
      '优秀', '失败', '垃圾', '很棒', '难看', '糟糕',
    ]
    for (const d of a.dimensions) {
      for (const w of banned) {
        assert.ok(!d.detail.includes(w), `${d.key} 的描述含评价词「${w}」`)
      }
    }
  })

  test('每个维度都有事实性描述', () => {
    const p = planClean()
    const s = runToEnd(p)
    const a = assess(p, s)
    for (const d of a.dimensions) {
      assert.ok(d.detail.length > 0, `${d.key} 无描述`)
      assert.ok(d.source.length > 0, `${d.key} 无出处`)
    }
  })
})

describe('评估 · 等第', () => {
  test('干净的会话得「上」或「中」', () => {
    const p = planClean()
    const s = runToEnd(p)
    const a = assess(p, s)
    assert.ok(a.grade === '上' || a.grade === '中', `实际 ${a.grade}`)
  })

  test('完成度不足时得「未」', () => {
    const p = planClean()
    const s = createSession(p, p.events[0].start)   // 未进行
    const a = assess(p, s)
    assert.equal(a.grade, '未')
  })

  test('等第只用上中下未四档', () => {
    const p = planWithWarnings()
    const s = runToEnd(p)
    const a = assess(p, s)
    assert.ok(['上', '中', '下', '未'].includes(a.grade))
  })

  test('不给百分比分数', () => {
    const p = planClean()
    const s = runToEnd(p)
    const a = assess(p, s)
    // 评估对象里不应有 score 字段
    assert.equal((a as unknown as Record<string, unknown>).score, undefined)
    assert.equal((a as unknown as Record<string, unknown>).rating, undefined)
  })
})

describe('评估 · 指标', () => {
  test('指标包含趋势所需各项', () => {
    const p = planClean()
    const s = runToEnd(p)
    const m = assess(p, s).metrics
    assert.equal(typeof m.completion, 'number')
    assert.equal(typeof m.sitMinutes, 'number')
    assert.equal(typeof m.warnings, 'number')
    assert.equal(typeof m.interruptions, 'number')
    assert.equal(typeof m.punctuality, 'number')
    assert.equal(typeof m.index, 'number')
  })

  test('完成率为 0~1', () => {
    const p = planClean()
    const s = runToEnd(p)
    const m = computeMetrics(observe(p, s))
    assert.ok(m.completion >= 0 && m.completion <= 1)
  })

  test('指数在 0~100', () => {
    const p = planClean()
    const s = runToEnd(p)
    const m = computeMetrics(observe(p, s))
    assert.ok(m.index >= 0 && m.index <= 100)
  })

  test('干净会话的指数高于被打断的会话', () => {
    const p = planClean()
    const clean = computeMetrics(observe(p, runToEnd(p)))
    const zazen = p.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    let s = createSession(p, p.events[0].start)
    s = tick(p, s, zazen.start + 1000)
    s = interrupt(s, 'L2', '来电', zazen.start + 2000)
    s = tick(p, s, zazen.end + 1000)
    const broken = computeMetrics(observe(p, s))
    assert.ok(clean.index >= broken.index)
  })
})

describe('评估 · 摘要', () => {
  test('摘要含全部维度', () => {
    const p = planClean()
    const s = runToEnd(p)
    const text = summaryOf(assess(p, s))
    for (const k of DIMENSION_KEYS) {
      assert.ok(text.includes(k), `摘要缺 ${k}`)
    }
  })
})
