import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  applyPreset, applyPresetToDay, addSegment, addSlot, moveSegment, moveSlot,
  parseIntent, planFromRequest, planView, removeSegment, removeSlot,
  toDayPlans, dayOfSlot, clock, lengthLabel,
} from '../src/plan.ts'
import { ALL_UNITS } from '../../../packages/core/src/index.ts'

describe('计划 · 模式预设', () => {
  test('方便禅七：每天两支', () => {
    const sk = applyPreset(3, 'convenient')
    assert.equal(sk.days, 3)
    assert.equal(sk.slots.length, 6)
  })

  test('精进禅七：每天三支', () => {
    const sk = applyPreset(2, 'intensive')
    assert.equal(sk.slots.length, 6)
  })

  test('自定义：从空白开始', () => {
    const sk = applyPreset(3, 'custom')
    assert.equal(sk.slots.length, 0)
  })

  test('换某一天为预设，只动那一天', () => {
    const sk = applyPreset(3, 'convenient')
    const next = applyPresetToDay(sk, 2, 'intensive')
    const day1 = next.slots.filter((s) => dayOfSlot(s.id) === 1)
    const day2 = next.slots.filter((s) => dayOfSlot(s.id) === 2)
    const day3 = next.slots.filter((s) => dayOfSlot(s.id) === 3)
    assert.equal(day1.length, 2, '第 1 日不受影响')
    assert.equal(day2.length, 3, '第 2 日换成三支')
    assert.equal(day3.length, 2, '第 3 日不受影响')
  })
})

describe('计划 · 时段微调', () => {
  const base = applyPreset(1, 'convenient')

  test('推后 15 分钟', () => {
    const s = base.slots[0]
    const next = moveSlot(base, s.id, s.start + 900)
    assert.equal(next.slots[0].start, s.start + 900)
    assert.equal(base.slots[0].start, s.start, '原骨架不变（纯函数）')
  })

  test('加长时段', () => {
    const s = base.slots[0]
    const next = moveSlot(base, s.id, s.start, s.length + 900)
    assert.equal(next.slots[0].length, s.length + 900)
  })

  test('删除时段', () => {
    const s = base.slots[0]
    const next = removeSlot(base, s.id)
    assert.equal(next.slots.length, base.slots.length - 1)
  })

  test('新增时段', () => {
    const next = addSlot(base, 1, 12 * 3600)
    assert.equal(next.slots.length, base.slots.length + 1)
  })
})

describe('计划 · 原子活动', () => {
  const base = applyPreset(1, 'convenient')
  const slotId = base.slots[0].id

  test('插入活动', () => {
    const next = addSegment(base, slotId, 'BRD.JING_CE')
    assert.equal(next.slots[0].segments.length, base.slots[0].segments.length + 1)
    assert.equal(next.slots[0].segments.at(-1)!.unitId, 'BRD.JING_CE')
  })

  test('移除活动', () => {
    const next = removeSegment(base, slotId, 0)
    assert.equal(next.slots[0].segments.length, base.slots[0].segments.length - 1)
    assert.notEqual(next.slots[0].segments[0].unitId, base.slots[0].segments[0].unitId)
  })

  test('上移活动', () => {
    const first = base.slots[0].segments[0].unitId
    const next = moveSegment(base, slotId, 1, 0)
    assert.equal(next.slots[0].segments[0].unitId, base.slots[0].segments[1].unitId)
    assert.notEqual(next.slots[0].segments[0].unitId, first)
  })

  test('所有活动的 id 都在单元库里', () => {
    const sk = applyPreset(2, 'intensive')
    const v = planView(sk, ALL_UNITS)
    assert.deepEqual(v.unknownUnits, [])
  })
})

describe('计划 · 需求解析', () => {
  test('中文数字支数', () => {
    const i = parseIntent('每天两支')
    assert.equal(i.scentsPerDay, 2)
  })

  test('阿拉伯数字支数', () => {
    const i = parseIntent('每天3支')
    assert.equal(i.scentsPerDay, 3)
  })

  test('中文时刻', () => {
    const i = parseIntent('早七点开始')
    assert.equal(i.startHour, 7)
  })

  test('数字时刻带分', () => {
    const i = parseIntent('07:30 开始')
    assert.equal(i.startHour, 7)
    assert.equal(i.startMinute, 30)
  })

  test('中文时长', () => {
    const i = parseIntent('每支四十五分钟')
    assert.equal(i.scentLength, 45 * 60)
  })

  test('小时时长', () => {
    const i = parseIntent('每支2小时')
    assert.equal(i.scentLength, 2 * 3600)
  })

  test('识别坐禅与行香', () => {
    const i = parseIntent('要坐禅和行香')
    assert.equal(i.wantsSitting, true)
    assert.equal(i.wantsWalking, true)
  })

  test('「精进」提高支数与时长', () => {
    const i = parseIntent('要精进修行')
    assert.equal(i.wantsIntensive, true)
    assert.ok(i.scentsPerDay >= 3)
  })

  test('「轻松」缩短时长', () => {
    const i = parseIntent('要轻松些，每支两小时')
    assert.equal(i.wantsLight, true)
    assert.ok(i.scentLength <= 1200)
  })

  test('解析不出就用预设兜底', () => {
    const { intent } = planFromRequest('随便安排', 3)
    assert.equal(intent.matched.length, 0)
    const { skeleton } = planFromRequest('随便安排', 3)
    assert.ok(skeleton.slots.length > 0, '兜底也要有日程')
  })

  test('匹配到的内容会如实报给用户', () => {
    const { intent } = planFromRequest('每天三支，早六点开始，要坐禅', 7)
    assert.ok(intent.matched.includes('三支'))
    assert.ok(intent.matched.includes('坐禅'))
  })

  test('需求生成的日程天数正确', () => {
    const { skeleton } = planFromRequest('每天两支', 5)
    const days = new Set(skeleton.slots.map((s) => dayOfSlot(s.id)))
    assert.equal(days.size, 5)
  })
})

describe('计划 · 骨架转日程', () => {
  test('按天分组，时段按时间排序', () => {
    const sk = applyPreset(2, 'convenient')
    const plans = toDayPlans(sk)
    assert.equal(plans.length, 2)
    for (const p of plans) {
      const starts = p.scents.map((x) => x.start)
      assert.deepEqual(starts, [...starts].sort((a, b) => a - b))
    }
  })

  test('骨架里的活动都传给 core', () => {
    const sk = applyPreset(1, 'convenient')
    const plans = toDayPlans(sk)
    assert.equal(plans[0].scents[0].segments.length, sk.slots[0].segments.length)
  })
})

describe('计划 · 界面派生', () => {
  test('每天一段，时段含时间与活动', () => {
    const v = planView(applyPreset(2, 'convenient'), ALL_UNITS)
    assert.equal(v.dayViews.length, 2)
    assert.equal(v.dayViews[0].slots.length, 2)
    assert.ok(v.dayViews[0].slots[0].time.includes('–'))
    assert.ok(v.dayViews[0].slots[0].activities.length > 0)
  })

  test('未知单元会被报出来', () => {
    const sk = applyPreset(1, 'convenient')
    const bad = { ...sk, slots: [{ ...sk.slots[0], segments: [{ unitId: 'NO.SUCH' }] }] }
    const v = planView(bad, ALL_UNITS)
    assert.deepEqual(v.unknownUnits, ['NO.SUCH'])
    assert.ok(v.notices.length > 0)
  })
})

describe('计划 · 时间格式', () => {
  test('时钟格式', () => {
    assert.equal(clock(0), '00:00')
    assert.equal(clock(5 * 3600), '05:00')
    assert.equal(clock(11 * 3600 + 1800), '11:30')
    assert.equal(clock(86399), '23:59')
  })

  test('时长文案', () => {
    assert.equal(lengthLabel(1800), '30 分')
    assert.equal(lengthLabel(3600), '1 小时')
    assert.equal(lengthLabel(5400), '1 小时 30 分')
  })
})
