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
import { historyRows } from '../../../packages/ui/src/history.js'
import { SCRIPTURES, TEACHINGS } from '../../../packages/core/src/index.ts'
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

/** 参考资料栏取多少条仪轨 */
const RITUAL_SHOWN = 5
/** 参考资料栏取多少条典籍（其余去「读开示」里看） */
const SCRIPTURE_SHOWN = 5
/** 历史栏取多少条 */
const HISTORY_SHOWN = 4
/** 心得摘录最多几个字 */
const GIST_LEN = 42

export function renderHome(ctx: HomeContext, esc: (s: string) => string): string {
  return `
    ${sessionBlock(ctx, esc)}
    ${referenceBlock(ctx, esc)}
    ${historyNotesBlock(ctx, esc)}
  `
}

/**
 * 第一栏：当前进行中的日程
 *
 * 正在跑就显示进度与计时；还没开始就显示日程概况与「开始」——
 * 首次打开的人不必先答三道题才能坐禅。
 */
function sessionBlock(ctx: HomeContext, esc: (s: string) => string): string {
  const head = `
    <div class="sec-sub">当前进行中的日程</div>`

  // 没有日程：连日程都还没编排
  if (!ctx.plan) {
    return `
      ${head}
      <div class="empty small">还没有日程。先按默认编排一份，之后随时能改。</div>
      <button class="primary" id="btn-begin">开始</button>`
  }

  const days = ctx.plan.days
  const day = ctx.dayIndex
  const label = days > 0 ? `第 ${day} 日 / 共 ${days} 日` : '日程'

  // 没有会话 = 还没开始坐
  if (!ctx.session) {
    return `
      ${head}
      <div class="home-plan-line">
        <span class="hpl-title">${esc(label)}</span>
        <span class="hpl-sub">${esc(ctx.plan.profileName ?? '禅修日程')} · 点「开始」即入座</span>
      </div>
      <div class="home-start-row">
        <button class="primary" id="btn-begin">开始</button>
        <button class="ghost plain" id="btn-plan">调整日程</button>
      </div>`
  }

  // 停过了就不是「进行中」——如实说，别让香轮停在 0% 装作还在跑
  if (ctx.stopped) {
    return `
      ${head}
      <div class="home-plan-line">
        <span class="hpl-title">${esc(label)}</span>
        <span class="hpl-sub">这一回已停止。歇够了，再点「开始」重新入座。</span>
      </div>
      <div class="home-start-row">
        <button class="primary" id="btn-begin">重新开始</button>
        <button class="ghost plain" id="btn-plan">调整日程</button>
      </div>`
  }

  const v = nowView(ctx.plan, ctx.session, Date.now())
  const a = archiveView(ctx.session)
  // 香轮：本支香的进度环，一息一涨落（见 docs/design/ui-redesign.md）
  const pct = Math.round(v.progress * 100)
  return `
    ${head}
    <div class="home-status">
      <div class="hs-head">
        <span class="hs-scent ${v.scentClass}">${esc(v.scent)}</span>
        <span class="hs-phase">${esc(v.phaseLabel)}</span>
        <span class="hs-count">第 ${v.index}／${v.total} 支</span>
        <span class="hs-day">${esc(label)}</span>
      </div>
      <div class="home-dial">
        <div class="dial-ring" style="--p:${pct}">
          <div class="dial-inner">
            <span class="dial-time">${pct}<span class="dial-pct">%</span></span>
            <span class="dial-label">本支香已过</span>
          </div>
        </div>
      </div>
      <div class="hs-unit">${esc(v.unitName)}</div>
      <div class="home-stats">
        <div class="stat"><div class="n">${a.minutes}</div><div class="l">分钟</div></div>
        <div class="stat"><div class="n">${a.sitMinutes}</div><div class="l">静坐</div></div>
        <div class="stat"><div class="n">${a.walkMinutes}</div><div class="l">行香</div></div>
        <div class="stat"><div class="n">${a.bells}</div><div class="l">磬钟</div></div>
      </div>
    </div>
    <button class="ghost plain" id="btn-plan">调整日程</button>`
}

/** 第二栏：参考资料（仪轨 + 典籍） */
function referenceBlock(ctx: HomeContext, esc: (s: string) => string): string {
  const items = ctx.units.slice(0, RITUAL_SHOWN)
  const rituals = items.length
    ? items
        .map(
          (u) => `<div class="home-ritual">
            <span class="hr-name">${esc(u.name)}</span>
            <span class="hr-cat">${esc(ctx.categoryNames[u.category] ?? u.category)}</span>
            <span class="hr-chapter">${esc(u.chapter)}</span>
          </div>`,
        )
        .join('')
    : '<div class="empty small">单元库为空</div>'

  // 典籍只留卷次与总名：摘要太长会把这一栏撑成一篇文章，
  // 而「参考资料」该是随手一翻，不是通读。
  // （总名多半相同——如「禅七仪规」——真正区分的是卷次，所以卷次在前。）
  // 总名相同的（如「法语」有几部）只留第一次，后面不再重复总名。
  const scriptures = SCRIPTURES.slice(0, SCRIPTURE_SHOWN).map(
    (s) => `<div class="home-scripture">
      <span class="hsr-chapter">${esc(s.chapter)}</span>
      <span class="hsr-title">${esc(s.title)}</span>
    </div>`,
  ).join('')

  return `
    <div class="sec-sub">参考资料</div>
    <div class="home-reference">
      <div class="home-rituals">${rituals}</div>
      <div class="home-scriptures">${scriptures}</div>
    </div>
    <div class="home-ref-links">
      <button class="ghost plain" id="btn-go-library">浏览全部仪轨</button>
      <button class="ghost plain" id="btn-go-teaching">读开示（${TEACHINGS.length} 条法语）</button>
    </div>`
}

/** 第三栏：历史日程的心得 */
function historyNotesBlock(ctx: HomeContext, esc: (s: string) => string): string {
  const rows = historyRows(ctx.history).slice(0, HISTORY_SHOWN)
  const block = rows.length
    ? rows
        .map((r) => {
          const gist = noteGist(ctx.notes[r.id])
          return `<div class="hrow" data-hid="${esc(r.id)}">
            <span class="hd">${esc(r.date)}</span>
            <span class="ht">${esc(r.time)}</span>
            <span class="hm">${r.minutes} 分</span>
            <span class="hs">${esc(r.units)} 单元</span>
            <span class="hg">${esc(r.grade)}</span>
          </div>
          ${gist ? `<div class="hrow-gist">${esc(gist)}</div>` : ''}`
        })
        .join('')
    : '<div class="empty small">尚无记录。坐完一次，这里会留下你的心得。</div>'
  return `
    <div class="sec-sub">历史日程的心得</div>
    <div class="home-history">${block}</div>
    <button class="ghost plain" id="btn-go-history">查看全部历史</button>`
}

/**
 * 取一条心得的摘录。
 *
 * 手记里有四类文字（感受 / 困惑 / 问题 / 体验），取最靠前的一段；
 * 没有手记就返回空——历史本身仍然列出来。
 */
function noteGist(note: ZenNote | undefined): string {
  if (!note) return ''
  const t = note.texts
  const first = t.feelings || t.questions || t.confusion || t.experience || ''
  if (!first) return ''
  const one = first.replace(/\s+/g, ' ').trim()
  return one.length > GIST_LEN ? `${one.slice(0, GIST_LEN)}…` : one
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
}

/** 首页的交互（开始、跳转按钮、历史行） */
export function bindHome(ctx: HomeBindContext): void {
  ctx.$('btn-begin')?.addEventListener('click', () => ctx.begin())
  ctx.$('btn-plan')?.addEventListener('click', () => ctx.openPlan())
  ctx.$('btn-go-history')?.addEventListener('click', () => ctx.goTab('archive'))
  ctx.$('btn-go-library')?.addEventListener('click', () => ctx.goTab('library'))
  ctx.$('btn-go-teaching')?.addEventListener('click', () => ctx.goTab('teaching'))
  ctx.view.querySelectorAll('[data-hid]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.openHistory((el as HTMLElement).dataset.hid ?? '')
    })
  })
}
