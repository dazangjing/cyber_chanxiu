/**
 * 界面状态派生
 *
 * 纯函数：从领域状态算出「界面上该显示什么」。
 * 不碰 DOM，可在 Node 中测试。apps/web 只负责把结果渲染出去。
 */
import type {
  RoleId, Session, SessionPlan, UnitEvent,
} from '../../core/src/types.ts'
import { formatStamp } from '../../core/src/scheduler.ts'
import { narrate, narrateTransition } from '../../core/src/narrator.ts'

// ─────────────────────────────────────────────────────────────
// 「此刻」界面
// ─────────────────────────────────────────────────────────────

export interface NowView {
  /** 标题：当前支香 */
  scent: string
  /** 香色 class（早/午/晚/养息各有其色，见 styles.css 的香色系统） */
  scentClass: string
  /** 第几支 / 共几支 */
  index: number
  total: number
  /** 进度 0~1 */
  progress: number
  /** 主标题：单元名 */
  unitName: string
  /** 你的角色 */
  myRole: string
  /** 你的动作 */
  myAction: string
  /** 下一个预告（只显示一个，不列队列） */
  next: string | null
  /** 状态徽标 */
  phaseLabel: string
  /** 是否处于暂停/中断 */
  halted: boolean
}

const PHASE_LABEL: Record<string, string> = {
  idle: '未开始',
  armed: '预备',
  active: '进行',
  settling: '归位',
  paused: '已暂停',
  interrupted: '已打断',
  emergency: '已停',
  completed: '已圆满',
}

/**
 * 香色：支香是本产品独有的时间单位，按时段给色。
 * 早=藤黄（晨光）　午=朱丹（日正）　晚=靛青（暮色）　养息=石绿（安）
 */
export function scentClassOf(scent: string): string {
  if (scent.includes('早')) return 'scent-早'
  if (scent.includes('午')) return 'scent-午'
  if (scent.includes('晚')) return 'scent-晚'
  if (scent.includes('养')) return 'scent-养'
  return ''
}

export function nowView(
  plan: SessionPlan,
  session: Session,
  now: number,
): NowView {
  const idx = Math.min(session.cursor.unitIndex, plan.events.length - 1)
  const ev = plan.events[idx]
  const next = plan.events[idx + 1]

  const total = new Set(plan.events.map((e) => e.scent)).size
  const scentOrder = [...new Set(plan.events.map((e) => e.scent))]
  const scentIndex = scentOrder.indexOf(ev?.scent ?? '') + 1

  const elapsed = ev ? now - ev.start : 0
  const progress = ev && ev.duration > 0
    ? Math.max(0, Math.min(1, elapsed / (ev.duration * 1000)))
    : 0

  return {
    scent: ev?.scent ?? '',
    scentClass: scentClassOf(ev?.scent ?? ''),
    index: scentIndex,
    total,
    progress,
    unitName: ev?.unit.name ?? '',
    myRole: ev?.role ?? '',
    myAction: ev?.action ?? '',
    next: next ? `${next.unit.name} · ${formatStamp(next.start)}` : null,
    phaseLabel: PHASE_LABEL[session.cursor.phase] ?? '',
    halted:
      session.cursor.phase === 'paused' ||
      session.cursor.phase === 'interrupted' ||
      session.cursor.phase === 'emergency',
  }
}

// ─────────────────────────────────────────────────────────────
// 熄屏闹钟界面
// ─────────────────────────────────────────────────────────────

export interface AlarmView {
  /** 大号时间 */
  clock: string
  /** 下一个阶段任务 */
  unitName: string
  /** 你的角色 */
  myRole: string
  /** 你的动作 */
  myAction: string
  /** 信号说明（如「木鱼二下」） */
  signal: string
  /** 长按提示 */
  hint: string
}

export function alarmView(
  event: UnitEvent,
  at: number,
): AlarmView {
  return {
    clock: formatStamp(at),
    unitName: event.unit.name,
    myRole: event.role,
    myAction: event.action,
    signal: event.startSignal.label ?? event.startSignal.audio ?? '',
    hint: '长按停止',
  }
}

// ─────────────────────────────────────────────────────────────
// 「日程」界面
// ─────────────────────────────────────────────────────────────

export interface ScheduleRow {
  id: string
  clock: string
  scent: string
  unitName: string
  role: string
  /** 是否为当前 */
  current: boolean
  /** 已被压缩 */
  compressed: boolean
}

export interface ScheduleView {
  /** 标题：如「三七 · 第 2 日」 */
  title: string
  rows: ScheduleRow[]
  /** 可切换的日期标签 */
  days: number[]
  currentDay: number
}

export function scheduleView(
  plan: SessionPlan,
  session: Session,
  dayIndex: number,
): ScheduleView {
  const rows = plan.events
    .filter((e) => e.dayIndex === dayIndex)
    .map((e) => ({
      id: e.id,
      clock: formatStamp(e.start),
      scent: e.scent,
      unitName: e.unit.name,
      role: e.role,
      current: e.id === plan.events[session.cursor.unitIndex]?.id,
      compressed: e.compressed,
    }))

  const days = [...new Set(plan.events.map((e) => e.dayIndex))].sort()

  return {
    title: `三七 · 第 ${dayIndex} 日`,
    rows,
    days,
    currentDay: dayIndex,
  }
}

// ─────────────────────────────────────────────────────────────
// 「仪轨库」界面
// ─────────────────────────────────────────────────────────────

export interface LibraryRow {
  id: string
  name: string
  category: string
  categoryName: string
  tags: string[]
  /** 是否有 lay 变体 */
  hasLay: boolean
  /** 是否寺院锁定 */
  locked: boolean
}

export function libraryView(
  units: Array<{
    id: string; name: string; category: string; tags: string[];
    variants: Record<string, unknown>; locked: boolean
  }>,
  categoryNames: Record<string, string>,
  query: string,
): LibraryRow[] {
  const q = query.trim()
  return units
    .filter((u) => {
      if (!q) return true
      return (
        u.name.includes(q) ||
        u.id.toLowerCase().includes(q.toLowerCase()) ||
        u.tags.some((t) => t.includes(q))
      )
    })
    .map((u) => ({
      id: u.id,
      name: u.name,
      category: u.category,
      categoryName: categoryNames[u.category] ?? u.category,
      tags: u.tags,
      hasLay: Boolean(u.variants.lay),
      locked: u.locked,
    }))
}

// ─────────────────────────────────────────────────────────────
// 「档案」界面（静默结算）
// ─────────────────────────────────────────────────────────────

export interface ArchiveView {
  /** 用时（分钟） */
  minutes: number
  /** 完成单元数 */
  done: number
  /** 略过单元数 */
  skipped: number
  /** 静坐分钟 */
  sitMinutes: number
  /** 行香分钟 */
  walkMinutes: number
  /** 磬钟次数 */
  bells: number
}

export function archiveView(session: Session): ArchiveView {
  const end = session.endedAt ?? session.startedAt
  return {
    minutes: Math.max(0, Math.round((end - session.startedAt) / 60000)),
    done: session.completedUnits.length,
    skipped: session.skippedUnits.length,
    sitMinutes: session.stats.sitMinutes,
    walkMinutes: session.stats.walkMinutes,
    bells: session.stats.bellCount,
  }
}

// ─────────────────────────────────────────────────────────────
// 旁白派发
// ─────────────────────────────────────────────────────────────

/**
 * 当前应当播报的旁白。
 * 只在单元边界播报一次，不在每个 tick 重复。
 */
export function dueNarrations(
  plan: SessionPlan,
  session: Session,
  now: number,
): Array<{ text: string; speaker: RoleId }> {
  const idx = session.cursor.unitIndex
  const ev = plan.events[idx]
  if (!ev) return []

  // 只在单元刚开始的 2 秒窗口内播报
  const into = now - ev.start
  if (into < 0 || into > 2000) return []

  const out: Array<{ text: string; speaker: RoleId }> = []
  for (const n of narrate(ev)) {
    out.push({ text: n.text, speaker: n.speaker })
  }
  const next = plan.events[idx + 1]
  for (const n of narrateTransition(ev, next)) {
    out.push({ text: n.text, speaker: n.speaker })
  }
  return out
}
