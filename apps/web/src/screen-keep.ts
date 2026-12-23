/**
 * 原生能力接线（Web 端）
 *
 * 把「页面 ↔ 原生壳」这一层收在一处：
 *   - 精确闹钟（Android / iOS / 鸿蒙）
 *   - 屏幕保活（Wake Lock）
 *
 * app 层只调这里的函数，不直接碰 window 上的原生对象。
 */
import { requestWakeLock, releaseWakeLock } from '../../../packages/platform/web/index.ts'
import {
  cancelNativeAlarms, hasNativeAlarms, scheduleNativeAlarms,
} from './native-alarm.ts'
import type { SessionPlan } from '../../../packages/core/src/index.ts'

// ─────────────────────────────────────────────────────────────
// 精确闹钟
// ─────────────────────────────────────────────────────────────

/**
 * 把日程里的闹钟登记到系统。
 *
 * 没有原生能力时静默跳过——页面内定时器仍在跑，
 * 只是熄屏后可能延迟（没有 native 能力时的降级，见 ADR-005）。
 */
export function registerNativeAlarms(plan: SessionPlan | null): void {
  if (!plan) return
  if (!hasNativeAlarms()) return
  cancelNativeAlarms()
  scheduleNativeAlarms(plan.alarms, (spec) => {
    const ev = plan.events.find((e) => e.id === spec.unitId)
    const unitName = ev?.unit?.name ?? '禅修'
    return {
      title: unitName,
      body: spec.kind === 'pre' ? '香前预备' : spec.kind === 'start' ? '开始' : '结束',
      sound: spec.kind !== 'pre',
    }
  })
}

// ─────────────────────────────────────────────────────────────
// 屏幕保活
// ─────────────────────────────────────────────────────────────

/**
 * 当前持有的屏幕保活句柄。
 *
 * 存在模块内而不是 app 的 state：它不是业务状态，是平台资源。
 */
let wakeSentinel: unknown = null

/** 申请屏幕常亮（已有锁则不重复申请） */
export async function acquireWakeLock(): Promise<void> {
  if (wakeSentinel) return
  const got = await requestWakeLock()
  if (got) wakeSentinel = got
}

/** 释放屏幕常亮 */
export async function releaseWakeLockNow(): Promise<void> {
  const s = wakeSentinel
  wakeSentinel = null
  await releaseWakeLock(s)
}

/**
 * 绑定前后台切换。
 *
 * @param shouldHold 当前是否该保持常亮（如「禅修进行中且未停止」）
 */
export function bindVisibility(shouldHold: () => boolean): void {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // 退到后台：交出锁，让系统正常休眠
      void releaseWakeLockNow()
    } else {
      // 回到前台：若禅修进行中，重新申请
      if (shouldHold()) void acquireWakeLock()
    }
  })
}
