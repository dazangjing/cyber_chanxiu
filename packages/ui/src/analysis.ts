/**
 * 分析视图：对历史与手记的纯汇总。
 * 只陈述计数与均值，不下评价、不作比较（同 ADR-006 的静默原则）。
 */
import type {
  DimensionState, Grade, HistoryEntry, SelfRating, ZenNote,
} from '../../core/src/types.ts'
import { RATING_LABELS, isNoteEmpty } from '../../core/src/notes.ts'

const DIM_STATES: DimensionState[] = ['安', '略', '昏', '缺', '乱']
const GRADES: Grade[] = ['上', '中', '下', '未']

/** 维度状态列（渲染表头用） */
export const ANALYSIS_DIM_STATES = DIM_STATES

export interface AnalysisOverviewItem {
  label: string
  value: string
}

export interface AnalysisGradeCount {
  grade: Grade
  count: number
}

export interface AnalysisRatingCount {
  rating: SelfRating
  label: string
  count: number
}

export interface AnalysisDimensionCount {
  key: string
  label: string
  counts: Partial<Record<DimensionState, number>>
}

export interface AnalysisView {
  /** 是否够看出全貌（与趋势同门槛：三次以上） */
  available: boolean
  hint: string
  overview: AnalysisOverviewItem[]
  grades: AnalysisGradeCount[]
  ratings: AnalysisRatingCount[]
  dimensions: AnalysisDimensionCount[]
  /** 有内容的手记条数 */
  notesCount: number
}

export function analysisView(
  entries: HistoryEntry[],
  notes: Record<string, ZenNote>,
): AnalysisView {
  const list = [...entries].sort((a, b) => a.startedAt - b.startedAt)
  const available = list.length >= 3

  const totalMinutes = list.reduce((s, e) => s + e.minutes, 0)
  const avgMinutes = list.length
    ? Math.round(totalMinutes / list.length)
    : 0
  const avgCompletion = list.length
    ? Math.round(
        (list.reduce((s, e) => s + e.assessment.metrics.completion, 0) / list.length) * 100,
      )
    : 0

  const overview: AnalysisOverviewItem[] = [
    { label: '回次', value: `${list.length} 回` },
    { label: '累计', value: `${totalMinutes} 分` },
    { label: '单次平均', value: `${avgMinutes} 分` },
    { label: '平均完成率', value: `${avgCompletion}%` },
  ]

  const grades: AnalysisGradeCount[] = GRADES.map((g) => ({
    grade: g,
    count: list.filter((e) => e.assessment.grade === g).length,
  }))

  const noteList = Object.values(notes).filter((n) => !isNoteEmpty(n))
  const ratings: AnalysisRatingCount[] = ([1, 2, 3, 4, 5] as SelfRating[]).map((r) => ({
    rating: r,
    label: RATING_LABELS[r].replace(/^\s*[一二三四五]\s*/, ''),
    count: noteList.filter((n) => n.selfRating === r).length,
  }))

  // 维度按首次出现顺序聚合各状态计数
  const dimOrder: Array<{ key: string; label: string }> = []
  const dimCounts = new Map<string, Partial<Record<DimensionState, number>>>()
  for (const e of list) {
    for (const d of e.assessment.dimensions) {
      if (!dimCounts.has(d.key)) {
        dimOrder.push({ key: d.key, label: d.label })
        dimCounts.set(d.key, {})
      }
      const c = dimCounts.get(d.key)!
      c[d.state] = (c[d.state] ?? 0) + 1
    }
  }
  const dimensions: AnalysisDimensionCount[] = dimOrder.map((d) => ({
    key: d.key,
    label: d.label,
    counts: dimCounts.get(d.key) ?? {},
  }))

  return {
    available,
    hint: available ? '' : '至少需三次记录方见全貌',
    overview,
    grades,
    ratings,
    dimensions,
    notesCount: noteList.length,
  }
}
