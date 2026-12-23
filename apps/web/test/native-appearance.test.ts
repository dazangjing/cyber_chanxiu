import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  nativeAppearanceBridge, nativeHaptic, syncBarStyle,
} from '../src/native-appearance.ts'

/**
 * 临时替换 globalThis 上的属性。
 *
 * Node 的 navigator 是只读 getter，必须用 defineProperty 覆盖；
 * 每次都要还原，否则会污染其它测试。
 */
async function withGlobals(value: Record<string, unknown>, fn: () => void | Promise<void>): Promise<void> {
  const g = globalThis as any
  const saved: Array<[string, PropertyDescriptor | undefined]> = []
  for (const key of Object.keys(value)) {
    saved.push([key, Object.getOwnPropertyDescriptor(g, key)])
    Object.defineProperty(g, key, { value: value[key], configurable: true, writable: true })
  }
  try {
    await fn()
  } finally {
    for (const [key, desc] of saved) {
      if (desc) Object.defineProperty(g, key, desc)
      else delete g[key]
    }
  }
}

/** 记录 vibrate 调用次数的桩 */
async function withVibrate(fn: (calls: unknown[][]) => void): Promise<void> {
  const calls: unknown[][] = []
  await withGlobals(
    { navigator: { vibrate: (p: unknown) => { calls.push([p]) } } },
    () => fn(calls),
  )
}

describe('原生外观桥 · 取桥', () => {
  test('没有原生桥时返回 null', () => {
    assert.equal(nativeAppearanceBridge(), null)
  })

  test('Android 形态：对象上直接有方法', async () => {
    await withGlobals({ chanxiuNative: { setBarStyle: (d: boolean) => { calls.push(d) } } }, () => {
      const calls: boolean[] = []
      ;(globalThis as any).chanxiuNative.setBarStyle = (d: boolean) => { calls.push(d) }
      const b = nativeAppearanceBridge()
      assert.ok(b)
      b!.setBarStyle(true)
      assert.deepEqual(calls, [true])
    })
  })

  test('iOS 形态：window.webkit.messageHandlers 也要认', async () => {
    // WKScriptMessageHandler 注入的不是 window.chanxiuNative，
    // 而是 window.webkit.messageHandlers.chanxiuNative——漏了这条，
    // iOS 上的状态栏与触感就都失灵。
    const msgs: unknown[] = []
    await withGlobals(
      { webkit: { messageHandlers: { chanxiuNative: { postMessage: (m: unknown) => { msgs.push(m) } } } } },
      () => {
        const b = nativeAppearanceBridge()
        assert.ok(b, '没认到 iOS 形态的桥')
        b!.setBarStyle(true)
        assert.deepEqual(msgs[0], { action: 'setBarStyle', dark: true })
      },
    )
  })

  test('iOS/鸿蒙形态：走 postMessage', async () => {
    const msgs: unknown[] = []
    await withGlobals({ chanxiuNative: { postMessage: (m: unknown) => { msgs.push(m) } } }, () => {
      const b = nativeAppearanceBridge()
      assert.ok(b)
      b!.setBarStyle(false)
      b!.haptic('medium')
      assert.equal(msgs.length, 2)
      assert.deepEqual(msgs[0], { action: 'setBarStyle', dark: false })
      assert.deepEqual(msgs[1], { action: 'haptic', kind: 'medium' })
    })
  })
})

describe('原生外观桥 · 状态栏', () => {
  test('有原生桥时调它，不碰 navigator', async () => {
    const seen: boolean[] = []
    await withGlobals(
      { chanxiuNative: { setBarStyle: (d: boolean) => { seen.push(d) } }, navigator: {} },
      () => {
        syncBarStyle(true)
        syncBarStyle(false)
      },
    )
    assert.deepEqual(seen, [true, false])
  })

  test('没有原生桥时静默', async () => {
    await withGlobals({ navigator: {} }, () => {
      syncBarStyle(true)   // 不抛错
    })
  })

  test('原生桥抛错时静默', async () => {
    await withGlobals(
      { chanxiuNative: { setBarStyle: () => { throw new Error('boom') } } },
      () => { syncBarStyle(true) },
    )
  })
})

describe('原生外观桥 · 触感', () => {
  test('有原生桥时优先走原生', async () => {
    const kinds: string[] = []
    await withGlobals(
      {
        chanxiuNative: { haptic: (k: string) => { kinds.push(k) } },
        navigator: { vibrate: () => { throw new Error('不该被调用') } },
      },
      () => { nativeHaptic('success') },
    )
    assert.deepEqual(kinds, ['success'])
  })

  test('没有原生桥时降级到 navigator.vibrate', async () => {
    await withVibrate((calls) => {
      nativeHaptic('light')
      assert.equal(calls.length, 1)
      assert.equal(calls[0][0], 10)
    })
  })

  test('重震是双段', async () => {
    await withVibrate((calls) => {
      nativeHaptic('heavy')
      assert.deepEqual(calls[0][0], [60, 40, 60])
    })
  })

  test('不支持 vibrate 时静默', async () => {
    await withGlobals({ navigator: {} }, () => {
      nativeHaptic('light')
    })
  })

  test('vibrate 抛错时静默', async () => {
    await withGlobals(
      { navigator: { vibrate: () => { throw new Error('boom') } } },
      () => { nativeHaptic('light') },
    )
  })
})

describe('原生闹钟桥 · iOS 形态也要认', async () => {
  test('window.webkit.messageHandlers.chanxiuAlarm 能被识别', async () => {
    const { nativeAlarmBridge, hasNativeAlarms } =
      await import('../src/native-alarm.ts')
    const sent: unknown[] = []
    await withGlobals(
      {
        webkit: {
          messageHandlers: {
            chanxiuAlarm: { postMessage: (m: unknown) => { sent.push(m) } },
          },
        },
      },
      () => {
        const b = nativeAlarmBridge()
        assert.ok(b, '没认到 iOS 形态的闹钟桥')
        assert.equal(hasNativeAlarms(), true)
        b!.scheduleAlarms([
          { id: 'a', at: Date.now() + 1000, title: '开始', body: '', sound: true },
        ])
      },
    )
    assert.equal(sent.length, 1)
    assert.equal((sent[0] as any).action, 'scheduleAlarms')
    assert.ok((sent[0] as any).seq !== undefined, '消息里要带 seq，原生才知道回给哪次调用')
  })
})
