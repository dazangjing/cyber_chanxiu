/**
 * 禅修心得点评 · 领域模块（Web 端）
 *
 * 把「求点评」这一件事从 main.ts 里独立出来：
 *   - 依阿藏的路由挑人，合成三段点评（问题 / 办法 / 好的地方）
 *   - 点评的落盘与「上次留下的事」的了结标记
 *   - 点评面板的渲染与事件绑定
 *   - 生成「委托书」，交给装有阿藏 Skill 的 AI 做深评
 *
 * 依赖方向：app → 本模块 → core / ui / platform（不反向依赖 main.ts）。
 */
import {
  applyModelReview, attachReview, buildDelegation, buildReview,
  buildReviewMessages, parseModelReview, practiceSummary,
                                                                                     
} from '../../../packages/core/src/index.js'
import { practiceView, reviewPanel } from '../../../packages/ui/src/review.js'
import { createLlmClient } from '../../../packages/platform/web/index.js'
import {
  loadReviewDone, loadReviews, saveReviewDone, saveReviews,
                
} from './store.js'
import { loadSkills, routerSkill, skillOf } from './skill-loader.js'

// ─────────────────────────────────────────────────────────────
// 状态
// ─────────────────────────────────────────────────────────────

/** 点评状态（模块内持有，由 initReviews 装载一次） */
                              
                      
                      
                      
                               
                 
                    
                   
                                
                 
                 
                 
                 
                    
                         
 

export const reviewState              = {
  reviews: {},
  done: {},
  panelOpen: false,
  targetSessionId: null,
  copied: false,
  asking: false,
  askError: null,
}

/** 启动时读盘一次 */
export function loadReviewsOnce()       {
  reviewState.reviews = loadReviews()
  reviewState.done = loadReviewDone()
}

// ─────────────────────────────────────────────────────────────
// 上下文
// ─────────────────────────────────────────────────────────────

/**
 * 宿主提供的四样东西。
 *
 * 用 getter 注入而非直接传值：手记与历史会被整体替换
 * （notes-domain 里 `s.notes = next.notes`），传值会拿到过期的那一份。
 */
                             
                 
                    
                      
                                      
                
                               
                
                             
                     
                           
 

                                
                    
                  
             
                   
                 
                                       
                
                            
             
                    
           
                  
 

/** HTML 转义（与主模块同一口径） */
export function esc(s        )         {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 宿主（启动时注入一次） */
let host                    = null

/** 启动时读盘并注入宿主 */
export function initReviews(h            )       {
  host = h
  reviewState.reviews = loadReviews()
  reviewState.done = loadReviewDone()
}

/** 取上下文（宿主未注入时返回 null） */
export function reviewCtx()                       {
  if (!host) return null
  return {
    state: reviewState,
    host,
    view: (globalThis.document?.querySelector('#view')               ) ?? ({}               ),
    $: (id) => globalThis.document?.getElementById(id) ?? null,
    esc,
    render: host.render,
    save: () => {
      saveReviews(reviewState.reviews)
      saveReviewDone(reviewState.done)
    },
  }
}

// ─────────────────────────────────────────────────────────────
// 取数
// ─────────────────────────────────────────────────────────────

/** 某次禅修的点评（没有则 undefined） */
export function getReview(sessionId        )                        {
  return reviewState.reviews[sessionId]
}

/** 某次禅修有没有点评 */
export function hasReview(sessionId        )          {
  return Boolean(reviewState.reviews[sessionId])
}

/** 某次禅修的手记 */
function noteOf(host            , sessionId        )                      {
  return host.notes()[sessionId]
}

/** 某次禅修的评估 */
function assessmentOf(host            , sessionId        )                         {
  return host.history().find((e) => e.id === sessionId)?.assessment
}

/** 修学账的派生（档案页与分析页共用） */
export function practiceSummaryView() {
  return practiceView(practiceSummary(Object.values(reviewState.reviews), reviewState.done))
}

/** 当前要点评的那一次（正在看的那次，否则当前会话） */
export function currentTarget()                {
  return host?.target() ?? null
}

// ─────────────────────────────────────────────────────────────
// 动作
// ─────────────────────────────────────────────────────────────

/**
 * 求点评。
 *
 * 有手记才点评——没有心得可评的东西，评不了。
 */
export function openReviewPanel(ctx               )       {
  const sessionId = ctx.host.target()
  if (!sessionId) return
  const note = noteOf(ctx.host, sessionId)
  if (!note) {
    ctx.state.panelOpen = false
    ctx.render()
    return
  }
  const review = buildReview(note, assessmentOf(ctx.host, sessionId), Date.now())
  ctx.state.reviews = attachReview(ctx.state.reviews, review)
  ctx.state.targetSessionId = sessionId
  ctx.state.panelOpen = true
  ctx.state.copied = false
  ctx.save()
  ctx.render()
}

/** 模块级便捷调用（供页面接线用） */
export function openReview()       {
  const ctx = reviewCtx()
  if (ctx) openReviewPanel(ctx)
}

/** 模块级便捷调用：面板 HTML */
export function reviewPanelHtml()         {
  const ctx = reviewCtx()
  if (!ctx || !ctx.state.panelOpen) return ''
  return renderReviewPanel(ctx)
}

/** 模块级便捷调用：绑定面板 */
export function bindReview()       {
  const ctx = reviewCtx()
  if (ctx && ctx.state.panelOpen) bindReviewPanel(ctx)
}

/** 换一个备选人物重评 */
export function switchFigure(ctx               , figureId        )       {
  const sessionId = ctx.state.targetSessionId
  if (!sessionId) return
  const note = noteOf(ctx.host, sessionId)
  if (!note) return
  const review = buildReview(
    note, assessmentOf(ctx.host, sessionId), Date.now(), figureId,
  )
  ctx.state.reviews = attachReview(ctx.state.reviews, review)
  ctx.state.copied = false
  ctx.save()
  ctx.render()
}

/** 关闭点评面板 */
export function closeReviewPanel(ctx               )       {
  ctx.state.panelOpen = false
  ctx.state.targetSessionId = null
  ctx.render()
}

/** 了结「上次留下的事」 */
export function toggleCarry(ctx               , id        )       {
  const next = { ...ctx.state.done }
  if (next[id]) delete next[id]
  else next[id] = true
  ctx.state.done = next
  ctx.save()
  ctx.render()
}

/** 模块级便捷调用：勾掉一件待办 */
export function toggleCarryNow(id        )       {
  const ctx = reviewCtx()
  if (ctx) toggleCarry(ctx, id)
}

/** 委托书文本 */
export function delegationText(ctx               )         {
  const sessionId = ctx.state.targetSessionId
  if (!sessionId) return ''
  const note = noteOf(ctx.host, sessionId)
  const review = getReview(sessionId)
  if (!note || !review) return ''
  return buildDelegation(note, review, assessmentOf(ctx.host, sessionId))
}

/** 复制委托书（不可用时把文本摊出来让人自己复制） */
export async function copyDelegation(ctx               )                {
  const text = delegationText(ctx)
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    ctx.state.copied = true
  } catch {
    ctx.state.copied = false
  }
  ctx.render()
}

/** 是否配好了服务 */
export function llmConfigured(host            )          {
  const s = host.settings?.() ?? { llmBaseUrl: '', llmApiKey: '', llmModel: '' }
  return Boolean(s.llmBaseUrl.trim() && s.llmModel.trim())
}

/**
 * 请模型深评。
 *
 * 发出去的东西：点评规约 + 阿藏的路由规则 + 选中人物的 SKILL.md 全文
 * + 这一次的手记 + 本次观测。**不发别的东西**。
 *
 * 失败时保留离线初评，只在面板上说明原因——不让一次网络故障把记录弄丢。
 */
export async function askModelReview(ctx               )                {
  const sessionId = ctx.state.targetSessionId
  if (!sessionId || ctx.state.asking) return
  const cfg = ctx.host.settings?.()
  if (!cfg || !cfg.llmBaseUrl.trim() || !cfg.llmModel.trim()) {
    ctx.state.askError = '还没配服务地址。到「设置」里填一个，或继续用离线初评。'
    ctx.render()
    return
  }
  const note = noteOf(ctx.host, sessionId)
  const draft = getReview(sessionId)
  if (!note || !draft) return

  ctx.state.asking = true
  ctx.state.askError = null
  ctx.render()

  try {
    // 首次深评要把内置的 Skill 库取来（之后常驻内存）
    await loadSkills()
    const materials                                            = []
    const main = skillOf(draft.figureId)
    if (main) materials.push({ title: draft.figureTitle, content: main })
    for (const alt of draft.alternates) {
      const c = skillOf(alt.id)
      if (c) materials.push({ title: alt.title, content: c })
    }

    const messages = buildReviewMessages({
      note,
      assessment: assessmentOf(ctx.host, sessionId),
      draft,
      router: routerSkill(),
      materials,
    })

    const client = createLlmClient({
      baseUrl: cfg.llmBaseUrl,
      apiKey: cfg.llmApiKey,
      model: cfg.llmModel,
      temperature: cfg.temperature,
    })
    const reply = await client.chat(messages)
    const parsed = parseModelReview(reply)
    ctx.state.reviews = attachReview(
      ctx.state.reviews,
      applyModelReview(draft, parsed, Date.now()),
    )
    ctx.state.askError = null
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // fetch 抛 TypeError 多半是跨域被拦或地址不通——说清楚，别只丢一句「失败」
    const hint = /failed to fetch|networkerror|load failed/i.test(msg)
      ? '（多半是地址不通，或该服务没允许本页的跨源请求）'
      : ''
    ctx.state.askError = `深评未成：${msg}${hint}。离线初评还在。`
  } finally {
    ctx.state.asking = false
    ctx.save()
    ctx.render()
  }
}

/** 模块级便捷调用：请模型深评 */
export function askModel()       {
  const ctx = reviewCtx()
  if (ctx) void askModelReview(ctx)
}

// ─────────────────────────────────────────────────────────────
// 渲染
// ─────────────────────────────────────────────────────────────

/** 点评面板的 HTML */
export function renderReviewPanel(ctx               )         {
  const sessionId = ctx.state.targetSessionId
  const review = sessionId ? getReview(sessionId) : undefined
  if (!review) return ''
  const v = reviewPanel(review)
  const { esc } = ctx

  const sectionHtml = v.sections
    .map(
      (s) => `<div class="sec-sub">${esc(s.title)}</div>
        <div class="notecap">${esc(s.note)}</div>
        ${s.points.length === 0
          ? `<div class="empty small">${esc(s.empty)}</div>`
          : s.points
              .map(
                (p) => `<div class="rep-field">
                  ${p.fact ? `<div class="rep-label">本次所见</div><div class="rep-text">${esc(p.fact)}</div>` : ''}
                  ${p.quote ? `<div class="rep-quote">${esc(p.quote)}<span class="rep-src">　${esc(p.source ?? '')}</span></div>` : ''}
                  <div class="rep-text">${esc(p.gist)}</div>
                  ${p.action ? `<div class="rep-action">可行：${esc(p.action)}</div>` : ''}
                </div>`,
              )
              .join('')}`,
    )
    .join('')

  const altHtml = v.alternates.length
    ? `<div class="sec-sub">换一位</div>
      <div class="notecap">若这一位不合你的路，换下面这位重评。</div>
      ${v.alternates
        .map(
          (a) => `<div class="rep-field">
            <div class="rep-label">${esc(a.title)}</div>
            <div class="rep-text">${esc(a.why)}</div>
            <button class="ghost" data-review-switch="${esc(a.id)}">换他</button>
          </div>`,
        )
        .join('')}`
    : ''

  const gapsHtml = v.gaps.length
    ? `<div class="sec-sub">材料未及</div>
      ${v.gaps.map((g) => `<div class="notecap">${esc(g)}</div>`).join('')}`
    : ''

  const carryHtml = v.carryOver
    ? `<div class="sec-sub">下次注意</div>
      <div class="rep-field"><div class="rep-text">${esc(v.carryOver)}</div></div>`
    : ''

  return `
    <div class="notepanel reviewpanel">
      <div class="report-head">
        <span class="report-title">${esc(v.figure.title)}</span>
        <span class="report-note">${esc(v.figure.rank)}　${esc(v.figure.identity)}</span>
      </div>
      <div class="notecap">${esc(v.reason)}</div>
      ${sectionHtml}
      ${gapsHtml}
      ${carryHtml}
      ${altHtml}
      <div class="sec-sub">求深评</div>
      <div class="notecap">${esc(v.delegationHint)}</div>
      <div class="notecap">首次深评要取回内置的人物材料（约 3MB），之后就快了。</div>
      <div class="notepanel-actions">
        <button class="ghost" id="btn-review-ask" ${llmConfigured(ctx.host) && !ctx.state.asking ? '' : 'disabled'}>
          ${ctx.state.asking ? '正在请…' : '请他深评'}
        </button>
        <button class="ghost" id="btn-review-copy">${ctx.state.copied ? '已复制' : '复制委托书'}</button>
        <button class="ghost" id="btn-review-close">收下</button>
      </div>
      ${ctx.state.askError ? `<div class="notecap">${esc(ctx.state.askError)}</div>` : ''}
      <div class="notecap">这段委托书连同你的记录，交给装有阿藏的 AI，它会照阿藏的规矩重新选人、作答。</div>
    </div>`
}

/** 委托书全文（供手动复制） */
export function renderDelegation(ctx               )         {
  const text = delegationText(ctx)
  if (!text) return ''
  return `<textarea class="nf-input" id="review-delegation" rows="8" readonly>${ctx.esc(text)}</textarea>`
}

// ─────────────────────────────────────────────────────────────
// 事件绑定
// ─────────────────────────────────────────────────────────────

export function bindReviewPanel(ctx               )       {
  ctx.$('btn-review-close')?.addEventListener('click', () => closeReviewPanel(ctx))
  ctx.$('btn-review-copy')?.addEventListener('click', () => void copyDelegation(ctx))
  ctx.$('btn-review-ask')?.addEventListener('click', () => void askModelReview(ctx))
  ctx.view.querySelectorAll('[data-review-switch]').forEach((el) => {
    el.addEventListener('click', () => {
      switchFigure(ctx, (el               ).dataset.reviewSwitch ?? '')
    })
  })
}
