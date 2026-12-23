import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  nowView, alarmView, scheduleView, libraryView, archiveView, dueNarrations,
} from '../src/screens.ts'
import {
  ALL_UNITS, CATEGORY_NAMES, TEMPLE_DEFAULT,
  createSession, tick, schedule, standardDay, localMidnight,
} from '../../../packages/core/src/index.ts'

const EPOCH = localMidnight(new Date(2026, 0, 5))

function plan() {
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
        {
          name: '晚四支香',
          start: 21 * 3600,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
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

describe('「此刻」界面', () => {
  test('显示支香、单元、角色与动作', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start + 1000)
    const v = nowView(p, s, p.events[0].start + 1000)
    assert.equal(v.scent, '早课香')
    assert.equal(v.unitName, '维那喊起')
    assert.equal(v.myRole, '维那')
    assert.ok(v.myAction.length > 0)
  })

  test('进度在 0~1 之间', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start)
    const v = nowView(p, s, p.events[0].start)
    assert.ok(v.progress >= 0 && v.progress <= 1)
  })

  test('只预告一个下一个单元，不列队列', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start)
    const v = nowView(p, s, p.events[0].start)
    assert.ok(v.next)
    assert.ok(!v.next.includes('坐禅'), '不应泄漏第三个单元')
  })

  test('无倒计时数字字段', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start)
    const v = nowView(p, s, p.events[0].start)
    assert.ok(!('countdown' in v), '界面数据里不应有倒计时')
    assert.ok(!('remaining' in v))
  })

  test('暂停状态被标记', () => {
    const p = plan()
    const s = { ...createSession(p, EPOCH), cursor: { ...createSession(p, EPOCH).cursor, phase: 'paused' as const } }
    assert.equal(nowView(p, s, EPOCH).halted, true)
  })
})

describe('熄屏闹钟界面', () => {
  test('包含时间、单元、角色、动作、信号', () => {
    const p = plan()
    const v = alarmView(p.events[0], p.events[0].start)
    assert.match(v.clock, /^\d{2}:\d{2}$/)
    assert.equal(v.unitName, '维那喊起')
    assert.equal(v.myRole, '维那')
    assert.ok(v.myAction.length > 0)
    assert.ok(v.signal.length > 0, '应显示信号说明')
    assert.equal(v.hint, '长按停止')
  })
})

describe('「日程」界面', () => {
  test('按日筛选，标记当前项', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start)
    const v = scheduleView(p, s, 1)
    assert.equal(v.title, '三七 · 第 1 日')
    assert.equal(v.rows.length, 6)
    assert.equal(v.rows.filter((r) => r.current).length, 1)
  })

  test('提供日期切换标签', () => {
    const p = plan()
    const s = createSession(p, EPOCH)
    const v = scheduleView(p, s, 1)
    assert.deepEqual(v.days, [1])
  })
})

describe('「仪轨库」界面', () => {
  test('列出全部单元', () => {
    const rows = libraryView(
      ALL_UNITS.map((u) => ({
        id: u.id, name: u.name, category: u.category, tags: u.tags,
        variants: u.variants, locked: u.locked,
      })),
      CATEGORY_NAMES,
      '',
    )
    assert.equal(rows.length, 120)
  })

  test('搜索按名称与标签过滤', () => {
    const src = ALL_UNITS.map((u) => ({
      id: u.id, name: u.name, category: u.category, tags: u.tags,
      variants: u.variants, locked: u.locked,
    }))
    const byName = libraryView(src, CATEGORY_NAMES, '木鱼')
    const byTag = libraryView(src, CATEGORY_NAMES, '起香')
    assert.ok(byName.length > 0)
    assert.ok(byTag.length > 0)
    assert.ok(byName.length < 120)
  })

  test('显示类别中文名', () => {
    const rows = libraryView(
      ALL_UNITS.slice(0, 3).map((u) => ({
        id: u.id, name: u.name, category: u.category, tags: u.tags,
        variants: u.variants, locked: u.locked,
      })),
      CATEGORY_NAMES,
      '',
    )
    assert.ok(rows.every((r) => r.categoryName.length > 0))
  })
})

describe('「档案」界面', () => {
  test('只给数字，无话术', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[2].end + 1000)
    const v = archiveView(s)
    assert.equal(typeof v.minutes, 'number')
    assert.equal(typeof v.done, 'number')
    assert.equal(typeof v.skipped, 'number')
  })
})

describe('旁白派发', () => {
  test('仅在单元刚开始的窗口内派发', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start)
    assert.ok(dueNarrations(p, s, p.events[0].start + 500).length > 0)
    assert.equal(dueNarrations(p, s, p.events[0].start + 5000).length, 0)
  })

  test('单元开始前不派发', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start - 10000)
    assert.equal(dueNarrations(p, s, p.events[0].start - 10000).length, 0)
  })

  test('派发内容含角色与文本', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start)
    const list = dueNarrations(p, s, p.events[0].start + 100)
    assert.ok(list.length > 0)
    for (const n of list) {
      assert.ok(n.text.length > 0)
      assert.ok(n.speaker)
    }
  })
})
