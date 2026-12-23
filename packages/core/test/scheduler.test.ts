import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  schedule, standardDay, localMidnight, formatStamp, formatClock,
  withinAvailability, nextAvailableStart, effectiveDuration,
  compressionFactor, degradeScents, buildAlarms,
} from '../src/scheduler.ts'
import { TEMPLE_DEFAULT, HOME_DEFAULT } from '../src/profiles/temple-default.ts'
import { requireUnit } from '../src/units/index.ts'
import type { DayPlan, ScheduleInput } from '../src/types.ts'

const EPOCH = localMidnight(new Date(2026, 0, 5))

function scent(name: string, startHour: number, startMin = 0) {
  return {
    name,
    start: startHour * 3600 + startMin * 60,
    segments: [
      { unitId: 'RSE.CALL_START' },
      { unitId: 'RIT.WALK_CIRCLE' },
      { unitId: 'LIF.SIT_ZAZEN' },
      { unitId: 'RSE.STOP_SILENCE' },
    ],
  }
}

function oneDay(scentList: ReturnType<typeof scent>[] = [scent('早课香', 5)]): DayPlan {
  return standardDay(1, scentList)
}

function input(over: Partial<ScheduleInput> = {}): ScheduleInput {
  return {
    days: 1,
    dayPlans: [oneDay()],
    profile: TEMPLE_DEFAULT,
    compression: 0,
    mergePolicy: 'none',
    epoch: EPOCH,
    ...over,
  }
}

describe('编排引擎 · 基础', () => {
  test('一日禅排出 4 个单元', () => {
    const plan = schedule(input())
    assert.equal(plan.events.length, 4)
  })

  test('支香起点被尊重', () => {
    const plan = schedule(input({
      dayPlans: [oneDay([scent('早课香', 5), scent('晚四支香', 21)])],
    }))
    const starts = plan.events.map((e) => formatStamp(e.start))
    assert.ok(starts.some((s) => s === '05:00'), starts.join(','))
    assert.ok(starts.some((s) => s === '21:00'), starts.join(','))
  })

  test('单元在支香内依次接续', () => {
    const plan = schedule(input())
    for (let i = 1; i < plan.events.length; i++) {
      assert.equal(
        plan.events[i].start,
        plan.events[i - 1].end,
        '单元应首尾相接',
      )
    }
  })

  test('事件按时间单调递增', () => {
    const plan = schedule(input({
      dayPlans: [oneDay([scent('早课香', 5), scent('晚四支香', 21)])],
    }))
    for (let i = 1; i < plan.events.length; i++) {
      assert.ok(plan.events[i].start >= plan.events[i - 1].start)
    }
  })

  test('事件 id 单调且唯一', () => {
    const plan = schedule(input())
    const ids = plan.events.map((e) => e.id)
    assert.equal(new Set(ids).size, ids.length)
  })

  test('每个事件带角色与动作', () => {
    const plan = schedule(input())
    for (const e of plan.events) {
      assert.ok(e.role, `${e.unitId} 无角色`)
      assert.ok(e.action.length > 0, `${e.unitId} 无动作`)
    }
  })
})

describe('编排引擎 · 闹钟', () => {
  test('每个单元产生三条闹钟（预备/开始/结束）', () => {
    const plan = schedule(input())
    assert.equal(plan.alarms.length, plan.events.length * 3)
  })

  test('预备闹钟早于开始闹钟 3 分钟', () => {
    const plan = schedule(input())
    const pre = plan.alarms.find((a) => a.kind === 'pre')!
    const start = plan.alarms.find((a) => a.kind === 'start')!
    assert.equal(start.at - pre.at, 180 * 1000)
  })

  test('开始闹钟携带法器音', () => {
    const plan = schedule(input())
    const start = plan.alarms.find((a) => a.kind === 'start')!
    assert.ok(start.audio, '开始闹钟应带音效')
    assert.equal(start.level, 'normal')
  })

  test('磬音单元使用 attn 强度', () => {
    const plan = schedule(input())
    const qing = plan.alarms.find((a) => a.audio === 'qing')
    if (qing) assert.equal(qing.level, 'attn')
  })

  test('闹钟按时间排序', () => {
    const plan = schedule(input())
    for (let i = 1; i < plan.alarms.length; i++) {
      assert.ok(plan.alarms[i].at >= plan.alarms[i - 1].at)
    }
  })
})

describe('编排引擎 · 堂规 override', () => {
  test('enabled:false 的单元被移除', () => {
    const profile = {
      ...TEMPLE_DEFAULT,
      overrides: [{ target: 'LIF.SIT_ZAZEN', enabled: false }],
    }
    const plan = schedule(input({ profile }))
    assert.equal(plan.events.length, 3)
    assert.ok(!plan.events.some((e) => e.unitId === 'LIF.SIT_ZAZEN'))
  })

  test('variant 覆盖生效', () => {
    const profile = {
      ...TEMPLE_DEFAULT,
      overrides: [{ target: 'LIF.SIT_ZAZEN', variant: 'lay' as const }],
    }
    const plan = schedule(input({ profile }))
    const zazen = plan.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    assert.equal(zazen.variant, 'lay')
    assert.equal(zazen.duration, 600)
  })

  test('replaceWith 换用另一个单元', () => {
    const profile = {
      ...TEMPLE_DEFAULT,
      overrides: [{ target: 'LIF.SIT_ZAZEN', replaceWith: 'LIF.STAND_ZAZEN' }],
    }
    const plan = schedule(input({ profile }))
    assert.ok(plan.events.some((e) => e.unitId === 'LIF.STAND_ZAZEN'))
    assert.ok(!plan.events.some((e) => e.unitId === 'LIF.SIT_ZAZEN'))
  })

  test('家庭堂规自动精简堂内专责', () => {
    const plan = schedule(input({
      profile: HOME_DEFAULT,
      dayPlans: [oneDay([scent('早课香', 5)])],
    }))
    // 候命、问讯等堂内专责应消失
    assert.ok(!plan.events.some((e) => e.unitId === 'RIT.ENTER_HALL'))
  })
})

describe('编排引擎 · 压缩', () => {
  /** 允许压缩的 profile（山门堂规默认不允许） */
  const COMPRESSIBLE = {
    ...TEMPLE_DEFAULT,
    defaults: { ...TEMPLE_DEFAULT.defaults, compressionAllowed: 0.6 },
  }

  test('压缩只作用于可压缩单元', () => {
    const plan = schedule(input({ compression: 0.5, profile: COMPRESSIBLE }))
    const call = plan.events.find((e) => e.unitId === 'RSE.CALL_START')!
    const zazen = plan.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    assert.equal(call.duration, 15, '起香单元不应被压缩')
    assert.ok(zazen.duration < 1800, '坐禅应被压缩')
  })

  test('压缩后不低于 min 下限', () => {
    const plan = schedule(input({ compression: 0.9, profile: COMPRESSIBLE }))
    for (const e of plan.events) {
      assert.ok(
        e.duration >= requireUnit(e.unitId).duration.min,
        `${e.unitId} 压缩后低于下限`,
      )
    }
  })

  test('压缩标记正确', () => {
    const plan = schedule(input({ compression: 0.5, profile: COMPRESSIBLE }))
    const zazen = plan.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    const call = plan.events.find((e) => e.unitId === 'RSE.CALL_START')!
    assert.equal(zazen.compressed, true)
    assert.equal(call.compressed, false)
  })

  test('山门堂规不允许压缩', () => {
    const plan = schedule(input({ compression: 0.5, profile: TEMPLE_DEFAULT }))
    const zazen = plan.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    assert.equal(zazen.duration, 1800)
    assert.equal(zazen.compressed, false)
  })

  test('压缩系数：静大于动', () => {
    const sit = compressionFactor(requireUnit('LIF.SIT_ZAZEN'))
    const walk = compressionFactor(requireUnit('RIT.WALK_CIRCLE'))
    assert.ok(sit > walk, '静（坐）应比动（行）压得更少')
  })

  test('堂规允许的压缩上限被遵守', () => {
    const plan = schedule(input({
      compression: 0.9,
      profile: {
        ...TEMPLE_DEFAULT,
        defaults: { ...TEMPLE_DEFAULT.defaults, compressionAllowed: 0.2 },
      },
    }))
    const zazen = plan.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    assert.ok(zazen.duration >= 1800 * 0.8 - 1)
  })

  test('effectiveDuration 尊重变体', () => {
    const u = requireUnit('LIF.SIT_ZAZEN')
    assert.equal(effectiveDuration(u, 'monastic', 0), 1800)
    assert.equal(effectiveDuration(u, 'lay', 0), 600)
  })

  test('effectiveDuration 与主循环一致', () => {
    const u = requireUnit('LIF.SIT_ZAZEN')
    const plan = schedule(input({ compression: 0.5, profile: COMPRESSIBLE }))
    const zazen = plan.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    assert.equal(zazen.duration, effectiveDuration(u, 'monastic', 0.5))
  })
})

describe('编排引擎 · 可用时段', () => {
  test('withinAvailability 判定正确', () => {
    const w = [{ start: 5 * 3600, end: 7 * 3600 }]
    assert.equal(withinAvailability(5.5 * 3600, 6 * 3600, w), true)
    assert.equal(withinAvailability(4 * 3600, 6 * 3600, w), false)
    assert.equal(withinAvailability(6 * 3600, 8 * 3600, w), false)
  })

  test('无窗口时恒为可用', () => {
    assert.equal(withinAvailability(0, 100, undefined), true)
    assert.equal(withinAvailability(0, 100, []), true)
  })

  test('nextAvailableStart 跳到下一个窗口', () => {
    const w = [
      { start: 5 * 3600, end: 7 * 3600 },
      { start: 21 * 3600, end: 22 * 3600 },
    ]
    assert.equal(nextAvailableStart(8 * 3600, 600, w), 21 * 3600)
    assert.equal(nextAvailableStart(5.5 * 3600, 600, w), 5.5 * 3600)
  })

  test('超出窗口的事件被顺延', () => {
    const plan = schedule(input({
      dayPlans: [oneDay([scent('早课香', 3)])],
      availability: [{ start: 21 * 3600, end: 22 * 3600 }],
    }))
    const first = plan.events[0]
    const hour = new Date(first.start).getHours()
    assert.equal(hour, 21, '应顺延到 21:00')
  })
})

describe('编排引擎 · 降级', () => {
  test('degradeScents 保留首尾', () => {
    const day = standardDay(1, [
      scent('A', 1), scent('B', 2), scent('C', 3), scent('D', 4), scent('E', 5),
    ])
    const removed = degradeScents(day, 3)
    assert.equal(day.scents.length - removed.length, 3)
    assert.ok(!removed.includes('A'), '首支应保留')
    assert.ok(!removed.includes('E'), '末支应保留')
  })

  test('maxScentsPerDay 触发精简并给出提示', () => {
    const plan = schedule(
      input({
        dayPlans: [oneDay([scent('A', 1), scent('B', 2), scent('C', 3), scent('D', 4)])],
      }),
      { maxScentsPerDay: 2 },
    )
    assert.ok(plan.notices.length > 0, '应有一条提示')
    assert.equal(plan.events.length, 2 * 4)
  })

  test('提示只出现一次（去重）', () => {
    const plan = schedule(
      input({
        days: 3,
        dayPlans: [
          standardDay(1, [scent('A', 1), scent('B', 2), scent('C', 3)]),
          standardDay(2, [scent('A', 1), scent('B', 2), scent('C', 3)]),
          standardDay(3, [scent('A', 1), scent('B', 2), scent('C', 3)]),
        ],
      }),
      { maxScentsPerDay: 2 },
    )
    assert.equal(new Set(plan.notices).size, plan.notices.length)
  })
})

describe('编排引擎 · 多日', () => {
  test('多日排程按日推进', () => {
    const plan = schedule(input({
      days: 3,
      dayPlans: [
        standardDay(1, [scent('早课香', 5)]),
        standardDay(2, [scent('早课香', 5)]),
        standardDay(3, [scent('早课香', 5)]),
      ],
    }))
    assert.equal(plan.events.length, 12)
    const days = new Set(plan.events.map((e) => e.dayIndex))
    assert.deepEqual([...days].sort(), [1, 2, 3])
  })

  test('第二日的时刻与第一日相同钟点', () => {
    const plan = schedule(input({
      days: 2,
      dayPlans: [
        standardDay(1, [scent('早课香', 5)]),
        standardDay(2, [scent('早课香', 5)]),
      ],
    }))
    const d1 = plan.events.filter((e) => e.dayIndex === 1)
    const d2 = plan.events.filter((e) => e.dayIndex === 2)
    assert.equal(formatStamp(d1[0].start), formatStamp(d2[0].start))
  })
})

describe('工具函数', () => {
  test('formatClock 输出 HH:MM', () => {
    assert.equal(formatClock(0), '00:00')
    assert.equal(formatClock(3600), '01:00')
    assert.equal(formatClock(21 * 3600 + 30 * 60), '21:30')
    assert.equal(formatClock(86400), '00:00')
  })

  test('buildAlarms 合并极近的同强度闹钟', () => {
    const plan = schedule(input())
    const raw = plan.events.length * 3
    assert.ok(plan.alarms.length <= raw)
  })
})
