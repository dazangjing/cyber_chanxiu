/**
 * 精确闹钟的原生桥接（Web 端）
 *
 * 页面通过 window.chanxiuAlarm 与原生壳通信。
 * 两端接口形态不同，这里统一：
 *   - Android：`addJavascriptInterface` → 直接调方法
 *   - iOS/鸿蒙：`WKScriptMessageHandler` → postMessage
 *
 * 浏览器里没有这个对象——此时返回 null，调用方退回页面内定时器。
 *
 * 只做三件事（ADR-005）：登记、取消、询问。不给页面别的能力。
 */
import type { AlarmSpec } from '../../../core/src/types.ts'

/** 原生桥的统一接口（无论哪种实现形态，页面看到的都是这个） */
export interface NativeAlarmBridge {
  /** 是否具备精确闹钟能力 */
  supported(): boolean
  /** 登记一组闹钟，返回条数 */
  scheduleAlarms(alarms: Array<NativeAlarm>): number
  /** 取消全部 */
  cancelAll(): void
  /** 取消单个 */
  cancel(id: string): void
}

/** 桥里传递的闹钟形状 */
export interface NativeAlarm {
  id: string
  /** 触发时刻（毫秒，墙钟） */
  at: number
  title: string
  body: string
  /** 是否带声音（预备闹钟为 false） */
  sound: boolean
}

/** iOS/鸿蒙式的消息桥 */
interface MessageBridge {
  postMessage(msg: unknown): void
}

/** 取原生桥（没有则 null） */
export function nativeAlarmBridge(): NativeAlarmBridge | null {
  const g = globalThis as any
  // 三种注入形态都要认：
  //   Android —— addJavascriptInterface → window.chanxiuAlarm（对象上有方法）
  //   鸿蒙   —— registerJavaScriptProxy → window.chanxiuAlarm（对象上有方法）
  //   iOS    —— WKScriptMessageHandler → window.webkit.messageHandlers.chanxiuAlarm
  //
  // iOS 那条以前漏了：WKScriptMessageHandler 注入的不是 window.chanxiuAlarm，
  // 于是 iOS 上的精确闹钟桥从来没接上——息屏闹钟在 iOS 上不响，
  // 而其它端都响。这是不一致的根源。
  const raw = g.chanxiuAlarm ?? g.webkit?.messageHandlers?.chanxiuAlarm
  if (!raw) return null

  // Android 形态：对象上直接有方法（scheduleAlarms 收 JSON 字符串）
  if (typeof raw.scheduleAlarms === 'function') {
    const android = raw as any
    return {
      supported: () => (typeof android.supported === 'function' ? Boolean(android.supported()) : true),
      scheduleAlarms: (alarms) => {
        const n = Number(android.scheduleAlarms(JSON.stringify(alarms)))
        return Number.isFinite(n) ? n : alarms.length
      },
      cancelAll: () => { if (typeof android.cancelAll === 'function') android.cancelAll() },
      cancel: (id) => { if (typeof android.cancel === 'function') android.cancel(id) },
    }
  }

  // iOS / 鸿蒙形态：postMessage（异步，回调用序号关联）
  if (typeof raw.postMessage === 'function') {
    return makeMessageBridge(raw as MessageBridge)
  }

  return null
}

/** 把 postMessage 形态包装成同步接口 */
function makeMessageBridge(msg: MessageBridge): NativeAlarmBridge {
  let seq = 0
  const pending = new Map<number, (v: unknown) => void>()

  // 原生会回调 window.__chanxiuAlarmReply(seq, value)
  const g = globalThis as any
  g.__chanxiuAlarmReply = (id: number, value: unknown) => {
    const cb = pending.get(id)
    if (cb) {
      pending.delete(id)
      cb(value)
    }
  }

  const call = (action: string, payload: Record<string, unknown>): unknown => {
    const id = ++seq
    return new Promise((resolve) => {
      pending.set(id, resolve)
      // 超时兜底：原生没回也不能卡住页面
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id)
          resolve(null)
        }
      }, 1500)
      // seq 一起发过去，原生才知道该把结果回给哪一次调用
      msg.postMessage({ action, seq: id, ...payload })
    })
  }

  return {
    supported: () => true,
    scheduleAlarms: (alarms) => {
      // 同步接口无法等异步结果：先发出去，条数按本地估算
      void call('scheduleAlarms', { alarms })
      return alarms.length
    },
    cancelAll: () => { void call('cancelAll', {}) },
    cancel: (id) => { void call('cancel', { id }) },
  }
}

/** 当前环境是否有原生精确闹钟能力 */
export function hasNativeAlarms(): boolean {
  const b = nativeAlarmBridge()
  if (!b) return false
  try {
    return Boolean(b.supported())
  } catch {
    // 桥异常：按没有处理
    return false
  }
}

/** 把 core 的 AlarmSpec 转成桥要用的形状 */
export function toBridgeAlarms(
  specs: AlarmSpec[],
  titleOf?: (s: AlarmSpec) => { title: string; body: string; sound: boolean },
): NativeAlarm[] {
  return specs.map((s) => {
    const t = titleOf
      ? titleOf(s)
      : {
        title: '禅修',
        body: s.kind === 'pre' ? '香前预备' : s.kind === 'start' ? '开始' : '结束',
        sound: s.kind !== 'pre',
      }
    return { id: s.id, at: s.at, title: t.title, body: t.body, sound: t.sound }
  })
}

/**
 * 登记一组精确闹钟。
 *
 * 没有原生能力时静默返回 0——页面内定时器仍在跑，只是精度差些。
 */
export function scheduleNativeAlarms(
  specs: AlarmSpec[],
  titleOf?: (s: AlarmSpec) => { title: string; body: string; sound: boolean },
): number {
  const b = nativeAlarmBridge()
  if (!b) return 0
  try {
    return b.scheduleAlarms(toBridgeAlarms(specs, titleOf))
  } catch {
    // 登记失败：静默退回页面内定时器
    return 0
  }
}

/** 取消全部原生闹钟 */
export function cancelNativeAlarms(): void {
  const b = nativeAlarmBridge()
  if (!b) return
  try {
    b.cancelAll()
  } catch {
    /* 忽略 */
  }
}
