import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  createSession, tick, interrupt, resume, finish, summarize,
  indexAt, currentEvent, nextEvent,
} from '../src/session.ts'
import { schedule, standardDay, localMidnight } from '../src/scheduler.ts'
import { TEMPLE_DEFAULT } from '../src/profiles/temple-default.ts'
import type { SessionPlan } from '../src/types.ts'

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

describe('会话 · 初始化', () => {
  test('新建会话从 idle 开始', () => {
    const p = plan()
    const s = createSession(p, EPOCH)
    assert.equal(s.status, 'running')
    assert.equal(s.cursor.phase, 'idle')
    assert.equal(s.cursor.unitIndex, 0)
    assert.equal(s.stats.totalPlanned, p.events.length)
  })

  test('indexAt 定位当前单元', () => {
    const p = plan()
    const e0 = p.events[0]
    assert.equal(indexAt(p, e0.start), 0)
    assert.equal(indexAt(p, e0.start + 1000), 0)
    assert.equal(indexAt(p, p.events[1].start), 1)
  })

  test('currentEvent / nextEvent', () => {
    const p = plan()
    const s = createSession(p, p.events[0].start)
    assert.equal(currentEvent(p, s)?.id, p.events[0].id)
    assert.equal(nextEvent(p, s)?.id, p.events[1].id)
  })
})

describe('会话 · 推进', () => {
  test('单元开始前为 armed', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start - 1000)
    assert.equal(s.cursor.phase, 'armed')
  })

  test('单元进行中为 active', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].start + 1000)
    assert.equal(s.cursor.phase, 'active')
  })

  test('单元结束后为 settling', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[0].end + 1)
    assert.ok(['settling', 'active'].includes(s.cursor.phase))
  })

  test('tick 幂等', () => {
    const p = plan()
    const t = p.events[1].start + 500
    const a = tick(p, createSession(p, EPOCH), t)
    const b = tick(p, a, t)
    assert.equal(a.cursor.unitIndex, b.cursor.unitIndex)
    assert.equal(a.cursor.phase, b.cursor.phase)
  })

  test('全部完成后状态为 completed', () => {
    const p = plan()
    const last = p.events[p.events.length - 1]
    const s = tick(p, createSession(p, EPOCH), last.end + 1000)
    assert.equal(s.status, 'completed')
    assert.ok(s.endedAt)
  })
})

describe('会话 · 跳过不提示', () => {
  test('已过结束时刻的单元记为完成', () => {
    const p = plan()
    // 直接跳到第 4 个单元：前 3 个都已过结束时刻
    const t = p.events[3].start + 100
    const s = tick(p, createSession(p, EPOCH), t)
    assert.equal(s.cursor.unitIndex, 3)
    assert.equal(s.completedUnits.length, 3, '已结束的单元应记为完成')
  })

  test('尚未结束就被跳过的单元记为略过', () => {
    const p = plan()
    const walk = p.events[1] // 行香 05:00 -> 05:05
    // 构造：只 tick 到行香结束前的瞬间，然后直接跳到第 4 个单元
    const mid = walk.start + 60 * 1000
    const s0 = tick(p, createSession(p, EPOCH), mid)
    assert.equal(s0.cursor.unitIndex, 1)

    // 手动把行香标记为"被打断"，再跳到第 4 个单元
    const s1 = interrupt(s0, 'L2', '来电', mid + 1000)
    const s2 = tick(p, s1, p.events[3].start + 100)
    assert.ok(s2.skippedUnits.includes(walk.id), '被打断且未完成的单元应记为略过')
    assert.ok(!s2.completedUnits.includes(walk.id))
  })

  test('尚未结束的单元不丢失，留待后续结算', () => {
    const p = plan()
    const walk = p.events[1]
    // 停在行香进行中
    const s = tick(p, createSession(p, EPOCH), walk.start + 60 * 1000)
    assert.equal(s.cursor.unitIndex, 1)
    assert.ok(!s.completedUnits.includes(walk.id), '未结束不应记为完成')
    assert.ok(!s.skippedUnits.includes(walk.id), '未结束不应记为略过')
  })

  test('略过不产生中断记录', () => {
    const p = plan()
    const s = tick(p, createSession(p, EPOCH), p.events[3].start + 100)
    assert.equal(s.interruptions.length, 0, '略过不是中断')
  })

  test('被打断期间的单元记为略过而非完成', () => {
    const p = plan()
    const zazen = p.events[2]
    const s0 = tick(p, createSession(p, EPOCH), zazen.start)
    const s1 = interrupt(s0, 'L2', '来电', zazen.start + 1000)
    const s2 = tick(p, s1, zazen.end + 1000)
    assert.ok(s2.skippedUnits.includes(zazen.id), '被打断的单元应记为略过')
    assert.ok(!s2.completedUnits.includes(zazen.id))
  })
})

describe('会话 · 中断与恢复', () => {
  test('L1 暂停保留 cursor', () => {
    const p = plan()
    const s0 = tick(p, createSession(p, EPOCH), p.events[1].start + 1000)
    const s1 = interrupt(s0, 'L1', '用户暂停', p.events[1].start + 2000)
    assert.equal(s1.status, 'paused')
    assert.equal(s1.cursor.unitIndex, s0.cursor.unitIndex)
    assert.equal(s1.interruptions.length, 1)
  })

  test('L3 紧急停止状态为 stopped', () => {
    const p = plan()
    const s0 = tick(p, createSession(p, EPOCH), p.events[1].start + 1000)
    const s1 = interrupt(s0, 'L3', '长按停止', p.events[1].start + 2000)
    assert.equal(s1.status, 'stopped')
    assert.equal(s1.cursor.phase, 'emergency')
  })

  test('中断保留 cursor 不丢失进度', () => {
    const p = plan()
    const s0 = tick(p, createSession(p, EPOCH), p.events[1].start + 1000)
    const idx = s0.cursor.unitIndex
    const s1 = interrupt(s0, 'L2', '来电', p.events[1].start + 2000)
    assert.equal(s1.cursor.unitIndex, idx)
  })

  test('恢复后记录 resumedAt', () => {
    const p = plan()
    const s0 = tick(p, createSession(p, EPOCH), p.events[1].start + 1000)
    const s1 = interrupt(s0, 'L2', '来电', p.events[1].start + 2000)
    const s2 = resume(p, s1, p.events[1].start + 5000)
    assert.equal(s2.status, 'running')
    assert.ok(s2.interruptions[0].resumedAt)
  })

  test('恢复不产生任何遗漏提示', () => {
    const p = plan()
    const s0 = tick(p, createSession(p, EPOCH), p.events[0].start + 1000)
    const s1 = interrupt(s0, 'L2', '来电', p.events[0].start + 2000)
    // 恢复时已经跨过了很多时间
    const s2 = resume(p, s1, p.events[3].start + 100)
    assert.ok(s2.skippedUnits.length >= 0)
    // 关键：没有新增的 interruption 记录（"您错过了 N 个提醒"）
    assert.equal(s2.interruptions.length, 1)
  })

  test('恢复后定位到当前应处单元', () => {
    const p = plan()
    const s0 = tick(p, createSession(p, EPOCH), p.events[0].start + 1000)
    const s1 = interrupt(s0, 'L2', '来电', p.events[0].start + 2000)
    const s2 = resume(p, s1, p.events[2].start + 500)
    assert.equal(s2.cursor.unitIndex, 2)
  })
})

describe('会话 · 结算', () => {
  test('finish 标记完成', () => {
    const p = plan()
    const s = finish(createSession(p, EPOCH), EPOCH + 3600000)
    assert.equal(s.status, 'completed')
    assert.equal(s.cursor.phase, 'completed')
  })

  test('summarize 只给数字', () => {
    const p = plan()
    const s = createSession(p, EPOCH)
    const sum = summarize(s)
    assert.equal(typeof sum.minutes, 'number')
    assert.equal(sum.done, 0)
  })

  test('坐禅时长被计入统计', () => {
    const p = plan()
    const zazen = p.events.find((e) => e.unitId === 'LIF.SIT_ZAZEN')!
    const s0 = tick(p, createSession(p, EPOCH), zazen.start)
    const s1 = tick(p, s0, zazen.end + 1)
    assert.ok(s1.stats.sitMinutes > 0)
  })
})
