import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { ZEN7_DAY, dailyItems, dailyCoverage } from '../../../packages/core/src/daily.ts'
import { applyDailyTemplate, type PlanSkeleton } from '../../../packages/ui/src/plan.ts'
import { dailyView, durationLabel } from '../../../packages/ui/src/ritual.ts'

describe('一日作息 · 禅七模板', () => {
  test('有支香与生活行两类', () => {
    assert.ok(ZEN7_DAY.scents.length >= 8, `只有 ${ZEN7_DAY.scents.length} 支香`)
    assert.ok(ZEN7_DAY.tasks.length >= 6, `只有 ${ZEN7_DAY.tasks.length} 项生活行`)
  })

  test('每支香都有确切名字与时长', () => {
    for (const s of ZEN7_DAY.scents) {
      assert.ok(s.name.length > 0, `${s.id} 缺名字`)
      assert.ok(s.duration > 0, `${s.name} 时长为 0`)
      assert.ok(s.duration % 60 === 0, `${s.name} 时长不是整分钟`)
    }
  })

  test('生活行覆盖三餐、吃茶、休息、安息', () => {
    const kinds = new Set(ZEN7_DAY.tasks.map((t) => t.kind))
    for (const k of ['meal', 'tea', 'rest', 'sleep']) {
      assert.ok(kinds.has(k as never), `缺 ${k} 类生活行`)
    }
    // 三餐：早/午/晚
    const meals = ZEN7_DAY.tasks.filter((t) => t.kind === 'meal')
    assert.ok(meals.length >= 2, '三餐不齐')
  })

  test('时刻都在一天之内', () => {
    for (const s of ZEN7_DAY.scents) {
      assert.ok(s.start >= 0 && s.start < 86400, `${s.name} 起始越界`)
      assert.ok(s.start + s.duration <= 86400, `${s.name} 结束越界`)
    }
    for (const t of ZEN7_DAY.tasks) {
      assert.ok(t.start >= 0 && t.start < 86400, `${t.name} 起始越界`)
    }
  })

  test('条目按时间排序', () => {
    const items = dailyItems(ZEN7_DAY)
    for (let i = 1; i < items.length; i++) {
      assert.ok(items[i].start >= items[i - 1].start, '条目未按时间排序')
    }
  })

  test('覆盖时长接近一天', () => {
    const cov = dailyCoverage(ZEN7_DAY)
    assert.ok(cov > 12 * 3600, `覆盖只有 ${Math.round(cov / 3600)} 小时`)
    assert.ok(cov <= 24 * 3600, `覆盖超过一天：${Math.round(cov / 3600)} 小时`)
  })

  test('界面派生：行数与时长文案', () => {
    const v = dailyView()
    assert.equal(v.rows.length, ZEN7_DAY.scents.length + ZEN7_DAY.tasks.length)
    assert.equal(v.scentCount, ZEN7_DAY.scents.length)
    assert.ok(v.total.length > 0)
  })
})

describe('一日作息 · 铺进计划', () => {
  test('铺满后每天的时段数 = 支香 + 生活行', () => {
    const sk = applyDailyTemplate({ days: 1, slots: [] }, 1)
    const expected = ZEN7_DAY.scents.length + ZEN7_DAY.tasks.length
    assert.equal(sk.slots.length, expected)
  })

  test('支香有原子活动，生活行没有', () => {
    const sk = applyDailyTemplate({ days: 1, slots: [] }, 1)
    const scent = sk.slots.find((s) => s.id.includes('-s-'))
    const task = sk.slots.find((s) => s.id.includes('-t-'))
    assert.ok(scent && scent.segments.length > 0, '支香应有原子活动')
    assert.ok(task && task.segments.length === 0, '生活行不应有原子活动')
  })

  test('多天时每��重复一份', () => {
    const sk = applyDailyTemplate({ days: 3, slots: [] }, 3)
    const days = new Set(sk.slots.map((s) => s.id.slice(0, 3)))
    assert.equal(days.size, 3)
  })

  test('时间不冲突：支香之间不重叠', () => {
    const sk = applyDailyTemplate({ days: 1, slots: [] }, 1)
    const scents = sk.slots.filter((s) => s.id.includes('-s-')).sort((a, b) => a.start - b.start)
    for (let i = 1; i < scents.length; i++) {
      assert.ok(
        scents[i].start >= scents[i - 1].start + scents[i - 1].length,
        `${scents[i - 1].name} 与 ${scents[i].name} 重叠`,
      )
    }
  })
})

describe('时长文案', () => {
  test('分与小时', () => {
    assert.equal(durationLabel(1800), '30 分')
    assert.equal(durationLabel(3600), '1 小时')
    assert.equal(durationLabel(5400), '1 小时 30 分')
  })
})
