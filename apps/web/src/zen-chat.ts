/**
 * 当机 · 问答页
 *
 * 一问一答的老样子：用户在下面写一句，上面回一句。
 * 回答者是一个佛教人物智能体——本地规则生成，不联网、不外传。
 */

export interface ZenMessage {
  role: 'user' | 'master'
  text: string
}

export interface ZenChatState {
  messages: ZenMessage[]
  draft: string
}

export interface ZenChatContext {
  state: ZenChatState
  view: HTMLElement
  $: (id: string) => HTMLElement | null
  esc: (s: string) => string
  render: () => void
}

/** 回答的人 */
const MASTER = '赵州'

const OPENING: ZenMessage = {
  role: 'master',
  text: '老僧在这里。有什么放不下的，说出来。',
}

interface Rule {
  keys: string[]
  reply: string
}

const RULES: Rule[] = [
  {
    keys: ['昏沉', '困', '睡', '打瞌睡', '没精神'],
    reply: '昏沉来时，莫与它斗。起身经行，走三五步，看看脚下。' +
      '脚一提一落，昏沉在哪里？',
  },
  {
    keys: ['散乱', '妄念', '念头', '静不下来', '杂念', '想东想西'],
    reply: '念头来了，不迎不送。它自己来，也自己走。' +
      '你只看着它，不必跟它走。跟得久了，才发现回头看的那一念，也是妄念。',
  },
  {
    keys: ['腿', '疼', '痛', '麻', '酸'],
    reply: '腿痛是身的事，不是心的事。先忍一忍，忍到尽头再动。' +
      '若实在忍不住，慢慢换腿——换的时候，知道自己在换。',
  },
  {
    keys: ['胸闷', '呼吸', '喘不上', '气短', '憋'],
    reply: '胸口紧，是心先紧了。把气呼尽，让它自己回来。' +
      '不要追着呼吸跑，是呼吸在照顾你。',
  },
  {
    keys: ['多久', '时间', '几个月', '几年', '进度', '没用', '没效果'],
    reply: '你问多久，老僧问你：此刻这一坐，坐了几分？' +
      '修行不论年月，只论当下这一念肯不肯照看。急，也是一种散乱。',
  },
  {
    keys: ['开悟', '见性', '成佛', '境界', '神通'],
    reply: '你要开悟，先把「要开悟」这一念放下。' +
      '吃茶去——茶凉了没有？',
  },
  {
    keys: ['害怕', '恐惧', '烦躁', '生气', '委屈', '难过', '想哭'],
    reply: '这些情绪，不必赶走。坐下来，让它坐着。' +
      '你看着它，它就不是你的主人。看久了，它自己会淡。',
  },
  {
    keys: ['坚持', '放弃', '不想坐', '懒'],
    reply: '不想坐时，就坐五分钟。五分钟过了，再说。' +
      '修行不是靠一股劲，是靠每天回来这一下。',
  },
  {
    keys: ['怎么坐', '方法', '姿势', '手', '眼'],
    reply: '身正，肩松，下巴微收，舌抵上颚。眼垂三分，看鼻端前一尺。' +
      '方法不在多，在肯用。',
  },
]

const FALLBACK = [
  '这一问，暂且搁着。先说说：问的时候，你在做什么？',
  '你说得有道理。只是道理不能当饭吃——坐下来，看看它。',
  '嗯。老僧听见了。再问一句：这个问题，是谁在问？',
  '茶还没凉，慢慢说。你心里真正想问的，是这一句吗？',
]

/** 生成一句回答（本地规则，按关键词匹配） */
export function replyOf(text: string): string {
  const t = text.trim()
  for (const r of RULES) {
    if (r.keys.some((k) => t.includes(k))) return r.reply
  }
  const n = t.length % FALLBACK.length
  return FALLBACK[n]
}

/** 发一句话，追加回答 */
export function sendZenMessage(ctx: ZenChatContext): void {
  const text = ctx.state.draft.trim()
  if (!text) return
  ctx.state.messages.push({ role: 'user', text })
  ctx.state.messages.push({ role: 'master', text: replyOf(text) })
  ctx.state.draft = ''
  ctx.render()
}

export function renderZenPage(ctx: ZenChatContext, esc: (s: string) => string): string {
  if (ctx.state.messages.length === 0) ctx.state.messages.push(OPENING)
  const bubbles = ctx.state.messages.map((m) => {
    if (m.role === 'master') {
      return `<div class="zc-row is-master">
        <div class="zc-who">${MASTER}</div>
        <div class="zc-text">${esc(m.text)}</div>
      </div>`
    }
    return `<div class="zc-row is-user">
      <div class="zc-text">${esc(m.text)}</div>
    </div>`
  }).join('')

  return `
    <div class="zc-page">
      <div class="sec-title">当机</div>
      <div class="zc-list" id="zc-list">${bubbles}</div>
      <div class="zc-input">
        <div class="zc-bar">
          <input class="zc-field" id="zc-draft" type="text" enterkeyhint="send"
            value="${esc(ctx.state.draft)}" placeholder="问一句">
          <button class="zc-send" id="btn-zc-send" aria-label="发送">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M12 19V6M6 12l6-6 6 6" fill="none" stroke="currentColor"
                stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>`
}

export function bindZenChat(ctx: ZenChatContext): void {
  const $ = ctx.$
  const list = $('zc-list')
  if (list) list.scrollTop = list.scrollHeight

  const ta = $('zc-draft') as HTMLInputElement | null
  ta?.addEventListener('input', () => {
    ctx.state.draft = ta.value
  })
  $('btn-zc-send')?.addEventListener('click', () => sendZenMessage(ctx))
  ta?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendZenMessage(ctx)
    }
  })
}
