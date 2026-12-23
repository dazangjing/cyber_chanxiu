import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  ALLOWED_CHANNELS, FORBIDDEN_CHANNELS, isChannelAllowed, auditChannels,
  silentSessionConfig, ALLOWED_TONES, isToneAllowed, SCREEN_CONSTRAINTS,
} from '../src/silence.ts'
import { AUDIO_SPECS } from '../src/audio/specs.ts'
import { ALL_ROLES } from '../src/types.ts'

describe('静音策略 · 通道', () => {
  test('唯一允许的通道是闹钟', () => {
    assert.equal(ALLOWED_CHANNELS.length, 1)
    assert.equal(ALLOWED_CHANNELS[0].kind, 'alarm')
  })

  test('闹钟通道不得升级为重要通知', () => {
    for (const c of ALLOWED_CHANNELS) {
      assert.equal(c.escalate, false, '升级会弹出横幅，违反静音承诺')
    }
  })

  test('所有禁止通道都被拒绝', () => {
    for (const kind of FORBIDDEN_CHANNELS) {
      assert.equal(isChannelAllowed(kind), false, `${kind} 应被禁止`)
    }
  })

  test('闹钟通道被允许', () => {
    assert.equal(isChannelAllowed('alarm'), true)
  })

  test('auditChannels 检出违规', () => {
    const problems = auditChannels([
      { id: 'x', kind: 'marketing', allowed: true, escalate: false },
    ])
    assert.equal(problems.length, 1)
    assert.ok(problems[0].includes('marketing'))
  })

  test('auditChannels 检出升级', () => {
    const problems = auditChannels([
      { id: 'a', kind: 'alarm', allowed: true, sound: 'ritual', escalate: true },
    ])
    assert.ok(problems.some((p) => p.includes('升级')))
  })

  test('合规配置零问题', () => {
    assert.deepEqual(auditChannels(ALLOWED_CHANNELS), [])
  })
})

describe('静音策略 · 音频会话', () => {
  test('启动即静音', () => {
    const cfg = silentSessionConfig()
    assert.equal(cfg.silent, true)
  })

  test('不与其它 App 混音', () => {
    assert.equal(silentSessionConfig().mixWithOthers, false)
  })

  test('使用 playback 类别（不与其它 App 混音）', () => {
    assert.equal(silentSessionConfig().category, 'playback')
  })

  test('不压低其它 App 的声音（而是独占）', () => {
    // duckOthers 用于「让位」，但静默策略下应保持不打扰其它 App
    assert.equal(silentSessionConfig().duckOthers, false)
  })
})

describe('静音策略 · 音色白名单', () => {
  test('所有法器音在白名单内', () => {
    for (const id of Object.keys(AUDIO_SPECS)) {
      assert.ok(isToneAllowed(id), `${id} 未在白名单`)
    }
  })

  test('白名单不含未知音', () => {
    assert.equal(isToneAllowed('ding'), false)
    assert.equal(isToneAllowed(''), false)
  })
})

describe('静音策略 · 界面约束', () => {
  test('四个界面都有约束定义', () => {
    const screens = SCREEN_CONSTRAINTS.map((c) => c.screen)
    assert.ok(screens.includes('now'))
    assert.ok(screens.includes('alarm'))
    assert.ok(screens.includes('completion'))
    assert.ok(screens.includes('idle'))
  })

  test('"此刻"界面禁止倒计时数字与横幅', () => {
    const now = SCREEN_CONSTRAINTS.find((c) => c.screen === 'now')!
    assert.ok(now.forbidden.includes('倒计时数字'))
    assert.ok(now.forbidden.includes('横幅'))
  })

  test('完成界面禁止成就与分享', () => {
    const c = SCREEN_CONSTRAINTS.find((x) => x.screen === 'completion')!
    assert.ok(c.forbidden.includes('成就解锁'))
    assert.ok(c.forbidden.includes('分享邀请'))
  })

  test('闲置界面禁止推送卡片与签到', () => {
    const c = SCREEN_CONSTRAINTS.find((x) => x.screen === 'idle')!
    assert.ok(c.forbidden.includes('推送卡片'))
    assert.ok(c.forbidden.includes('签到'))
  })
})

describe('音效表 · 语义编码', () => {
  test('每个音效都有语义说明', () => {
    for (const spec of Object.values(AUDIO_SPECS)) {
      assert.ok(spec.meaning.length > 0, `${spec.id} 无语义`)
    }
  })

  test('磬表示止，木鱼表示起', () => {
    assert.ok(AUDIO_SPECS.qing.meaning.includes('止'))
    assert.ok(AUDIO_SPECS.woodfish.meaning.includes('起'))
  })

  test('木鱼与板靠中心频率区分而非音量', () => {
    assert.notEqual(AUDIO_SPECS.woodfish.freq, AUDIO_SPECS.board.freq)
    assert.ok(AUDIO_SPECS.woodfish.freq < AUDIO_SPECS.board.freq)
  })

  test('磬有长尾（用户听到时已过一秒，可安心放下手机）', () => {
    assert.ok(AUDIO_SPECS.qing.decay >= 3000)
  })

  test('音效 id 与类型声明一致', () => {
    const ids = Object.keys(AUDIO_SPECS).sort()
    assert.deepEqual(ids, [...ALLOWED_TONES].sort())
  })
})
