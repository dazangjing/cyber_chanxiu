/**
 * 编排引擎
 *
 * 对应设计文档 §7。职责：
 *   1. 展开单元        2. 应用堂规 override     3. 计算绝对时间
 *   4. 压缩（家庭）    5. 冲突检测与降级          6. 生成闹钟
 *   7. 标注熄屏信息
 *
 * 纯函数：不碰 DOM、不读时钟（时间由 input.epoch 与 start 决定）。
 */
import type {
  AlarmSpec, DayPlan, Level, RoleId, ScheduleInput, SegmentPlan,
  SessionPlan, Signal, TimeWindow, UnitEvent, VariantName, RitualUnit,
} from './types.ts'
import { getUnit, resolveVariant, LIBRARY_VERSION } from './units/index.ts'

// ─────────────────────────────────────────────────────────────
// 工具
// ─────────────────────────────────────────────────────────────

/** 秒 -> 当日时刻字符串（HH:MM） */
export function formatClock(seconds: number): string {
  const s = ((seconds % 86400) + 86400) % 86400
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 毫秒时间戳 -> HH:MM */
export function formatStamp(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 时段是否落在可用窗口内 */
export function withinAvailability(
  start: number,
  end: number,
  windows?: TimeWindow[],
): boolean {
  if (!windows || windows.length === 0) return true
  for (const w of windows) {
    if (start >= w.start && end <= w.end) return true
  }
  return false
}

/** 在可用窗口内寻找下一个可容纳的起点 */
export function nextAvailableStart(
  from: number,
  duration: number,
  windows?: TimeWindow[],
): number {
  if (!windows || windows.length === 0) return from
  const sorted = [...windows].sort((a, b) => a.start - b.start)
  for (const w of sorted) {
    if (from + duration <= w.end && from >= w.start) return from
    if (from < w.start) return w.start
  }
  return from
}

/** 单元在指定变体下的实际时长 */
/**
 * 单元在指定变体与压缩率下的实际时长。
 * 与主循环使用同一套压缩系数（静/动区分），保证一致。
 */
export function effectiveDuration(
  unit: RitualUnit,
  variant: VariantName,
  compression: number,
): number {
  const resolved = resolveVariant(unit, variant)
  const base = resolved.duration.nominal
  if (!unit.compressible || compression <= 0) return base
  const f = compressionFactor(unit)
  const floor = resolved.duration.min
  return Math.max(floor, Math.round(base * (1 - compression * f)))
}

// ─────────────────────────────────────────────────────────────
// 展开
// ─────────────────────────────────────────────────────────────

interface ExpandedEvent {
  unit: RitualUnit
  variant: VariantName
  role: RoleId
  action: string
  scent: string
  dayIndex: number
  /** 相对该支香起点的偏移；未指定则按 seqInScent 接续 */
  offset?: number
  /** 该支香自身的起点（当日秒数） */
  scentStart: number
  /** 该支香内的序号 */
  seqInScent: number
  /** 显式时长覆盖 */
  durationOverride?: number
}

/** 找到单元在日程中的角色承担者 */
function roleFor(unit: RitualUnit, input: ScheduleInput): { role: RoleId; action: string } {
  const map = input.profile.roleMap
  const preferred = unit.roles[0]
  const role = map[preferred?.role ?? '众'] ?? preferred?.role ?? '众'
  const action =
    unit.roles.find((r) => r.role === role)?.action ?? preferred?.action ?? ''
  return { role, action }
}

/** 把 DayPlan 展开成线性事件 */
export function expandUnits(input: ScheduleInput): ExpandedEvent[] {
  const out: ExpandedEvent[] = []

  for (const day of input.dayPlans) {
    for (const scent of day.scents) {
      scent.segments.forEach((seg, i) => {
        const u = getUnit(seg.unitId)
        if (!u) return
        const { role, action } = roleFor(u, input)
        out.push({
          unit: u,
          variant: seg.variant ?? 'monastic',
          role,
          action,
          scent: scent.name,
          dayIndex: day.dayIndex,
          // offset 相对「该支香自身的起点」；未指定时按顺序接续
          offset: seg.offset ?? undefined,
          scentStart: scent.start,
          seqInScent: i,
          durationOverride: seg.duration,
        })
      })
    }
    for (const meal of day.meals) {
      const u = getUnit('LIF.MEAL')
      if (!u) continue
      const { role, action } = roleFor(u, input)
      out.push({
        unit: u,
        variant: 'monastic',
        role,
        action,
        scent: meal.name,
        dayIndex: day.dayIndex,
        offset: undefined,
        scentStart: meal.start,
        seqInScent: 0,
        durationOverride: meal.length,
      })
    }
  }

  return out
}

function firstStartOf(day: DayPlan): number {
  const starts = day.scents.map((s) => s.start)
  return starts.length ? Math.min(...starts) : 0
}

/**
 * 构造「某日 00:00」的时间戳（本地时区）。
 * 排程内部把「当日秒数」加在这个基准上，得到正确的本地时刻。
 */
export function localMidnight(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).getTime()
}

/** 从时间戳取出本地「当日秒数」 */
export function secondsOfDay(ms: number): number {
  const d = new Date(ms)
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()
}

// ─────────────────────────────────────────────────────────────
// 应用堂规
// ─────────────────────────────────────────────────────────────

export function applyOverrides(
  events: ExpandedEvent[],
  input: ScheduleInput,
): { events: ExpandedEvent[]; notices: string[] } {
  const notices: string[] = []
  const byTarget = new Map(input.profile.overrides.map((o) => [o.target, o]))

  const out: ExpandedEvent[] = []
  for (const ev of events) {
    const ov = byTarget.get(ev.unit.id)

    if (ov?.replaceWith) {
      const replacement = getUnit(ov.replaceWith)
      if (replacement) {
        const { role, action } = roleFor(replacement, input)
        out.push({ ...ev, unit: replacement, role, action })
        continue
      }
    }

    if (ov?.enabled === false) continue

    let variant = ev.variant
    if (ov?.variant) variant = ov.variant

    // 该单元的变体若未显式指定，则取堂规建议
    if (variant === 'monastic' && ov?.variant) variant = ov.variant

    const durationOverride =
      ov?.duration?.nominal ?? ev.durationOverride

    out.push({ ...ev, variant, durationOverride })
  }

  return { events: out, notices }
}

// ─────────────────────────────────────────────────────────────
// 压缩
// ─────────────────────────────────────────────────────────────

/**
 * 只压静不压动：坐香（静）可压到 40%，行香（动）可压到 60%。
 * 起止单元永不压缩。
 */
export function compressionFactor(unit: RitualUnit): number {
  if (!unit.compressible) return 0
  const isStatic = unit.tags.includes('坐') || unit.tags.includes('坐禅')
  return isStatic ? 0.6 : 0.4
}

// ─────────────────────────────────────────────────────────────
// 降级
// ─────────────────────────────────────────────────────────────

/** 支香骨架的最小单元集合 */
const SCENT_SKELETON = [
  'RSE.CALL_START',
  'RIT.WALK_CIRCLE',
  'LIF.SIT_ZAZEN',
  'RSE.STOP_SILENCE',
]

/**
 * 当可用时段装不下全部支香时，精简到骨架。
 * 返回被移除的支香名列表。
 */
export function degradeScents(
  day: DayPlan,
  keptCount: number,
): string[] {
  if (day.scents.length <= keptCount) return []
  // 保留首尾与均匀取样，避免只剩开头的支香
  const n = day.scents.length
  const keep = new Set<number>()
  for (let i = 0; i < keptCount; i++) {
    keep.add(Math.round((i * (n - 1)) / Math.max(1, keptCount - 1)))
  }
  const removed: string[] = []
  day.scents.forEach((s, i) => {
    if (!keep.has(i)) removed.push(s.name)
  })
  return removed
}

// ─────────────────────────────────────────────────────────────
// 主流程
// ─────────────────────────────────────────────────────────────

export interface ScheduleOptions {
  /** 强制精简到每日几支香 */
  maxScentsPerDay?: number
}

export function schedule(
  input: ScheduleInput,
  options: ScheduleOptions = {},
): SessionPlan {
  const notices: string[] = []

  // --- 1~2 展开 + 应用堂规 ---
  const expanded = expandUnits(input)
  const { events: overridden } = applyOverrides(expanded, input)

  // --- 3~5 计算绝对时间 ---
  const maxCompression = Math.min(
    input.compression,
    input.profile.defaults.compressionAllowed,
  )

  const events: UnitEvent[] = []
  let seq = 0

  const days = [...input.dayPlans].sort((a, b) => a.dayIndex - b.dayIndex)

  for (const day of days) {
    const dayStart = firstStartOf(day)
    // epoch 为「当日 00:00」的时间戳；此处以本地时区推进到「当日 + dayIndex-1 日」
    const dayEpoch = input.epoch + (day.dayIndex - 1) * 86400000

    // 该日的支香（可能被降级精简）
    let scents = day.scents
    if (options.maxScentsPerDay && scents.length > options.maxScentsPerDay) {
      const removed = degradeScents(day, options.maxScentsPerDay)
      const keepSet = new Set(
        day.scents.filter((s) => !removed.includes(s.name)).map((s) => s.name),
      )
      scents = day.scents.filter((s) => keepSet.has(s.name))
      notices.push(
        `按你的时段，${day.dayIndex === 1 ? '第' + day.dayIndex : '第' + day.dayIndex}日已精简为 ${scents.length} 支香`,
      )
    }

    const scentNames = new Set(scents.map((s) => s.name))

    // 当日事件：先按支香起点排序，支香内按 seqInScent 排序
    const dayEvents = overridden
      .filter((e) => e.dayIndex === day.dayIndex)
      .filter((e) => scentNames.has(e.scent) || e.scent.includes('斋'))
      .sort((a, b) => {
        if (a.scentStart !== b.scentStart) return a.scentStart - b.scentStart
        return a.seqInScent - b.seqInScent
      })

    // 每个支香内部的接续游标
    const scentCursor = new Map<string, number>()

    for (const ev of dayEvents) {
      const resolved = resolveVariant(ev.unit, ev.variant)

      // 起点：显式 offset 相对支香起点；否则接续支香内前一个单元
      const cursor = scentCursor.get(ev.scent)
      const startSec =
        ev.offset !== undefined
          ? ev.scentStart + ev.offset
          : cursor !== undefined
            ? cursor
            : ev.scentStart

      // 压缩
      const nominal = ev.durationOverride ?? resolved.duration.nominal
      let duration = nominal
      let compressed = false
      if (maxCompression > 0 && ev.unit.compressible && !ev.durationOverride) {
        const f = compressionFactor(ev.unit)
        const floor = resolved.duration.min
        const scaled = Math.round(nominal * (1 - maxCompression * f))
        if (scaled < nominal) {
          duration = Math.max(floor, scaled)
          compressed = true
        }
      }

      // 可用时段约束
      let finalStart = startSec
      if (input.availability && input.availability.length > 0) {
        const endSec = startSec + duration
        if (!withinAvailability(startSec, endSec, input.availability)) {
          finalStart = nextAvailableStart(startSec, duration, input.availability)
        }
      }

      scentCursor.set(ev.scent, finalStart + duration)

      const startMs = dayEpoch + finalStart * 1000
      const endMs = startMs + duration * 1000

      const roleAction = resolved.roles.find((r) => r.role === ev.role)
        ?? resolved.roles[0]

      events.push({
        id: `d${day.dayIndex}-${String(seq++).padStart(3, '0')}`,
        unitId: ev.unit.id,
        unit: ev.unit,
        variant: ev.variant,
        start: startMs,
        end: endMs,
        duration,
        role: ev.role,
        action: roleAction?.action ?? ev.action,
        startSignal: resolved.signals.start,
        endSignal: resolved.signals.end,
        compressed,
        scent: ev.scent,
        dayIndex: day.dayIndex,
      })
    }
  }

  events.sort((a, b) => a.start - b.start)
  // 排序后重编 id，保证单调
  events.forEach((e, i) => { e.id = `e${String(i).padStart(4, '0')}` })

  // --- 6 生成闹钟 ---
  const alarms = buildAlarms(events, input.profile.defaults.preAlarmSeconds)

  return {
    id: `plan-${input.epoch}`,
    profileId: input.profile.id,
    libraryVersion: LIBRARY_VERSION,
    days: input.days,
    events,
    alarms,
    notices: dedupe(notices),
  }
}

function dedupe(list: string[]): string[] {
  return [...new Set(list)]
}

/**
 * 生成闹钟。
 * 每个单元三条：预备（T-3min，弱）、开始（法器音）、结束（归位音）。
 * 相邻且间隔 < 10s 的同强度闹钟合并，避免连续轰炸。
 */
export function buildAlarms(
  events: UnitEvent[],
  preAlarmSeconds: number,
): AlarmSpec[] {
  const out: AlarmSpec[] = []

  for (const e of events) {
    if (preAlarmSeconds > 0 && e.start - preAlarmSeconds * 1000 > 0) {
      out.push({
        id: `${e.id}-pre`,
        at: e.start - preAlarmSeconds * 1000,
        level: 'soft',
        audio: undefined,
        vibration: 60,
        utterance: undefined,
        unitId: e.id,
        kind: 'pre',
      })
    }

    out.push({
      id: `${e.id}-start`,
      at: e.start,
      level: levelFor(e.startSignal, e),
      audio: e.startSignal.audio,
      vibration: e.startSignal.vibration,
      utterance: e.startSignal.utterance,
      unitId: e.id,
      kind: 'start',
    })

    out.push({
      id: `${e.id}-end`,
      at: e.end,
      level: levelFor(e.endSignal, e),
      audio: e.endSignal.audio,
      vibration: e.endSignal.vibration,
      utterance: e.endSignal.utterance,
      unitId: e.id,
      kind: 'end',
    })
  }

  // 合并：同 unitId 同 kind 的保留；不同事件间隔 < 8s 的同 level 合并为一条
  const merged: AlarmSpec[] = []
  for (const a of out.sort((x, y) => x.at - y.at)) {
    const prev = merged[merged.length - 1]
    if (
      prev &&
      prev.kind === a.kind &&
      prev.level === a.level &&
      a.at - prev.at < 8000
    ) {
      merged[merged.length - 1] = prev
      continue
    }
    merged.push(a)
  }

  return merged
}

/** 重要节点（开静、开示、警策）用 attn 强度 */
function levelFor(signal: Signal, e: UnitEvent): Level {
  if (signal.audio === 'qing') return 'attn'
  if (e.unit.tags.includes('开示')) return 'attn'
  return 'normal'
}

// ─────────────────────────────────────────────────────────────
// 便捷构造
// ─────────────────────────────────────────────────────────────

/** 构造标准一日禅的 DayPlan */
export function standardDay(
  dayIndex: number,
  scents: Array<{ name: string; start: number; segments: SegmentPlan[] }>,
): DayPlan {
  return {
    dayIndex,
    scents: scents.map((s) => ({
      name: s.name,
      start: s.start,
      length: 0,
      segments: s.segments,
      isResolve: false,
    })),
    openings: [],
    meals: [],
  }
}

export { SCENT_SKELETON }
