/**
 * 禅修计划页（Web 端）
 *
 * 日历式排程：
 *   - 顶部选模式（方便禅七 / 精进禅七 / 自定义），固定模式的日程直接套用
 *   - 每天的时段可改时间、改名、增删
 *   - 每个时段内挑「原子活动」（单元库条目），可增删、可上下移动
 *   - 需求输入框：写一句话，自动排一版，再微调
 */
import {
  PLAN_PRESETS, clock, dayOfSlot, lengthLabel, planView,
  type PlanPreset, type PlanSkeleton,
} from '../../../packages/ui/src/plan.ts'
import { dailyView } from '../../../packages/ui/src/ritual.ts'
import { ALL_UNITS, CATEGORY_NAMES } from '../../../packages/core/src/index.ts'
import type { RitualUnit } from '../../../packages/core/src/index.ts'

export interface PlanPageContext {
  /** 计划骨架 */
  skeleton: PlanSkeleton
  /** 当前模式 */
  preset: PlanPreset
  /** 需求输入框的内容 */
  request: string
  /** 最近一次自动编排的说明 */
  requestNote: string
  /** 正在展开的时段（选原子活动时用） */
  editingSlotId: string | null
  /** 活动选择器当前分类 */
  pickerCategory: string
}

export function renderPlan(ctx: PlanPageContext, esc: (s: string) => string): string {
  const v = planView(ctx.skeleton, ALL_UNITS)
  const daily = dailyView()

  const presets = PLAN_PRESETS.map(
    (p) => `<button class="opt ${ctx.preset === p.key ? 'active' : ''}" data-preset="${p.key}">
      ${esc(p.label)}
    </button>`,
  ).join('')

  const presetHint = PLAN_PRESETS.find((p) => p.key === ctx.preset)?.hint ?? ''

  const days = v.dayViews.map(
    (d) => `
      <div class="plan-day">
        <div class="plan-day-head">${esc(d.label)}</div>
        ${d.slots.length
          ? d.slots.map((s) => renderSlot(ctx, s, esc)).join('')
          : '<div class="empty small">这一天还没有安排</div>'}
        <button class="ghost small" data-add-slot="${d.dayIndex}">加一个时段</button>
      </div>`,
  ).join('')

  const picker = ctx.editingSlotId ? renderPicker(ctx, esc) : ''

  return `
    <div class="sec-title">禅修计划</div>
    <div class="setup-note">固定模式的日程可直接套用；之后可逐段调整。写一句需求也能生成一版，再慢慢改。</div>

    <div class="sec-sub">模式</div>
    <div class="plan-presets">${presets}</div>
    <div class="notecap">${esc(presetHint)}</div>

    <div class="sec-sub">按需求自动排</div>
    <div class="plan-request">
      <input class="lib-search" id="plan-request" placeholder="如：每天三支，早六点开始，每支一小时，要坐禅和行香" value="${esc(ctx.request)}">
      <button class="ghost" id="btn-plan-generate">自动排一版</button>
    </div>
    ${ctx.requestNote ? `<div class="notecap plan-note">${esc(ctx.requestNote)}</div>` : ''}

    <div class="sec-sub">一日作息（禅七模板）</div>
    <div class="plan-daily">
      <div class="pd-note">
        依《禅七仪规》七「坐香时间表」：${esc(daily.name)}，${esc(daily.source)}。
        共 ${daily.scentCount} 支香，合计 ${esc(daily.total)}。
      </div>
      <div class="pd-rows">
        ${daily.rows.map((r) => `
          <div class="pd-row ${r.isScent ? 'is-scent' : 'is-task'}">
            <span class="pdr-time">${esc(r.time)}</span>
            <span class="pdr-name">${esc(r.name)}</span>
            <span class="pdr-dur">${esc(r.duration)}</span>
            <span class="pdr-note">${esc(r.detail)}</span>
          </div>`).join('')}
      </div>
      <button class="ghost" id="btn-apply-daily">用这套作息铺满计划</button>
    </div>

    <div class="sec-sub">日程</div>
    ${days}
    ${picker}
    <button class="primary" id="btn-plan-apply">按此计划开始</button>
    <div class="setup-note">改动即时生效；「按此计划开始」会用当前安排重建日程。</div>
  `
}

function renderSlot(
  ctx: PlanPageContext,
  s: { id: string; name: string; time: string; lengthLabel: string; activities: Array<{ name: string; id: string; duration: string }> },
  esc: (s: string) => string,
): string {
  const acts = s.activities.length
    ? s.activities
        .map(
          (a, i) => `<div class="plan-act">
            <span class="pa-name">${esc(a.name)}</span>
            <span class="pa-dur">${esc(a.duration)}</span>
            <button class="mini" data-act-up="${s.id}:${i}" title="上移">↑</button>
            <button class="mini" data-act-del="${s.id}:${i}" title="移除">×</button>
          </div>`,
        )
        .join('')
    : '<div class="empty small">还没有活动</div>'

  return `
    <div class="plan-slot">
      <div class="plan-slot-head">
        <span class="ps-name">${esc(s.name)}</span>
        <span class="ps-time">${esc(s.time)}</span>
        <span class="ps-len">${esc(s.lengthLabel)}</span>
      </div>
      <div class="plan-acts">${acts}</div>
      <div class="plan-slot-tools">
        <button class="mini" data-slot-pick="${s.id}">加活动</button>
        <button class="mini" data-slot-earlier="${s.id}">提前</button>
        <button class="mini" data-slot-later="${s.id}">推后</button>
        <button class="mini" data-slot-longer="${s.id}">加长</button>
        <button class="mini" data-slot-shorter="${s.id}">缩短</button>
        <button class="mini" data-slot-del="${s.id}">删时段</button>
      </div>
    </div>`
}

/**
 * 原子活动选择器（弹窗）
 *
 * 模态浮层：盖住计划页，点遮罩或「取消」关闭。
 * 分类可横向切换——120 个单元全列出来太长。
 */
function renderPicker(ctx: PlanPageContext, esc: (s: string) => string): string {
  const slotId = ctx.editingSlotId!
  const cat = ctx.pickerCategory || 'RIT'

  const catTabs = Object.entries(CATEGORY_NAMES)
    .map(([k, name]) => {
      const n = ALL_UNITS.filter((u) => u.category === k).length
      return `<button class="picker-tab ${cat === k ? 'on' : ''}" data-pick-cat="${k}">
        ${esc(name)}<span class="pt-n">${n}</span>
      </button>`
    })
    .join('')

  const units = ALL_UNITS.filter((u) => u.category === cat)
  const items = units
    .map(
      (u) => `<button class="picker-item" data-pick-unit="${esc(u.id)}" data-pick-slot="${esc(slotId)}">
        <span class="pi-name">${esc(u.name)}</span>
        <span class="pi-chapter">${esc(u.chapter)}</span>
        <span class="pi-dur">${esc(lengthLabel(u.duration.nominal))}</span>
      </button>`,
    )
    .join('')

  return `
    <div class="modal-mask" id="picker-mask">
      <div class="modal">
        <div class="modal-head">
          <span class="modal-title">选一个原子活动</span>
          <button class="mini" id="btn-picker-close">取消</button>
        </div>
        <div class="picker-tabs">${catTabs}</div>
        <div class="picker-list">${items}</div>
        <div class="modal-foot">
          选中的活动会加到当前时段末尾，可再调整顺序。
        </div>
      </div>
    </div>`
}
