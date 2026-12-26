/**
 * 禅修计划：编辑逻辑（Web 端）
 *
 * 把「计划怎么改」这件事从 main.ts 里独立出来：
 *   - 模式套用（固定日程直接铺）
 *   - 时段微调（时间、时长、增删）
 *   - 原子活动挑选（增删、上下移动）
 *   - 需求输入 → 自动排一版
 *   - 应用计划 → 重建日程
 *
 * 依赖方向：app → 本模块 → core / ui（不反向依赖 main.ts）。
 */
import {
  addSegment, addSlot, applyDailyTemplate, applyPreset, applyTemple, moveSegment, moveSlot,
  planFromRequest, removeSegment, removeSlot, toDayPlans,
  type PlanPreset, type PlanSkeleton,
} from '../../../packages/ui/src/plan.ts'
import {
  localMidnight, schedule,
  type SessionPlan, type TempleProfile,
} from '../../../packages/core/src/index.ts'
import {
  cancelNativeAlarms, hasNativeAlarms, scheduleNativeAlarms,
} from './native-alarm.ts'

/** 计划状态 */
export interface PlanEditState {
  skeleton: PlanSkeleton
  preset: PlanPreset
  request: string
  requestNote: string
  editingSlotId: string | null
  /** 选中的禅堂（禅七模式） */
  templeId: string | null
}

/** 计划页上下文 */
export interface PlanDomainContext {
  /** 计划状态（就地修改） */
  state: PlanEditState
  /** 设置里的天数与模式 */
  settings: {
    days: number
    mode: 'monastic' | 'lay' | 'fragment'
  }
  /** 当前堂规 */
  profile: TempleProfile
  /** 视图容器 */
  view: HTMLElement
  /** 按 id 取元素 */
  $: (id: string) => HTMLElement | null
  /** 重绘 */
  render: () => void
  /** 写回日程 */
  setPlan: (p: SessionPlan) => void
  /** 写回会话（用新日程重建） */
  setSession: () => void
  /** 应用后回到首页 */
  goHome: () => void
  /** 写回周期天数（居家模式用） */
  setDays: (days: number) => void
}

/** 首次进入计划页时铺一份预设（空骨架无从谈起） */
export function ensurePlanInitialized(ctx: PlanDomainContext): void {
  if (ctx.state.skeleton.slots.length > 0) return
  const days = Math.max(1, Math.min(30, ctx.settings.days))
  ctx.state.skeleton = applyPreset(days, ctx.state.preset)
}

/** 选模式：套用固定日程 */
export function applyPresetMode(ctx: PlanDomainContext, preset: PlanPreset): void {
  ctx.state.preset = preset
  const days = Math.max(1, Math.min(30, ctx.settings.days))
  ctx.state.skeleton = preset === 'custom'
    ? { ...ctx.state.skeleton, slots: [] }
    : applyPreset(days, preset)
}

/** 需求输入 → 自动排一版 */
export function generateFromRequest(ctx: PlanDomainContext, text: string): void {
  ctx.state.request = text
  const days = Math.max(1, Math.min(30, ctx.settings.days))
  if (!text.trim()) {
    ctx.state.requestNote = '请先写一句需求，例如「每天三支，早六点开始」。'
    return
  }
  const { skeleton, intent } = planFromRequest(text, days)
  ctx.state.skeleton = skeleton
  ctx.state.requestNote = intent.matched.length
    ? `按「${intent.matched.join('、')}」排了一版：每日 ${intent.scentsPerDay} 支，` +
      `${String(intent.startHour).padStart(2, '0')} 点起，每支 ${Math.round(intent.scentLength / 60)} 分。` +
      '下面的时段可继续微调。'
    : '没看懂具体要求，先按「方便禅七」排了一版，可在下面直接改。'
}

/** 应用计划：用当前骨架重建日程并重置会话 */
export function applyPlan(ctx: PlanDomainContext): boolean {
  const days = Math.max(1, Math.min(30, ctx.settings.days))
  const dayPlans = toDayPlans({ ...ctx.state.skeleton, days })
  if (dayPlans.length === 0) {
    ctx.state.requestNote = '还没有任何时段，无法开始。'
    return false
  }
  const compression =
    ctx.settings.mode === 'lay' ? 0.45 : ctx.settings.mode === 'fragment' ? 0.7 : 0
  const plan = schedule({
    days,
    dayPlans,
    profile: ctx.profile,
    compression,
    mergePolicy: ctx.settings.mode === 'lay' ? 'family' : 'none',
    epoch: localMidnight(new Date()),
  })
  ctx.setPlan(plan)
  ctx.setSession()
  // 闹钟登记到系统：熄屏也能响（没有原生能力时静默退回页面内定时器）
  ctx.registerAlarms(plan)
  // 计划已生效，回到首页看新状态
  ctx.goHome()
  return true
}

// ─────────────────────────────────────────────────────────────
// 事件绑定
// ─────────────────────────────────────────────────────────────

/** 时段工具动作：提前 / 推后 / 加长 / 缩短 */
type SlotAction = 'earlier' | 'later' | 'longer' | 'shorter'

const STEP = 900

/** 弹窗刚打开的时间戳：挡掉触屏「幽灵点击」立即把遮罩关掉 */
let pickerOpenedAt = 0

export function bindPlan(ctx: PlanDomainContext): void {
  // 模式
  ctx.view.querySelectorAll('[data-preset]').forEach((el) => {
    el.addEventListener('click', () => {
      applyPresetMode(ctx, (el as HTMLElement).dataset.preset as PlanPreset)
      ctx.render()
    })
  })

  // 居家周期
  ctx.view.querySelectorAll('[data-cycle]').forEach((el) => {
    el.addEventListener('click', () => {
      const n = Math.max(1, Math.min(30, Number((el as HTMLElement).dataset.cycle)))
      ctx.setDays(n)
      ctx.state.skeleton = applyPreset(n, 'home')
      ctx.render()
    })
  })

  // 禅堂：点一座，按它的作息铺满
  ctx.view.querySelectorAll('[data-temple]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.state.templeId = (el as HTMLElement).dataset.temple ?? null
      const days = Math.max(1, Math.min(30, ctx.settings.days))
      ctx.state.skeleton = applyTemple(days, ctx.state.templeId ?? '')
      ctx.render()
    })
  })

  // 需求输入
  ctx.$('btn-plan-generate')?.addEventListener('click', () => {
    const input = ctx.$('plan-request') as HTMLInputElement | null
    generateFromRequest(ctx, input?.value.trim() ?? '')
    ctx.render()
  })

  // 时段微调
  const slotAction = (el: Element, action: SlotAction): void => {
    const id = (el as HTMLElement).dataset[`slot${cap(action)}`]!
    const cur = ctx.state.skeleton.slots.find((x) => x.id === id)
    if (!cur) return
    // 居家以五分钟为一档，禅七以十五分钟为一档
    const step = ctx.state.preset === 'home' ? 300 : STEP
    if (action === 'earlier') {
      ctx.state.skeleton = moveSlot(ctx.state.skeleton, id, Math.max(0, cur.start - step))
    } else if (action === 'later') {
      ctx.state.skeleton = moveSlot(ctx.state.skeleton, id, Math.min(86340, cur.start + step))
    } else if (action === 'longer') {
      ctx.state.skeleton = moveSlot(ctx.state.skeleton, id, cur.start, cur.length + step)
    } else {
      ctx.state.skeleton = moveSlot(ctx.state.skeleton, id, cur.start, Math.max(600, cur.length - step))
    }
    ctx.render()
  }

  // 直接选开始时间（居家卡片上的时间就是表盘）
  ctx.view.querySelectorAll('[data-slot-time]').forEach((el) => {
    el.addEventListener('change', () => {
      const id = (el as HTMLElement).dataset.slotTime!
      const v = (el as HTMLInputElement).value
      const parts = v.split(':')
      if (parts.length !== 2) return
      const sec = Number(parts[0]) * 3600 + Number(parts[1]) * 60
      if (!Number.isFinite(sec)) return
      ctx.state.skeleton = moveSlot(ctx.state.skeleton, id, Math.min(86340, Math.max(0, sec)))
      ctx.render()
    })
  })

  ctx.view.querySelectorAll('[data-slot-earlier]').forEach((el) => {
    el.addEventListener('click', () => slotAction(el, 'earlier'))
  })
  ctx.view.querySelectorAll('[data-slot-later]').forEach((el) => {
    el.addEventListener('click', () => slotAction(el, 'later'))
  })
  ctx.view.querySelectorAll('[data-slot-longer]').forEach((el) => {
    el.addEventListener('click', () => slotAction(el, 'longer'))
  })
  ctx.view.querySelectorAll('[data-slot-shorter]').forEach((el) => {
    el.addEventListener('click', () => slotAction(el, 'shorter'))
  })

  // 删除时段
  ctx.view.querySelectorAll('[data-slot-del]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.state.skeleton = removeSlot(ctx.state.skeleton, (el as HTMLElement).dataset.slotDel!)
      ctx.render()
    })
  })

  // 加时段
  ctx.view.querySelectorAll('[data-add-slot]').forEach((el) => {
    el.addEventListener('click', () => {
      const day = Number((el as HTMLElement).dataset.addSlot)
      ctx.state.skeleton = addSlot(ctx.state.skeleton, day, 12 * 3600)
      ctx.render()
    })
  })

  // 打开原子活动选择器（弹窗）
  ctx.view.querySelectorAll('[data-slot-pick]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.state.editingSlotId = (el as HTMLElement).dataset.slotPick!
      pickerOpenedAt = Date.now()
      ctx.render()
    })
  })
  ctx.$('btn-picker-close')?.addEventListener('click', () => {
    ctx.state.editingSlotId = null
    ctx.render()
  })
  // 点遮罩关闭。
  // 只在「点到遮罩本身」时关——弹窗内的点击会冒泡到遮罩，
  // 若不判断 target，点分类标签会连带把弹窗关掉。
  ctx.$('picker-mask')?.addEventListener('click', (e) => {
    if (e.target !== e.currentTarget) return
    if (Date.now() - pickerOpenedAt < 400) return
    ctx.state.editingSlotId = null
    ctx.render()
  })
  // 分类切换
  ctx.view.querySelectorAll('[data-pick-cat]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.state.pickerCategory = (el as HTMLElement).dataset.pickCat ?? 'RIT'
      ctx.render()
    })
  })

  // 选一个活动
  ctx.view.querySelectorAll('[data-pick-unit]').forEach((el) => {
    el.addEventListener('click', () => {
      const unitId = (el as HTMLElement).dataset.pickUnit!
      const slotId = (el as HTMLElement).dataset.pickSlot!
      ctx.state.skeleton = addSegment(ctx.state.skeleton, slotId, unitId)
      ctx.state.editingSlotId = null
      ctx.render()
    })
  })

  // 移除一个活动
  ctx.view.querySelectorAll('[data-act-del]').forEach((el) => {
    el.addEventListener('click', () => {
      const [slotId, idx] = (el as HTMLElement).dataset.actDel!.split(':')
      ctx.state.skeleton = removeSegment(ctx.state.skeleton, slotId, Number(idx))
      ctx.render()
    })
  })

  // 上移一个活动
  ctx.view.querySelectorAll('[data-act-up]').forEach((el) => {
    el.addEventListener('click', () => {
      const [slotId, idx] = (el as HTMLElement).dataset.actUp!.split(':')
      const i = Number(idx)
      if (i <= 0) return
      ctx.state.skeleton = moveSegment(ctx.state.skeleton, slotId, i, i - 1)
      ctx.render()
    })
  })

  // 用一日作息铺满计划
  ctx.$('btn-apply-daily')?.addEventListener('click', () => {
    const days = Math.max(1, Math.min(30, ctx.settings.days))
    ctx.state.skeleton = applyDailyTemplate(ctx.state.skeleton, days)
    ctx.state.requestNote = '已按《禅七仪规》的一日作息铺满：支香与三餐、吃茶、休息、安息交替。'
    ctx.render()
  })

  // 应用
  ctx.$('btn-plan-apply')?.addEventListener('click', () => {
    if (applyPlan(ctx)) ctx.render()
    else ctx.render()
  })

}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
