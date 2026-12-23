/**
 * 禅修历史
 *
 * 对应 ADR-006：静默记录，只写档案页，不推送、不比较。
 *
 * 存储是抽象的（`StorageAdapter`），core 不碰 localStorage。
 */
import type {
  Assessment, AssessmentMetrics, HistoryEntry, Session, SessionPlan,
} from './types.ts'
import { assess } from './assessment.ts'
import type { StorageAdapter } from './types.ts'

export const HISTORY_KEY = 'chanxiu.history'

/** 保留的最大条数（超出后丢弃最旧的） */
export const HISTORY_LIMIT = 500

export interface HistoryStore {
  list(): HistoryEntry[]
  append(entry: HistoryEntry): HistoryEntry[]
  clear(): void
  /** 距上次记录之后是否有新的会话（用于提示，但不主动推送） */
  hasNewer(latestSessionId: string): boolean
}

/** 由会话与计划生成一条历史条目 */
export function entryFrom(
  plan: SessionPlan,
  session: Session,
  assessment?: Assessment,
): HistoryEntry {
  const a = assessment ?? assess(plan, session, session.endedAt ?? Date.now())
  const end = session.endedAt ?? session.startedAt
  const scents = new Set(plan.events.map((e) => e.scent)).size
  return {
    id: session.id,
    startedAt: session.startedAt,
    endedAt: end,
    minutes: Math.max(0, Math.round((end - session.startedAt) / 60000)),
    scents,
    unitsDone: session.completedUnits.length,
    unitsSkipped: session.skippedUnits.length,
    assessment: a,
  }
}

/** 基于 StorageAdapter 的实现 */
export function createHistoryStore(storage: StorageAdapter): HistoryStore {
  const read = async (): Promise<HistoryEntry[]> => {
    const raw = await storage.get<HistoryEntry[]>(HISTORY_KEY)
    if (!raw || !Array.isArray(raw)) return []
    return raw.filter((e) => e && e.id && e.assessment)
  }

  const write = async (list: HistoryEntry[]): Promise<void> => {
    const trimmed = list.slice(-HISTORY_LIMIT)
    await storage.set(HISTORY_KEY, trimmed)
  }

  return {
    async list() {
      const l = await read()
      // 按开始时间倒序（最近在前）
      return [...l].sort((a, b) => b.startedAt - a.startedAt)
    },

    async append(entry) {
      const l = await read()
      // 同 id 覆盖（重开一次会话不应产生两条）
      const filtered = l.filter((e) => e.id !== entry.id)
      filtered.push(entry)
      await write(filtered)
      return filtered
    },

    async clear() {
      await storage.remove(HISTORY_KEY)
    },

    async hasNewer(latestSessionId) {
      const l = await read()
      return l.some((e) => e.id !== latestSessionId && e.startedAt > 0)
    },
  }
}

// ─────────────────────────────────────────────────────────────
// 趋势
// ─────────────────────────────────────────────────────────────

export interface TrendPoint {
  /** 序号（0 起），用于横轴 */
  index: number
  /** 该次禅修的标识 */
  id: string
  /** 日期（YYYY-MM-DD） */
  date: string
  /** 时间（HH:MM） */
  time: string
  /** 综合指数 */
  index_: number
  /** 完成率 */
  completion: number
  /** 静坐分钟 */
  sitMinutes: number
  /** 行香分钟 */
  walkMinutes: number
  /** 警策次数 */
  warnings: number
  /** 中断次数 */
  interruptions: number
  /** 等第 */
  grade: string
}

/**
 * 生成趋势序列。
 *
 * 只看自己，不与他人比较。少于 3 次时不构成趋势。
 */
export function buildTrend(entries: HistoryEntry[]): TrendPoint[] {
  // 按时间正序（早 -> 晚）
  const sorted = [...entries].sort((a, b) => a.startedAt - b.startedAt)
  return sorted.map((e, i) => {
    const d = new Date(e.startedAt)
    const m = e.assessment.metrics
    return {
      index: i,
      id: e.id,
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      index_: m.index,
      completion: m.completion,
      sitMinutes: m.sitMinutes,
      walkMinutes: m.walkMinutes,
      warnings: m.warnings,
      interruptions: m.interruptions,
      grade: e.assessment.grade,
    }
  })
}

/** 构成趋势所需的最少记录数 */
export const TREND_MIN = 3

export function hasTrend(points: TrendPoint[]): boolean {
  return points.length >= TREND_MIN
}

/** 趋势的统计摘要（只陈述现象，不评价） */
export interface TrendSummary {
  /** 记录数 */
  count: number
  /** 指数的区间 */
  indexMin: number
  indexMax: number
  /** 指数的均值 */
  indexAvg: number
  /** 静坐总分钟 */
  sitTotal: number
  /** 警策总数 */
  warningsTotal: number
  /** 中断总数 */
  interruptionsTotal: number
}

export function summarizeTrend(points: TrendPoint[]): TrendSummary {
  if (points.length === 0) {
    return {
      count: 0, indexMin: 0, indexMax: 0, indexAvg: 0,
      sitTotal: 0, warningsTotal: 0, interruptionsTotal: 0,
    }
  }
  const idx = points.map((p) => p.index_)
  return {
    count: points.length,
    indexMin: Math.min(...idx),
    indexMax: Math.max(...idx),
    indexAvg: Math.round(idx.reduce((a, b) => a + b, 0) / idx.length),
    sitTotal: points.reduce((s, p) => s + p.sitMinutes, 0),
    warningsTotal: points.reduce((s, p) => s + p.warnings, 0),
    interruptionsTotal: points.reduce((s, p) => s + p.interruptions, 0),
  }
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** 取出某次禅修的评估明细 */
export function assessmentOf(
  entries: HistoryEntry[],
  id: string,
): Assessment | undefined {
  return entries.find((e) => e.id === id)?.assessment
}

/** 指标序列（用于画单一曲线） */
export function metricSeries(
  points: TrendPoint[],
  key: keyof Pick<TrendPoint, 'index_' | 'completion' | 'sitMinutes' | 'walkMinutes' | 'warnings' | 'interruptions'>,
): number[] {
  return points.map((p) => p[key] as number)
}

export type { AssessmentMetrics }
