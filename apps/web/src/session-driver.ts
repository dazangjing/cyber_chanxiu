/**
 * 会话驱动（Web 端）
 *
 * 把「禅修进行中」这件事独立出来：
 *   - 心跳：推进会话状态机，识别单元切换与阶段变化
 *   - 旁白与法器音：单元开始时播报
 *   - 全屏闹钟：熄屏时的大字提示
 *   - 紧急停止 / 恢复：长按触发的静默中止
 *
 * 依赖方向：app → 本模块 → core / ui（不反向依赖 main.ts）。
 */
import {
  tick, interrupt, resume, finish, narrate,
  type Session, type SessionPlan,
} from '../../../packages/core/src/index.ts'
import { alarmView } from '../../../packages/ui/src/screens.ts'

/** 会话驱动上下文 */
export interface SessionDriverContext {
  /** 当前日程 */
  plan: SessionPlan | null
  /** 当前会话（读取；写回由调用方负责） */
  session: Session | null
  /** 上一次心跳时的单元索引（用于识别真正的「单元切换」） */
  lastUnitIndex: number
  /** 是否已紧急停止 */
  stopped: boolean
  /** 设置 */
  settings: {
    sound: boolean
    narration: 'full' | 'terse' | 'silent'
  }
  /** 写回会话 */
  setSession: (s: Session) => void
  /** 写回 lastUnitIndex */
  setLastUnitIndex: (i: number) => void
  /** 置 stopped */
  setStopped: (v: boolean) => void
  /** 播放法器音 */
  playAudio: (id: string) => void
  /** 播报旁白 */
  speak: (text: string) => void
  /** 显示全屏闹钟 */
  showAlarm: (ev: SessionPlan['events'][number], now: number) => void
  /** 隐藏全屏闹钟 */
  hideAlarm: () => void
  /** 显示紧急停止层 */
  showStopLayer: () => void
  /** 隐藏紧急停止层 */
  hideStopLayer: () => void
  /** 硬静音 */
  hardMute: () => void
  /** 取消静音 */
  unmute: () => void
  /** 会话完成时写历史（静默） */
  recordHistory: () => void
  /** 释放屏幕常亮（停止后把屏幕还给系统） */
  releaseWakeLock: () => void
  /** 重绘 */
  render: () => void
}

/**
 * 心跳：推进会话状态机。
 *
 * 静默原则：这里不弹窗、不推送，
 * 只有单元开始时播法器音与旁白（ADR-003）。
 */
export function heartbeat(ctx: SessionDriverContext): void {
  if (!ctx.plan || !ctx.session || ctx.stopped) return
  const now = Date.now()

  const before = ctx.session.cursor.phase
  const beforeIdx = ctx.lastUnitIndex

  const next = tick(ctx.plan, ctx.session, now)
  ctx.setSession(next)

  // 单元切换 -> 播报旁白 + 法器音
  //
  // lastUnitIndex 为 -1 表示「尚未对齐」，此时只记录不播报：
  // 否则启动或重建日程时，会把「跳到当前时刻」误判成「新单元开始」，
  // 从而弹出不该弹的全屏闹钟。
  if (beforeIdx >= 0 && next.cursor.unitIndex !== beforeIdx) {
    const ev = ctx.plan.events[next.cursor.unitIndex]
    if (ev) {
      playUnitStart(ctx, ev)
      ctx.showAlarm(ev, now)
    }
  }
  ctx.setLastUnitIndex(next.cursor.unitIndex)

  // 阶段变化 -> 音频
  const phase = next.cursor.phase
  if (phase !== before) {
    if (phase === 'settling') {
      const ev = ctx.plan.events[next.cursor.unitIndex]
      if (ev?.endSignal.audio) ctx.playAudio(ev.endSignal.audio)
    }
    if (phase === 'completed') {
      ctx.setSession(finish(next, now))
      // 静默记录：写入历史，但不推送、不弹窗、不打断归位的心境
      ctx.recordHistory()
    }
  }

  ctx.render()
}

/** 单元开始：法器音 + 旁白 */
function playUnitStart(ctx: SessionDriverContext, ev: SessionPlan['events'][number]): void {
  if (ctx.settings.sound) {
    const audioId = ev.startSignal.audio
    if (audioId) ctx.playAudio(audioId)
  }
  // 旁白
  if (ctx.settings.narration !== 'silent') {
    const full = ctx.plan?.events.find((e) => e.unit.name === ev.unit.name)
    if (full) {
      for (const n of narrate(full, full.variant, ctx.settings.narration)) {
        ctx.speak(n.text)
      }
    }
  }
}

/** 停止当前坐香（点圆环触发，可再点圆环继续） */
export function emergencyStop(ctx: SessionDriverContext): void {
  ctx.hardMute()
  if (ctx.session) {
    const now = Date.now()
    const stopped = interrupt(ctx.session, 'L3', '点击圆环停止', now)
    ctx.setSession(stopped)
  }
  ctx.setStopped(true)
  ctx.hideAlarm()
  // 停了就不再需要常亮；圆环回到浅色，点一下继续
  ctx.releaseWakeLock()
  ctx.render()
}

/** 恢复当前坐香（再点一次圆环） */
export function emergencyResume(ctx: SessionDriverContext): void {
  ctx.setStopped(false)
  ctx.hideStopLayer()
  ctx.unmute()
  if (ctx.plan && ctx.session) {
    ctx.setSession(resume(ctx.plan, ctx.session, Date.now()))
  }
  ctx.render()
}

/** 暂停（用户主动） */
export function pauseSession(ctx: SessionDriverContext): void {
  if (!ctx.session) return
  ctx.setSession(interrupt(ctx.session, 'L1', '用户暂停', Date.now()))
  ctx.render()
}

/** 全屏闹钟的显示（由 app 注入 DOM 行为） */
export function alarmContent(
  ev: SessionPlan['events'][number],
  now: number,
): { clock: string; unitName: string; myRole: string; myAction: string; signal: string } {
  const v = alarmView(ev, now)
  return {
    clock: v.clock,
    unitName: v.unitName,
    myRole: v.myRole,
    myAction: v.myAction,
    signal: v.signal,
  }
}
