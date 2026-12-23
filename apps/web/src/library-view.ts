/**
 * 仪轨库：列表 + 详情（动作细节 + 标准图）
 *
 * 详情默认只显示两行动作细节，点「更多」展开全部。
 */
import {
  ritualDetailView, PREVIEW_STEPS,
} from '../../../packages/ui/src/ritual.ts'
import { ALL_UNITS, CATEGORY_NAMES } from '../../../packages/core/src/index.ts'
import { libraryView } from '../../../packages/ui/src/screens.ts'
import type { RitualUnit } from '../../../packages/core/src/index.ts'
import { figureSvg, figurePoints } from './figure.ts'

export interface LibraryContext {
  /** 搜索词 */
  query: string
  /** 分类筛选（空 = 全部） */
  category: string
  /** 当前展开的仪轨 id */
  openUnitId: string | null
  /** 已展开全部动作细节的仪轨 id */
  expandedUnitId: string | null
}

export interface LibraryRow {
  id: string
  name: string
  categoryName: string
  tags: string
  hasLay: boolean
  locked: boolean
}

/** 仪轨库界面 */
export function renderLibraryPage(ctx: LibraryContext, esc: (s: string) => string): string {
  const rows = libraryView(
    ALL_UNITS.map((u) => ({
      id: u.id, name: u.name, category: u.category, tags: u.tags,
      variants: u.variants, locked: u.locked,
    })),
    CATEGORY_NAMES,
    ctx.query,
  ).filter((r) => !ctx.category || r.category === ctx.category)

  const cats = Object.entries(CATEGORY_NAMES)

  const list = rows.map((r) => {
    const unit = ALL_UNITS.find((u) => u.id === r.id)!
    const open = ctx.openUnitId === r.id
    const d = ritualDetailView(unit, CATEGORY_NAMES, open && ctx.expandedUnitId === r.id)
    const detail = open ? renderDetailBlock(d, esc) : ''
    return `
      <div class="lib-row-wrap">
        <button class="lib-row" data-unit="${esc(r.id)}">
          <span class="body">
            <div class="nm">${esc(r.name)}</div>
            <div class="meta">${esc(r.categoryName)} · ${esc(r.tags.join(' '))}</div>
          </span>
          ${r.hasLay ? '<span class="badge">家庭</span>' : ''}
          <span class="lib-arrow">${open ? '−' : '+'}</span>
        </button>
        ${detail}
      </div>`
  }).join('')

  return `
    <input class="lib-search" id="lib-q" placeholder="香板 / 木鱼 / 引磬 / 起香…" value="${esc(ctx.query)}">
    <div class="lib-cats">
      <button class="cat ${ctx.category === '' ? 'active' : ''}" data-cat="">全部</button>
      ${cats.map(([k, v]) => `<button class="cat ${ctx.category === k ? 'active' : ''}" data-cat="${k}">${esc(v)}</button>`).join('')}
    </div>
    ${list}`
}

/** 仪轨详情块 */
function renderDetailBlock(
  d: ReturnType<typeof ritualDetailView>,
  esc: (s: string) => string,
): string {
  // 没有动作细节的单元，仍要讲清「为何如此」——
  // 「为何」是这一条仪轨存在的理由，比动作清单更要紧。
  if (d.steps.length === 0 && !d.figure) {
    return `
      <div class="lib-detail">
        ${d.why ? renderWhy(d.why, esc) : ''}
        <div class="empty small">此仪轨暂无动作细节</div>
      </div>`
  }

  const fig = d.figure
    ? `<div class="fig-box">
        ${figureSvg(d.id)}
        <div class="fig-points">
          ${figurePoints(d.id).map((p) => `<span class="fp">${esc(p)}</span>`).join('')}
        </div>
        ${d.caption ? `<div class="fig-caption">${esc(d.caption)}</div>` : ''}
        ${d.figure ? `<div class="fig-src">原书 ${esc(d.figure)}</div>` : ''}
      </div>`
    : ''

  const steps = d.preview.map((s) => renderStep(s, esc)).join('')

  const more = d.hasMore
    ? `<button class="mini more" data-more="${esc(d.id)}">更多（共 ${d.steps.length} 条）</button>`
    : (d.steps.length > PREVIEW_STEPS
      ? `<button class="mini more" data-less="${esc(d.id)}">收起</button>`
      : '')

  const roles = d.roles.length
    ? `<div class="lib-roles">
        ${d.roles.map((r) => `<div class="role-line"><span class="k">${esc(r.role)}</span><span class="v">${esc(r.action)}</span></div>`).join('')}
      </div>`
    : ''

  return `
    <div class="lib-detail">
      ${fig}
      <div class="lib-meta">
        <span class="lm"><i>时长</i>${esc(d.duration)}</span>
        <span class="lm"><i>出处</i>${esc(d.source)}</span>
        <span class="lm"><i>卷次</i>${esc(d.chapter)}</span>
      </div>
      ${roles}
      ${d.why ? renderWhy(d.why, esc) : ''}
      ${steps ? `<div class="lib-steps">${steps}</div>` : ''}
      ${more}
    </div>`
}

/**
 * 「为何如此」区块。
 *
 * 三层依据要标出来——读者得知道这句是原文自陈、禅门通说，
 * 还是这个应用自己的解读。混着讲就成了似是而非的「祖师大意」。
 */
function renderWhy(
  w: { why: string; effect: string; basis: string; quote?: string },
  esc: (s: string) => string,
): string {
  const label = BASIS_LABEL[w.basis] ?? BASIS_LABEL.tradition
  const quote = w.quote
    ? `<div class="why-quote">「${esc(w.quote)}」</div>`
    : ''
  return `
    <div class="why-box">
      <div class="why-head">
        <span class="why-title">为何如此</span>
        <span class="why-basis basis-${esc(w.basis)}">${esc(label)}</span>
      </div>
      <div class="why-row"><span class="why-k">为何</span><span class="why-v">${esc(w.why)}</span></div>
      <div class="why-row"><span class="why-k">要达到</span><span class="why-v">${esc(w.effect)}</span></div>
      ${quote}
    </div>`
}

/** 依据标记 */
const BASIS_LABEL: Record<string, string> = {
  text: '原书自陈',
  tradition: '禅门通说',
  app: '今用解读',
}

/** 一条动作细节，附带「为何如此」 */
function renderStep(
  s: { text: string; source?: string; why?: { why: string; effect: string; basis: string; quote?: string } },
  esc: (s: string) => string,
): string {
  const w = s.why
    ? renderStepWhy(s.why, esc)
    : ''
  return `<div class="step"><span class="step-dot"></span><span class="step-text">${esc(s.text)}</span></div>${w}`
}

/** 步骤级的「为何如此」：比单元级更细，缩进去显示 */
function renderStepWhy(
  w: { why: string; effect: string; basis: string; quote?: string },
  esc: (s: string) => string,
): string {
  const label = BASIS_LABEL[w.basis] ?? BASIS_LABEL.tradition
  const quote = w.quote
    ? `<div class="why-quote">「${esc(w.quote)}」</div>`
    : ''
  return `
    <div class="step-why">
      <div class="sw-row"><span class="sw-k">为何</span><span class="sw-v">${esc(w.why)}</span></div>
      <div class="sw-row"><span class="sw-k">要达到</span><span class="sw-v">${esc(w.effect)}</span></div>
      <div class="sw-row sw-meta"><span class="why-basis basis-${esc(w.basis)}">${esc(label)}</span></div>
      ${quote}
    </div>`
}

/** 展开更多（点击后由 app 切换状态） */
export function stepsPreviewCount(): number {
  return PREVIEW_STEPS
}
