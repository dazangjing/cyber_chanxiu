/**
 * 分析页（Web 端）
 *
 * 汇总历史与手记的计数、均值与分布——只陈述现象，不作比较、不下评价
 * （同 ADR-006 的静默原则）。
 */
import {
  analysisView, ANALYSIS_DIM_STATES,
} from '../../../packages/ui/src/analysis.ts'
import type { HistoryEntry, ZenNote } from '../../../packages/core/src/index.ts'

export interface AnalysisViewContext {
  /** 历史条目 */
  history: HistoryEntry[]
  /** 手记（按会话 id 索引） */
  notes: Record<string, ZenNote>
  /** HTML 转义 */
  esc: (s: string) => string
}

export function renderAnalysisPage(ctx: AnalysisViewContext): string {
  const v = analysisView(ctx.history, ctx.notes)
  const { esc } = ctx

  const stats = v.overview
    .map((s) => `<div class="stat"><div class="n">${esc(s.value)}</div><div class="l">${esc(s.label)}</div></div>`)
    .join('')

  const grades = v.grades
    .map((g) => `<div class="stat"><div class="n">${g.count}</div><div class="l">${g.grade}等</div></div>`)
    .join('')

  const maxRating = Math.max(1, ...v.ratings.map((r) => r.count))
  const ratingRows = v.ratings
    .map(
      (r) => `<div class="an-row">
        <span class="an-num">${r.rating}</span>
        <span class="an-label">${esc(r.label)}</span>
        <span class="an-bar"><span class="an-bar-fill" style="width:${((r.count / maxRating) * 100).toFixed(0)}%"></span></span>
        <span class="an-count">${r.count}</span>
      </div>`,
    )
    .join('')

  const dimHead =
    `<div class="dim-h"></div>` +
    ANALYSIS_DIM_STATES.map((s) => `<div class="dim-h">${s}</div>`).join('')
  const dimRows = v.dimensions
    .map((d) => {
      const cells = ANALYSIS_DIM_STATES
        .map((s) => {
          const c = d.counts[s] ?? 0
          return `<div class="dim-cell${c === 0 ? ' zero' : ''}">${c}</div>`
        })
        .join('')
      return `<div class="dim-name">${esc(d.label)}</div>${cells}`
    })
    .join('')

  return `
    <div class="sec-title">分析</div>
    <div class="setup-note">汇总计数与均值，只陈述现象，不作比较、不下评价。</div>
    ${v.available ? '' : `<div class="sec-sub">全貌</div><div class="setup-note">${esc(v.hint)}</div>`}
    <div class="sec-sub">总览</div>
    <div class="archive-grid">${stats}</div>
    <div class="sec-sub">等第</div>
    <div class="archive-grid">${grades}</div>
    <div class="sec-sub">自评</div>
    <div class="an-list">${ratingRows}</div>
    ${v.dimensions.length ? `
    <div class="sec-sub">维度状态</div>
    <div class="dim-grid">${dimHead}${dimRows}</div>` : ''}
    <div class="setup-note">手记 ${v.notesCount} 条，与系统评估并列，互不折算。</div>`
}
