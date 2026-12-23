/**
 * 点评 · 大模型与委托书
 *
 * 与 `review.ts` 的分工：
 *   - `review.ts`：路由（阿藏式选人）、三段式合成、修学账、存取
 *   - 本文件：把点评送出去（造 prompt）与收回来（解析），以及委托书
 *
 * 依赖方向：本文件类型依赖 `review.ts`（仅类型），运行时依赖 core 的 types/notes。
 */
import type { Assessment, LlmMessage, ZenNote } from './types.ts'
import { NOTE_FIELDS, NOTE_FIELD_LABELS } from './types.ts'
import { noteText } from './notes.ts'
import type { ReviewPoint, ZenReview } from './review.ts'

/** 把评估里的维度翻译成事实句（只陈述现象） */
export function factsFrom(assessment: Assessment | undefined): string[] {
  if (!assessment) return []
  const out: string[] = []
  for (const d of assessment.dimensions) {
    out.push(`${d.label}·${d.state}　${d.detail}`)
  }
  return out
}

// 大模型点评（可选能力：配了 endpoint 才走这条）
// ─────────────────────────────────────────────────────────────

/**
 * 点评规约（给模型看）。
 *
 * 与阿藏的纪律一致：法门对口优先、引语带出处、材料没覆盖的点破盲区、
 * 说白话、不编、只陈述现象不下评价。
 */
export const REVIEW_RULES = `你是一位依佛经人物材料作答的点评者。你手上的材料是某位人物的 SKILL 全文，
材料之外你不知道他的事——不知道就说不知道，不要编。

作答要求：
1. 用简体中文、白话文。语气词也用白话（啊、吧、呢、哦、嗯），不用文言腔。
2. 只用材料里有的说法；引用他的原话要带出处（档号或篇名），拿不准就不引。
3. 他没谈过的，你直说「他没谈过」，不替他编。
4. 先看用户的记录与本次观测，落在他的处境上作答，不讲脱离处境的大道理。
5. 不给分数、不给百分比、不用评价词；只陈述现象。
6. 每段最多 3 条，每条一段话，不啰嗦。

输出格式（严格按此四段，段标题用【】，条目每行一条，条目可带「原话」与（档号））：
【有问题的地方】
【怎么办】
【做得好的地方】
【材料未及】

四段都要写；没有内容的那段写「无」。`

/** 造 prompt 用的输入 */
export interface ReviewPromptInput {
  /** 用户的手记 */
  note: ZenNote
  /** 本次观测 */
  assessment?: Assessment
  /** 离线初评（供复核、给线索） */
  draft: ZenReview
  /** 阿藏的路由规则全文（内置 skill 提供） */
  router?: string
  /** 候选人物材料：主答在前 */
  materials?: Array<{ title: string; content: string }>
}

/**
 * 造一轮点评请求。
 *
 * 发出去的东西：规约 + 阿藏路由 + 人物材料 + 用户记录 + 离线初评。
 * **不发送**手记之外的个人数据。
 */
export function buildReviewMessages(input: ReviewPromptInput): LlmMessage[] {
  const parts: string[] = [REVIEW_RULES]

  if (input.router) {
    parts.push(
      '── 路由规则（阿藏） ──\n' +
        '选人判据：法门对口优先于提及量；先看用户的核心诉求能否对应到该人物的定位/法门，' +
        '再看材料厚度；候选难分伯仲时给一位主答、其余列备选。\n' +
        input.router,
    )
  }

  for (const m of input.materials ?? []) {
    parts.push(`── 人物材料 · ${m.title} ──\n${m.content}`)
  }

  const lines: string[] = ['── 用户的记录 ──']
  for (const f of NOTE_FIELDS) {
    const v = (input.note.texts[f] ?? '').trim()
    if (v) lines.push(`${NOTE_FIELD_LABELS[f]}：${v}`)
  }
  const t = (input.note.audio?.transcript ?? '').trim()
  if (t) lines.push(`录音转写：${t}`)
  if (input.note.selfRating !== null) {
    lines.push(`自评：${input.note.selfRating}（1–5）`)
  }
  if (input.assessment) {
    lines.push('── 本次观测（系统从仪轨数据推得） ──')
    for (const f of factsFrom(input.assessment)) lines.push(f)
  }
  lines.push('── 离线初选（供你复核，可改） ──')
  lines.push(`主答：${input.draft.figureTitle}（${input.draft.figureRank}）· ${input.draft.figureIdentity}`)
  lines.push(`理由：${input.draft.reason}`)
  if (input.draft.alternates.length > 0) {
    lines.push(`备选：${input.draft.alternates.map((a) => `${a.title}（${a.why}）`).join('、')}`)
  }
  lines.push('')
  lines.push('若你认为应换人，就换；否则就以主答的身份作答。请按四段格式输出。')
  parts.push(lines.join('\n'))

  return [
    { role: 'system', content: parts[0] },
    { role: 'user', content: parts.slice(1).join('\n\n') },
  ]
}

/** 模型回复里解析出的一段 */
export interface ParsedReview {
  issues: ReviewPoint[]
  remedies: ReviewPoint[]
  merits: ReviewPoint[]
  gaps: string[]
}

/**
 * 解析模型的回复。
 *
 * 按【】分段；每行一条。行内的「…」算引文，括号里的档号算出处。
 * 解析不出来就整体当一条 gist，不丢内容。
 */
export function parseModelReview(text: string): ParsedReview {
  const out: ParsedReview = { issues: [], remedies: [], merits: [], gaps: [] }
  const lines = text.split('\n')
  let bucket: keyof ParsedReview | null = null
  /** 有没有见到分段标题（见到却各段皆空＝模型明说「无」，不是没解析出来） */
  let sawHeading = false

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    const head = /^【(.+?)】/.exec(line)
    if (head) {
      sawHeading = true
      const name = head[1]
      if (name.includes('问题') || name.includes('毛病') || name.includes('不足')) bucket = 'issues'
      else if (name.includes('办法') || name.includes('怎么') || name.includes('下手')) bucket = 'remedies'
      else if (name.includes('好') || name.includes('长处')) bucket = 'merits'
      else if (name.includes('未及') || name.includes('盲区') || name.includes('材料')) bucket = 'gaps'
      else bucket = null
      continue
    }
    if (!bucket) continue
    if (bucket === 'gaps') {
      out.gaps.push(stripBullet(line))
      continue
    }
    if (/^(无|没有|暂无)[。.]?$/.test(line)) continue
    out[bucket].push(parsePoint(line))
  }

  // 一段都没解析出来：整段当一条，别丢（模型没按格式答时兜底）
  if (!sawHeading && out.issues.length === 0 && out.remedies.length === 0 && out.merits.length === 0) {
    out.issues.push({ gist: text.trim() })
  }
  return out
}

/** 一条点评：拆出引文与出处 */
function parsePoint(line: string): ReviewPoint {
  const body = stripBullet(line)
  const s = /[（(]\s*([A-Za-z]{1,3}\d{2,4}[^）)]*)\s*[）)]/.exec(body)
  // 「」只有在配了出处时才算引文——
  // 否则「你写「今天犯困」」这种复述也会被当成人物原话
  const q = s ? /「([^」]+)」/.exec(body) : null
  return {
    quote: q?.[1],
    source: s?.[1],
    gist: body,
  }
}

function stripBullet(s: string): string {
  return s.replace(/^[-*·•]\s*/, '').replace(/^\d+[.、)]\s*/, '').trim()
}

/**
 * 用模型的回复替换离线初评的三段。
 *
 * 路由信息（人物、理由、备选、材料未及）保留离线初评的——
 * 那是本地算出来的，模型只是换了说法。
 */
export function applyModelReview(
  draft: ZenReview,
  parsed: ParsedReview,
  now: number = Date.now(),
): ZenReview {
  const remedies = parsed.remedies.length > 0 ? parsed.remedies : draft.remedies
  return {
    ...draft,
    createdAt: now,
    issues: parsed.issues.length > 0 ? parsed.issues : draft.issues,
    remedies,
    merits: parsed.merits.length > 0 ? parsed.merits : draft.merits,
    gaps: parsed.gaps.length > 0 ? parsed.gaps : draft.gaps,
    carryOver: remedies[0]?.gist ?? draft.carryOver,
  }
}

// ─────────────────────────────────────────────────────────────
// 委托书（把这一条交给真正的阿藏去评）
// ─────────────────────────────────────────────────────────────
/**
 * 生成「点评委托书」。
 *
 * App 里的点评是离线索引式的，只引材料里有的。
 * 想要更深的点评（人物自己开口、追问、圆桌），
 * 把这段文字交给装有阿藏 Skill 的 AI，它会照模式二/三重新路由并作答。
 */
export function buildDelegation(
  note: ZenNote,
  review: ZenReview,
  assessment?: Assessment,
): string {
  const lines: string[] = []
  lines.push('# 请阿藏为这次禅修心得点评')
  lines.push('')
  lines.push('用阿藏的路由（模式二语义匹配／模式三问题解决匹配）选一位最对口的佛菩萨或禅宗祖师，')
  lines.push('用他自己在 Skill 里的声音回答，并给出：**有问题的地方 / 解决办法 / 做得好的地方**。')
  lines.push('引语要带档号；材料没覆盖的，点破盲区，不要编。')
  lines.push('')
  lines.push('## 我的记录')
  for (const f of NOTE_FIELDS) {
    const v = (note.texts[f] ?? '').trim()
    if (v) lines.push(`- ${f === 'feeling' ? '感受' : f === 'confusion' ? '困惑' : f === 'question' ? '问题' : '体验'}：${v}`)
  }
  if (note.audio?.transcript?.trim()) {
    lines.push(`- 录音转写：${note.audio.transcript.trim()}`)
  }
  if (note.selfRating !== null) {
    lines.push(`- 自评：${note.selfRating}（1–5）`)
  }
  lines.push('')
  if (assessment) {
    lines.push('## 本次观测（系统从仪轨数据推得）')
    for (const f of factsFrom(assessment)) lines.push(`- ${f}`)
    lines.push('')
  }
  lines.push('## App 的离线初选（供你复核，可改）')
  lines.push(`- 主答：${review.figureTitle}（${review.figureRank}）· ${review.figureIdentity}`)
  lines.push(`- 理由：${review.reason}`)
  if (review.alternates.length > 0) {
    lines.push(`- 备选：${review.alternates.map((a) => `${a.title}（${a.why}）`).join('、')}`)
  }
  lines.push(`- 命中的主题：${review.topics.join('、') || '（未命中）'}`)
  lines.push('')
  lines.push('请按你的规矩回答。')
  return lines.join('\n')
}
