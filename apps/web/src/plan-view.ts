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
  PLAN_PRESETS, TEMPLE_PRESETS, clock, dayOfSlot, lengthLabel, planView,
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
  /** 选中的禅堂（禅七模式） */
  templeId: string | null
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

  const isHome = ctx.preset === 'home'
  const isZen7 = ctx.preset === 'convenient' || ctx.preset === 'intensive'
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
    <div class="setup-note">固定模式的日程可直接套用；之后可逐段调整。禅七模式可先挑一座禅堂，作息照它的规矩排。</div>

    <div class="sec-sub">模式</div>
    <div class="plan-presets">${presets}</div>
    <div class="notecap">${esc(presetHint)}</div>

    ${isZen7 ? renderTemples(ctx, esc) : ''}
    ${isHome ? renderHomeMode(ctx, esc) : `
    <div class="sec-sub">一日作息（禅七模板）</div>
    <div class="plan-daily">
      <div class="pd-note">
        禅七一日：共 ${daily.scentCount} 支香，合计 ${esc(daily.total)}。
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
    ${days}`}
    ${picker}
    <button class="primary" id="btn-plan-apply">按此计划开始</button>
    <div class="setup-note">改动即时生效；「按此计划开始」会用当前安排重建日程。</div>
  `
}

/**
 * 禅七模式：国内十座禅堂，点一座即按它的作息铺满计划。
 */
function renderTemples(ctx: PlanPageContext, esc: (s: string) => string): string {
  const cards = TEMPLE_PRESETS.map((t) => `
    <button class="temple-card ${ctx.templeId === t.id ? 'on' : ''}" data-temple="${t.id}">
      <span class="tc-name">${esc(t.name)}</span>
      <span class="tc-place">${esc(t.place)}</span>
      <span class="tc-meta">起香 ${esc(t.wake)} · ${t.slots.length} 支香</span>
      <span class="tc-note">${esc(t.note)}</span>
    </button>`).join('')

  return `
    <div class="sec-sub">选禅堂</div>
    <div class="notecap">按传统禅七道场的作息铺一版，之后仍可逐段改</div>
    <div class="temple-grid">${cards}</div>`
}

/**
 * 居家模式：早 / 中 / 晚三张卡片 + 周期选择。
 *
 * 时间与长度直接用卡上的「提前 / 推后 / 加长 / 缩短」微调，
 * 原子仪轨用「加仪轨」挑。
 */
function renderHomeMode(ctx: PlanPageContext, esc: (s: string) => string): string {
  const labels = ['早', '中', '晚']
  const day1 = ctx.skeleton.slots.filter((s) => s.id.startsWith('d1-'))
  const cards = day1.map((s, i) => `
    <div class="hslot-card">
      <div class="hslot-head">
        <span class="hslot-label">${labels[i] ?? ''}</span>
        <input class="hslot-time-input" type="time" data-slot-time="${s.id}"
          value="${esc(clock(s.start))}" aria-label="开始时间">
      </div>
      <div class="hslot-name">${esc(s.name)}</div>
      <div class="hslot-len">${esc(lengthLabel(s.length))} · ${s.segments.length} 环节</div>
      <div class="hslot-tools">
        <button class="mini" data-slot-shorter="${s.id}">−5 分</button>
        <button class="mini" data-slot-longer="${s.id}">+5 分</button>
        <button class="mini wide" data-slot-pick="${s.id}">加仪轨</button>
      </div>
    </div>`).join('')
  const cycles = [1, 3, 7].map((n) => `
    <button class="cycle-chip ${ctx.skeleton.days === n ? 'on' : ''}" data-cycle="${n}">
      ${n} 天
    </button>`).join('')

  return `
    <div class="sec-sub">居家作息</div>
    <div class="cycle-row">
      <span class="cycle-label">周期</span>
      ${cycles}
    </div>
    <div class="home-slot-cards">${cards}</div>`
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
        <button class="mini" data-slot-shorter="${s.id}">缩短</button>
        <button class="mini" data-slot-longer="${s.id}">加长</button>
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
