import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  narrate, narrateTransition, narrateResume, narrateWarning,
  adaptPronoun, VOICE_PROFILES,
} from '../src/narrator.ts'
import { schedule, standardDay, localMidnight } from '../src/scheduler.ts'
import { TEMPLE_DEFAULT } from '../src/profiles/temple-default.ts'
import { ALL_ROLES } from '../src/types.ts'
import type { UnitEvent } from '../src/types.ts'

const EPOCH = localMidnight(new Date(2026, 0, 5))

function plan(): UnitEvent[] {
  const p = schedule({
    days: 1,
    dayPlans: [
      standardDay(1, [
        {
          name: '早课香',
          start: 5 * 3600,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RSE.ANSWER_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'BRD.JING_CE' },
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
  return p.events
}

describe('旁白 · 维那', () => {
  test('喊起单元引用原文口令', () => {
    const ev = plan().find((e) => e.unitId === 'RSE.CALL_START')!
    const ns = narrate(ev)
    assert.equal(ns.length, 1)
    assert.equal(ns[0].speaker, '维那')
    assert.ok(ns[0].text.includes('打起精神来'), ns[0].text)
    assert.equal(ns[0].quoted, true)
  })

  test('文本不重复口号', () => {
    const ev = plan().find((e) => e.unitId === 'RSE.CALL_START')!
    const text = narrate(ev)[0].text
    const hits = text.split('打起精神来').length - 1
    assert.equal(hits, 1, `口令应只出现一次：${text}`)
  })

  test('含香名与引号', () => {
    const ev = plan().find((e) => e.unitId === 'RSE.CALL_START')!
    const text = narrate(ev)[0].text
    assert.ok(text.includes('早课香'), text)
    assert.ok(text.includes('「'), text)
  })
})

describe('旁白 · 监香', () => {
  test('警策由和尚发令时引用原文', () => {
    const ev = plan().find((e) => e.unitId === 'BRD.JING_CE')!
    const ns = narrate(ev)
    assert.equal(ns.length, 1)
    assert.equal(ns[0].speaker, '和尚')
    assert.equal(ns[0].text, '坐。')
    assert.equal(ns[0].quoted, true)
  })

  test('监香警策只有一个字', () => {
    const ns = narrateWarning()
    assert.equal(ns.length, 1)
    assert.equal(ns[0].speaker, '监香')
    assert.equal(ns[0].text, '坐。')
  })

  test('非警策时保持沉默', () => {
    const ev = plan().find((e) => e.unitId === 'RIT.WALK_CIRCLE')!
    assert.equal(narrate(ev).length, 0)
  })

  test('警策再犯时说更长的话', () => {
    const ns = narrateWarning(true)
    assert.equal(ns[0].text, '再警策一次。')
  })
})

describe('旁白 · 其他角色', () => {
  test('当值只发声不发言', () => {
    const ev = plan().find((e) => e.unitId === 'RSE.STOP_SILENCE')!
    assert.equal(narrate(ev).length, 0)
  })

  test('众只应答不叙述', () => {
    const ev = plan().find((e) => e.unitId === 'RSE.ANSWER_START')!
    const ns = narrate(ev)
    assert.equal(ns.length, 1)
    assert.equal(ns[0].text, '起——')
  })

  test('silent 变体不出声', () => {
    const ev = plan().find((e) => e.unitId === 'RSE.CALL_START')!
    assert.equal(narrate(ev, 'silent').length, 0)
  })

  test('terse 级别简化措辞', () => {
    const ev = plan().find((e) => e.unitId === 'RSE.CALL_START')!
    const full = narrate(ev, 'monastic', 'full')[0].text
    const terse = narrate(ev, 'monastic', 'terse')[0].text
    assert.ok(terse.length < full.length, `${terse} 应短于 ${full}`)
  })
})

describe('旁白 · 转场与恢复', () => {
  test('转场只预告下一个，不列队列', () => {
    const evs = plan()
    const ns = narrateTransition(evs[0], evs[1])
    assert.equal(ns.length, 1)
    assert.ok(ns[0].text.includes(evs[1].unit.name), ns[0].text)
    assert.ok(!ns[0].text.includes(evs[2].unit.name), '不应提及第三个单元')
  })

  test('无下一个时不预告', () => {
    const evs = plan()
    assert.equal(narrateTransition(evs[evs.length - 1], undefined).length, 0)
  })

  test('恢复旁白不提"错过"', () => {
    const ev = plan()[1]
    const text = narrateResume(ev)[0].text
    assert.ok(!/错过|漏|未完成/.test(text), text)
    assert.ok(text.includes(ev.unit.name), text)
  })
})

describe('旁白 · 人称适配', () => {
  test('monastic 保持原样', () => {
    const t = '众香板头点地，维那喊——'
    assert.equal(adaptPronoun(t, 'monastic'), t)
  })

  test('lay 去除众字与维那喊', () => {
    const t = adaptPronoun('众香板头点地，维那喊——', 'lay')
    assert.ok(!t.includes('众'), t)
    assert.ok(!t.includes('维那喊'), t)
  })

  test('silent 输出空串', () => {
    assert.equal(adaptPronoun('众起行香', 'silent'), '')
  })
})

describe('旁白 · 语音人格', () => {
  test('每个角色都有语音参数', () => {
    for (const r of ALL_ROLES) {
      const v = VOICE_PROFILES[r]
      assert.ok(v, `${r} 缺语音参数`)
      assert.ok(v.rate > 0 && v.rate <= 1.5)
      assert.ok(v.pause >= 0)
    }
  })

  test('维那语速慢于当值', () => {
    assert.ok(
      VOICE_PROFILES['维那'].rate < VOICE_PROFILES['当值'].rate,
      '维那应更沉稳',
    )
  })

  test('监香音调最低（最冷）', () => {
    const pitches = ALL_ROLES.map((r) => VOICE_PROFILES[r].pitch)
    assert.equal(Math.min(...pitches), VOICE_PROFILES['监香'].pitch)
  })
})
