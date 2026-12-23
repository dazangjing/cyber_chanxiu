/**
 * 详情视图：自述与系统观测并列（Web 端）
 *
 * 详见 ADR-007：自评（自述）与系统评估（观测）性质不同，
 * 分区并列呈现，**不合成总分**。
 */
import { noteOf, type ZenNote } from '../../../packages/core/src/index.ts'
import { noteDetail } from '../../../packages/ui/src/notes.ts'
import { reviewPanel } from '../../../packages/ui/src/review.ts'
import type { HistoryEntry } from '../../../packages/core/src/index.ts'
import { getReview } from './review-domain.ts'

/** 等第与维度的颜色语义：一个颜色一个意思 */
function gradeClass(grade: string): string {
  if (grade === '上') return 'g-ok'
  if (grade === '中') return 'g-warn'
  if (grade === '下') return 'g-bad'
  return 'g-none'
}

function stateClass(state: string): string {
  if (state === '安') return 'g-ok'
  if (state === '略') return 'g-warn'
  if (state === '昏' || state === '乱') return 'g-bad'
  return 'g-none'
}

/** 系统评估详情（来自 ui/history 的 historyDetail） */
export interface SystemDetail {
  title: string
  grade: string
  gradeNote: string
  stats: Array<{ n: string; l: string }>
  dimensions: Array<{ label: string; state: string; detail: string }>
}

export interface DetailContext {
  /** 手记（按会话 id 索引） */
  notes: Record<string, ZenNote>
  /** HTML 转义 */
  esc: (s: string) => string
}

export function renderDetail(
  ctx: DetailContext,
  entry: HistoryEntry,
  detail: SystemDetail,
): string {
  const { esc } = ctx
  const note = noteOf({ notes: ctx.notes }, entry.id)
  const both = noteDetail(
    note,
    detail.grade,
    detail.gradeNote,
    detail.dimensions,
  )

  const selfBlock = both.self
    ? `<div class="report self">
        <div class="report-head">
          <span class="report-title">${esc(both.self.title)}</span>
          <span class="report-note">${esc(both.self.note)}</span>
        </div>
        ${both.self.fields
          .map(
            (f) => `<div class="rep-field">
              <div class="rep-label">${esc(f.label)}</div>
              <div class="rep-text">${esc(f.value)}</div>
            </div>`,
          )
          .join('')}
        ${both.self.rating
          ? `<div class="rep-field">
              <div class="rep-label">自评</div>
              <div class="rep-text">${both.self.rating.value}　${esc(both.self.rating.label)}</div>
            </div>`
          : ''}
        ${both.self.audio
          ? `<div class="rep-field">
              <div class="rep-label">录音</div>
              <div class="rep-text">${esc(both.self.audio.durationLabel)}</div>
              ${both.self.audio.hasTranscript
                ? `<div class="rep-quote">${esc(both.self.audio.transcriptLabel)}</div>`
                : '<div class="rep-quote dim">未转写</div>'}
            </div>`
          : ''}
      </div>`
    : ''

  // 师傅点评：与自述、系统观测并列的第三节
  const review = getReview(entry.id)
  const reviewBlock = review
    ? (() => {
        const v = reviewPanel(review)
        return `<div class="report review">
          <div class="report-head">
            <span class="report-title">师傅点评</span>
            <span class="report-note">${esc(v.figure.title)}　${esc(v.figure.identity)}</span>
          </div>
          <div class="notecap">${esc(v.reason)}</div>
          ${v.sections
            .map(
              (s) => `<div class="rep-field">
                <div class="rep-label">${esc(s.title)}</div>
                ${s.points.length === 0
                  ? `<div class="rep-text dim">${esc(s.empty)}</div>`
                  : s.points
                      .map(
                        (p) => `<div class="rep-text">
                          ${p.fact ? `${esc(p.fact)}　` : ''}${esc(p.gist)}
                          ${p.quote ? `<div class="rep-quote">${esc(p.quote)}<span class="rep-src">　${esc(p.source ?? '')}</span></div>` : ''}
                          ${p.action ? `<div class="rep-action">可行：${esc(p.action)}</div>` : ''}
                        </div>`,
                      )
                      .join('')}
              </div>`,
            )
            .join('')}
          ${v.gaps.map((g) => `<div class="notecap">${esc(g)}</div>`).join('')}
        </div>`
      })()
    : ''

  return `
    <div class="detail">
      <div class="detail-head">
        <span class="detail-title">${esc(detail.title)}</span>
        <span class="detail-grade ${gradeClass(detail.grade)}">${esc(detail.grade)}</span>
      </div>
      <div class="detail-note">${esc(detail.gradeNote)}</div>
      <div class="archive-grid">
        ${detail.stats
          .map((s) => `<div class="stat"><div class="n">${esc(s.n)}</div><div class="l">${esc(s.l)}</div></div>`)
          .join('')}
      </div>
      ${selfBlock}
      <div class="report system">
        <div class="report-head">
          <span class="report-title">${esc(both.system.title)}</span>
          <span class="report-note">${esc(both.system.note)}</span>
        </div>
        ${both.system.dimensions
          .map(
            (d) => `<div class="dim">
              <div class="dim-head"><span class="dim-label">${esc(d.label)}</span><span class="dim-state ${stateClass(d.state)}">${esc(d.state)}</span></div>
              <div class="dim-detail">${esc(d.detail)}</div>
            </div>`,
          )
          .join('')}
      </div>
      ${reviewBlock}
      <button class="ghost" id="btn-close-detail" style="margin-top:8px">返回列表</button>
    </div>`
}
