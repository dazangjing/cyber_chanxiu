/**
 * 仪轨详情与一日作息的界面派生（纯函数）
 */
import type { RitualUnit, RitualStep, RitualWhy } from '../../core/src/types.ts'
import {
  ZEN7_DAY, dailyItems, type DailySchedule,
} from '../../core/src/daily.ts'
import { UNIT_FIGURES } from '../../core/src/units/figures.ts'

// ─────────────────────────────────────────────────────────────
// 仪轨详情
// ─────────────────────────────────────────────────────────────

export interface RitualDetailView {
  id: string
  name: string
  category: string
  chapter: string
  /** 一句话提要 */
  gist: string
  /** 原书出处 */
  source: string
  /** 标准时长文案 */
  duration: string
  /** 动作细节（全部） */
  steps: RitualStep[]
  /** 预览用的前两条 */
  preview: RitualStep[]
  /** 是否还有更多 */
  hasMore: boolean
  /** 原书图号 */
  figure: string
  /** 图注 */
  caption: string
  /** 角色与动作 */
  roles: Array<{ role: string; action: string; utterance?: string }>
  /** 为何如此：这一动作的动因、目的与效果 */
  why?: RitualWhy
}

/** 动作细节默认显示几条 */
export const PREVIEW_STEPS = 2

export function ritualDetailView(
  unit: RitualUnit,
  categoryNames: Record<string, string>,
  expanded: boolean,
): RitualDetailView {
  const steps = unit.steps ?? []
  const fig = UNIT_FIGURES[unit.id]
  return {
    id: unit.id,
    name: unit.name,
    category: categoryNames[unit.category] ?? unit.category,
    chapter: unit.chapter,
    gist: unit.gist ?? '',
    source: unit.source.book + (unit.source.quote ? `「${unit.source.quote}」` : ''),
    duration: durationLabel(unit.duration.nominal),
    steps,
    preview: expanded ? steps : steps.slice(0, PREVIEW_STEPS),
    hasMore: steps.length > PREVIEW_STEPS,
    figure: fig?.figure ?? '',
    caption: fig?.caption ?? '',
    roles: unit.roles.map((r) => ({
      role: r.role,
      action: r.action,
      utterance: r.utterance,
    })),
    why: unit.why,
  }
}

/** 秒 → 「1 小时 30 分」 */
export function durationLabel(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.round((sec % 3600) / 60)
  if (h === 0) return `${m} 分`
  if (m === 0) return `${h} 小时`
  return `${h} 小时 ${m} 分`
}

// ─────────────────────────────────────────────────────────────
// 一日作息
// ─────────────────────────────────────────────────────────────

export interface DailyRow {
  id: string
  name: string
  kind: 'scent' | 'meal' | 'tea' | 'rest' | 'sleep' | 'work' | 'rite'
  /** 是支香 */
  isScent: boolean
  /** 时刻文案 */
  time: string
  /** 时长文案 */
  duration: string
  /** 备注 */
  note: string
  /** 香：行香圈数与起字数 */
  detail: string
}

export interface DailyView {
  name: string
  source: string
  rows: DailyRow[]
  /** 总时长文案 */
  total: string
  /** 支香数 */
  scentCount: number
}

/** 一日作息的界面派生 */
export function dailyView(day: DailySchedule = ZEN7_DAY): DailyView {
  const rows: DailyRow[] = dailyItems(day).map((i) => {
    const scent = day.scents.find((s) => s.id === i.id)
    const task = day.tasks.find((t) => t.id === i.id)
    return {
      id: i.id,
      name: i.name,
      kind: i.kind as DailyRow['kind'],
      isScent: Boolean(scent),
      time: `${clock(i.start)} – ${clock(i.start + i.duration)}`,
      duration: durationLabel(i.duration),
      note: i.note,
      detail: scent ? `${scent.circles} 圈 · ${scent.chants} 起字` : (task?.note ?? ''),
    }
  })
  const total = rows.reduce((s, r) => {
    const it = dailyItems(day).find((x) => x.id === r.id)!
    return s + it.duration
  }, 0)
  return {
    name: day.name,
    source: day.source,
    rows,
    total: durationLabel(total),
    scentCount: day.scents.length,
  }
}

/** 秒 → HH:MM */
export function clock(sec: number): string {
  const h = Math.floor(sec / 3600) % 24
  const m = Math.floor((sec % 3600) / 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
