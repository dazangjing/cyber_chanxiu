/**
 * 全屏闹钟层（Web 端）
 *
 * 熄屏／锁屏时的大字提示——闹钟到点，屏幕亮起，写着当前这一支香。
 * 用户点按即收起。
 *
 * 独立成模块：它是「设备呈现层」的一件事（与原生闹钟桥配套），
 * 不该混在页面的编排与路由里。
 */
import { type UnitEvent } from '../../../packages/core/src/index.ts'
import { alarmView } from '../../../packages/ui/src/screens.ts'
import { nativeHaptic } from './native-appearance.ts'

/** 全屏闹钟的上下文 */
export interface AlarmLayerContext {
  /** 闹钟层元素 */
  layer: HTMLElement
  /** 取元素 */
  $: (id: string) => HTMLElement | null
  /** 是否已停止（停了就不弹） */
  stopped: () => boolean
  /** 记下当前弹出的事件（用于隐藏） */
  setAlarmEventId: (id: string | null) => void
}

/** 弹出全屏闹钟 */
export function showAlarm(
  ctx: AlarmLayerContext,
  ev: UnitEvent,
  now: number,
): void {
  if (ctx.stopped()) return
  const v = alarmView(ev, now)
  const set = (id: string, text: string) => {
    const el = ctx.$(id)
    if (el) el.textContent = text
  }
  set('alarm-clock', v.clock)
  set('alarm-unit', v.unitName)
  set('alarm-my-role', v.myRole)
  set('alarm-my-action', v.myAction)
  set('alarm-signal', v.signal)
  ctx.layer.hidden = false
  ctx.setAlarmEventId(ev.id)
  // 触屏设备没有「提示音」，给一下轻震作为到点反馈
  nativeHaptic('light')

  // 用户点按即收起
  const dismiss = () => {
    ctx.layer.hidden = true
    ctx.setAlarmEventId(null)
    ctx.layer.removeEventListener('pointerdown', dismiss)
  }
  ctx.layer.addEventListener('pointerdown', dismiss)
}
