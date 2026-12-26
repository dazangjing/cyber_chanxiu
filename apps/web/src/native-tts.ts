/**
 * 原生语音桥（Web 端）
 *
 * 页面通过 window.chanxiuTts 与原生壳通信，形状与 chanxiuAlarm / chanxiuNative 同构：
 *   - Android：`addJavascriptInterface` → 直接调方法
 *   - iOS：`WKScriptMessageHandler` → postMessage
 *   - 鸿蒙：`registerJavaScriptProxy` → 直接调方法
 *
 * 为什么要原生桥：页面里的 `speechSynthesis` 在 WebView 与 ArkWeb 上
 * **不保证可用**（安卓 WebView 多半无声、鸿蒙 ArkWeb 不可靠），
 * 而「仪轨开始时自动念名称」是核心体验——念不出声，这一项就废了。
 * 故各端原生壳皆须实现同一签名的 TTS 桥。
 *
 * 引擎三档（设置页「声音」）：
 *   - 本地·禅诵（默认）→ 走本桥（壳内离线推理，念诵节奏）
 *   - 系统语音        → 走 `speechSynthesis`（浏览器原生）
 *   - 远程服务        → 走 OpenAI 兼容 `/audio/speech`
 *
 * 三者皆不出声时静默，不打断坐香。
 */

/** 原生桥的统一接口（无论哪种实现形态，页面看到的都是这个） */
export interface NativeTtsBridge {
  /**
   * 念一句。
   *
   * @param text   要念的文本
   * @param rate   语速倍率（0.7 / 0.85 / 1 / 1.15）
   * @param chant  是否为唱诵节奏（慢一线、低半度、句读留白）
   */
  speak(text: string, rate: number, chant: boolean): void
  /** 停掉当前播报 */
  stop(): void
}

interface MessageBridge {
  postMessage(msg: unknown): void
}

/** 取原生桥（没有则 null —— 调用方退回系统语音） */
export function nativeTtsBridge(): NativeTtsBridge | null {
  const g = globalThis as any
  // 三种注入形态都要认（与 native-alarm.ts / native-appearance.ts 同）：
  //   Android / 鸿蒙 —— window.chanxiuTts（对象上有方法）
  //   iOS              —— window.webkit.messageHandlers.chanxiuTts
  const raw = g.chanxiuTts ?? g.webkit?.messageHandlers?.chanxiuTts
  if (!raw) return null

  // Android / 鸿蒙形态：对象上直接有方法
  if (typeof raw.speak === 'function') {
    const native = raw as any
    return {
      speak: (text, rate, chant) => {
        try {
          native.speak(text, rate, chant)
        } catch {
          /* 念不出来：静默 */
        }
      },
      stop: () => {
        try {
          if (typeof native.stop === 'function') native.stop()
        } catch {
          /* 忽略 */
        }
      },
    }
  }

  // iOS 形态：postMessage（不需要返回值，不等回复）
  if (typeof raw.postMessage === 'function') {
    const msg = raw as MessageBridge
    const send = (action: string, payload: Record<string, unknown>): void => {
      try {
        msg.postMessage({ action, ...payload })
      } catch {
        /* 忽略 */
      }
    }
    return {
      speak: (text, rate, chant) => send('speak', { text, rate, chant }),
      stop: () => send('stop', {}),
    }
  }

  return null
}

/**
 * 用原生桥念一句（无桥则静默）。
 *
 * 供「本地·禅诵」引擎调用。
 *
 * @param text  要念的文本
 * @param rate  语速倍率
 * @param chant 是否为唱诵节奏
 */
export function speakNative(text: string, rate: number, chant: boolean): boolean {
  const b = nativeTtsBridge()
  if (!b) return false
  try {
    b.speak(text, rate, chant)
    return true
  } catch {
    return false
  }
}

/** 停掉原生播报（无桥则静默） */
export function stopNative(): void {
  const b = nativeTtsBridge()
  if (!b) return
  try {
    b.stop()
  } catch {
    /* 忽略 */
  }
}
