/**
 * 首页（Web 端）
 *
 * 三栏，自上而下：
 *   ① 当前进行中的日程 —— 正在跑的这场禅修：进度、当前单元、计时
 *   ② 参考资料         —— 仪轨条目与典籍，随手可查
 *   ③ 历史日程的心得   —— 历次记录与留下的心得
 *
 * 首次打开直接到这里，不设门槛：想坐禅就点「开始」，
 * 模式与天数随时能在「设置」里改（Apple HIG：launch instantly, teach through use）。
 */
import {
  archiveView, nowView,
} from '../../../packages/ui/src/screens.ts'
import type {
  HistoryEntry, RitualUnit, Session, SessionPlan, ZenNote,
} from '../../../packages/core/src/index.ts'

export interface HomeContext {
  /** 当前日程 */
  plan: SessionPlan | null
  /** 当前会话 */
  session: Session | null
  /** 是否被紧急停止过（停了就不再是「进行中」） */
  stopped: boolean
  /** 历史条目 */
  history: HistoryEntry[]
  /** 手记（按 sessionId 关联，用于心得栏） */
  notes: Record<string, ZenNote>
  /** 单元库（用于参考资料栏） */
  units: RitualUnit[]
  /** 当前是第几天 */
  dayIndex: number
  /** 单元分类名 */
  categoryNames: Record<string, string>
}

/** 会话已进行的时长（扣除暂停/停止的时间），秒 */
export function elapsedSeconds(session: Session, now: number): number {
  let paused = 0
  for (const it of session.interruptions) {
    const until = it.resumedAt ?? now
    paused += Math.max(0, until - it.at)
  }
  return Math.max(0, Math.floor((now - session.startedAt - paused) / 1000))
}

/** mm:ss 计时文案 */
export function clockText(session: Session, now: number): string {
  const total = elapsedSeconds(session, now)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function clockOf(session: Session, now: number): string {
  return clockText(session, now)
}

export function renderHome(ctx: HomeContext, esc: (s: string) => string): string {
  return `
    ${sessionBlock(ctx, esc)}
    ${flowBlock(ctx, esc)}
  `
}

/**
 * 第一栏：正在进行的这一场
 *
 * 正在跑就显示进度与计时；还没开始就显示日程概况与「开始」——
 * 首次打开的人不必先答三道题才能坐禅。
 */
function sessionBlock(ctx: HomeContext, esc: (s: string) => string): string {
  // 没有日程：连日程都还没编排
  if (!ctx.plan) {
    return `
      <div class="home-status">
        <div class="empty small">还没有日程。先按默认编排一份，之后随时能改。</div>
        <button class="primary" id="btn-begin">开始</button>
      </div>`
  }

  const days = ctx.plan.days
  const day = ctx.dayIndex
  const label = days > 0 ? `第 ${day} 日 / 共 ${days} 日` : '日程'

  // 没有会话 = 还没开始坐
  if (!ctx.session) {
    return `
      <div class="home-status">
        <div class="home-plan-line">
          <span class="hpl-title">${esc(label)}</span>
          <span class="hpl-sub">${esc(ctx.plan.profileName ?? '禅修日程')} · 点「开始」即入座</span>
        </div>
        <div class="home-start-row">
          <button class="primary" id="btn-begin">开始</button>
          <button class="ghost plain" id="btn-plan">调整日程</button>
        </div>
      </div>`
  }

  const v = nowView(ctx.plan, ctx.session, Date.now())
  const a = archiveView(ctx.session)
  // 香轮：本支香的进度环，一息一涨落（见 docs/design/ui-redesign.md）
  const pct = Math.round(v.progress * 100)
  return `
    <div class="home-status">
      <div class="hs-head">
        <span class="hs-scent ${v.scentClass}">${esc(v.scent)}</span>
        <span class="hs-count">第 ${v.index}／${v.total} 支</span>
        <span class="hs-day">${esc(label)}</span>
      </div>
      <div class="home-dial" id="home-dial" role="button" aria-label="${ctx.stopped ? '点击圆环继续' : '点击圆环停止'}">
        <div class="dial-ring ${ctx.stopped ? 'is-paused' : ''}" style="--p:${pct}">
          <div class="dial-inner">
            <span class="dial-time">${pct}<span class="dial-pct">%</span></span>
            <span class="dial-label">${ctx.stopped ? '已停' : '本支香已过'}</span>
          </div>
        </div>
      </div>
      <div class="dial-hint">${ctx.stopped ? '点击圆环继续' : '点击圆环停止'}</div>
      <div class="hs-unit-row">
        <button class="icon-btn" id="btn-speak-unit" data-name="${esc(v.unitName)}"
          aria-label="念一声">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 9v6h3.5L13 19V5L7.5 9H4Z" fill="currentColor" />
            <path d="M16 8.6a4.6 4.6 0 0 1 0 6.8M18.4 6a8 8 0 0 1 0 12"
              fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          </svg>
        </button>
        <span class="hs-unit">${esc(v.unitName)}</span>
      </div>
      <div class="home-stats">
        <div class="stat"><div class="n" id="live-clock">${clockOf(ctx.session, Date.now())}</div><div class="l">分:秒</div></div>
        <div class="stat"><div class="n">${a.sitMinutes}</div><div class="l">静坐</div></div>
        <div class="stat"><div class="n">${a.walkMinutes}</div><div class="l">行香</div></div>
        <div class="stat"><div class="n">${a.bells}</div><div class="l">磬钟</div></div>
      </div>
      <div class="home-actions">
        <button class="hs-plan" id="btn-plan">调整日程</button>
        <button class="hs-plan danger" id="btn-end">立即结束</button>
        <button class="hs-plan" id="btn-summary">记录总结</button>
      </div>
    </div>`
}

/**
 * 第二栏：今天的仪轨流程
 *
 * 分为「进行中」（当前 + 未完成）与「已完成」两段；点一行展开解释。
 */
function flowBlock(ctx: HomeContext, esc: (s: string) => string): string {
  const now = Date.now()
  const all = ctx.plan
    ? ctx.plan.events.filter((e) => e.dayIndex === ctx.dayIndex)
    : []

  const renderRow = (ev: (typeof all)[number], i: number, current: boolean, done: boolean): string => {
    const u = ev.unit
    const when = new Date(ev.start)
    const hh = String(when.getHours()).padStart(2, '0')
    const mm = String(when.getMinutes()).padStart(2, '0')
    const steps = (u.steps ?? [])
      .slice(0, 8)
      .map((st) => `<div class="rf-step">${esc(st.text)}</div>`)
      .join('')
    const why = u.why
      ? `<div class="rf-why"><span class="rf-k">为何</span>${esc(u.why.why)}</div>
         <div class="rf-why"><span class="rf-k">要达到</span>${esc(u.why.effect)}</div>`
      : ''
    const open = ctx.openFlows.has(i)
    const detail = (u.gist || why || steps)
      ? `<div class="rf-detail" id="rf-d-${i}" ${open ? '' : 'hidden'}>
           ${u.gist ? `<div class="rf-gist">${esc(u.gist)}</div>` : ''}
           ${why}
           ${steps ? `<div class="rf-steps">${steps}</div>` : ''}
         </div>`
      : ''
    return `
      <div class="rf-row ${current ? 'is-current' : ''} ${done ? 'is-done' : ''}" data-rf="${i}" role="button" aria-expanded="${open ? 'true' : 'false'}">
        <span class="rf-time">${hh}:${mm}</span>
        <span class="rf-name">${esc(u.name)}</span>
        <span class="rf-dur">${Math.max(1, Math.round(ev.duration / 60))} 分</span>
        <button class="rf-play" data-rf-play="${i}" data-name="${esc(u.name)}"
          aria-label="念一声">
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="M4 9v6h3.5L13 19V5L7.5 9H4Z" fill="currentColor" />
            <path d="M16 8.6a4.6 4.6 0 0 1 0 6.8M18.4 6a8 8 0 0 1 0 12"
              fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
        </button>
        <span class="rf-caret">⌄</span>
      </div>
      ${detail}`
  }

  const ongoingRows = all
    .map((ev, i) => ({ ev, i }))
    .filter((x) => x.ev.end > now)
    .map((x, order) => renderRow(x.ev, x.i, order === 0, false))
    .join('')
  const doneRows = all
    .map((ev, i) => ({ ev, i }))
    .filter((x) => x.ev.end <= now)
    .map((x) => renderRow(x.ev, x.i, false, true))
    .join('')

  const ongoing = ongoingRows || '<div class="empty small">今天的仪轨已走完。</div>'
  const done = doneRows ? `<div class="home-card-title flow-done-title">已完成</div>${doneRows}` : ''

  return `
    <div class="home-status home-flow">
      <div class="home-card-title">进行中</div>
      ${ongoing}
      ${done}
    </div>`
}

/** 首页的上下文 */
export interface HomeBindContext {
  /** 视图容器 */
  view: HTMLElement
  /** 按 id 取元素 */
  $: (id: string) => HTMLElement | null
  /** 切到某个标签页 */
  goTab: (tab: string) => void
  /** 打开某一次的历史详情 */
  openHistory: (id: string) => void
  /** 进入计划页 */
  openPlan: () => void
  /** 开始入座（无日程时先按默认编排一份） */
  begin: () => void
  /** 点圆环：进行中则停止，已停则继续 */
  toggleRun: () => void
  /** 立即结束这一回 */
  endNow: () => void
  /** 打开记录总结（录音 + 文字） */
  openSummary: () => void
  /** 展开/收起某一条仪轨说明 */
  toggleFlow: (index: number) => void
  /** 已展开的仪轨行 */
  openFlows: Set<number>
  /** 念一声（本地语音） */
  speak: (text: string) => void
}

/** 首页的交互（开始、跳转按钮、历史行） */
export function bindHome(ctx: HomeBindContext): void {
  ctx.$('btn-begin')?.addEventListener('click', () => ctx.begin())
  ctx.$('btn-end')?.addEventListener('click', () => ctx.endNow())
  ctx.$('btn-summary')?.addEventListener('click', () => ctx.openSummary())
  ctx.$('home-dial')?.addEventListener('click', () => ctx.toggleRun())
  ctx.$('btn-plan')?.addEventListener('click', () => ctx.openPlan())
  ctx.$('btn-go-history')?.addEventListener('click', () => ctx.goTab('archive'))
  ctx.$('btn-go-library')?.addEventListener('click', () => ctx.goTab('library'))
  ctx.$('btn-go-teaching')?.addEventListener('click', () => ctx.goTab('teaching'))
  ctx.$('btn-speak-unit')?.addEventListener('click', (e) => {
    const name = (e.currentTarget as HTMLElement).dataset.name ?? ''
    if (name) ctx.speak(name)
  })
  ctx.view.querySelectorAll('[data-rf-play]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation()
      const name = (el as HTMLElement).dataset.name ?? ''
      if (name) ctx.speak(name)
    })
  })
  ctx.view.querySelectorAll('.rf-row').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.toggleFlow(Number((el as HTMLElement).dataset.rf ?? '0'))
    })
  })
}
