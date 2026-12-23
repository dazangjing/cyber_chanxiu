/**
 * 禅修心得点评 · 领域模块
 *
 * 对应 ADR-008：禅修结束后记一笔，由「人物语料 + 观测事实」合成一份点评。
 *
 * 本模块是**离线**的：路由与点评都不联网、不调用大模型。
 * 路由方式仿照阿藏（佛经人物库的路由 Skill）：
 *   - 模式二（语义匹配）：按人物的法门/关键词对上手记里的困惑
 *   - 模式三（问题解决匹配）：按仪轨观测到的问题找最能对症的人物
 * 语料取自 `data/review-figures.ts`（自 buddhist_figures_skill 的人物材料逐字索引）。
 *
 * 边界：
 *   - 只引用材料里有的；材料没覆盖的，明说「未及」，不下断语
 *   - 只陈述事实，不下评价词（沿用 ADR-006 的口径）
 *   - 只与自己比，不与他人比
 */
import { TOPIC_SYNONYMS } from './topics.js'
                                                                 
import { NOTE_FIELDS, NOTE_FIELD_LABELS } from './types.js'
import { noteText } from './notes.js'
import {
  REVIEW_FIGURES,
                    
                    
} from './data/review-figures.js'
import {
  applyModelReview, buildDelegation, buildReviewMessages, factsFrom,
  parseModelReview, REVIEW_RULES,
                                            
} from './review-llm.js'

export { REVIEW_FIGURES }
                                          
export { TOPIC_SYNONYMS }

// 大模型部分与委托书在 review-llm.ts；这里转出去，调用方只认一个入口
export {
  applyModelReview, buildDelegation, buildReviewMessages, factsFrom,
  parseModelReview, REVIEW_RULES,
}
                                               

// ─────────────────────────────────────────────────────────────
// 主题同义（用户说口语，语料用术语，中间过一道表）
// ─────────────────────────────────────────────────────────────


/** 观测维度 → 主题（把系统看到的事翻译成用户的话） */
const DIMENSION_TOPICS                           = {
  不落昏沉: ['昏沉'],
  不掉举: ['掉举', '专注'],
  行住坐卧: ['姿势', '威仪'],
  如法而行: ['准点', '时间'],
  警策当机: ['昏沉'],
  不断: ['坚持', '精进'],
}

/** 维度状态 → 权重（只用于「这条观测有多值得说」） */
const STATE_WEIGHT                         = {
  安: 1, 略: 2, 昏: 3, 乱: 3, 缺: 1,
}

// ─────────────────────────────────────────────────────────────
// 点评的数据形状
// ─────────────────────────────────────────────────────────────

/** 点评里的一条 */
                              
                              
               
             
                
           
                 
             
              
              
                 
 

/** 一份点评 */
                            
                 
                   
             
                   
                
                  
               
                     
           
                    
              
                        
             
                
               
                       
             
                         
               
                       
                
                
             
                                                               
                     
                   
              
                  
                        
                 
 

/** 路由候选 */
                                  
                      
               
                       
                
 

// ─────────────────────────────────────────────────────────────
// 文本分析
// ─────────────────────────────────────────────────────────────

/** 一段文本的出处权重：说得越具体的地方，越像真问题 */
function fieldWeights(note         )                                          {
  const out                                          = []
  for (const f of NOTE_FIELDS) {
    const v = (note.texts[f] ?? '').trim()
    if (v) out.push({ text: v, weight: f === 'confusion' || f === 'question' ? 3 : 1.6 })
  }
  const t = (note.audio?.transcript ?? '').trim()
  if (t) out.push({ text: t, weight: 1.4 })
  return out
}

/**
 * 命中主题。
 *
 * 词表里的 `!词` 是**排除词**：文本里出现它，这一整条就不算命中。
 * 用来处理中文单字的歧义——「困」既是犯困，也是「困难」；
 * 「难」既是难，也是「难过」。宁可漏一次，也不误配一位师父。
 *
 * @returns 主题 → 权重（权重越大＝用户越明确在讲这件事）
 */
export function detectTopics(note         )                      {
  const parts = fieldWeights(note)
  const hits = new Map                ()
  for (const [topic, words] of Object.entries(TOPIC_SYNONYMS)) {
    const excludes = words.filter((w) => w.startsWith('!'))
    const plain = words.filter((w) => !w.startsWith('!'))
    let w = 0
    for (const p of parts) {
      // 排除词命中：不计入这一条
      if (excludes.some((x) => p.text.includes(x.slice(1)))) continue
      for (const word of plain) {
        if (p.text.includes(word)) {
          w += p.weight
          break
        }
      }
    }
    if (w > 0) hits.set(topic, w)
  }
  return hits
}

/** 用户自述里出现、但主题表没接住的说法（用于点明「材料未及」） */
function unmatchedPhrases(note         , known             )           {
  const text = noteText(note)
  if (!text) return []
  const out           = []
  for (const p of partsOf(text)) {
    if (p.length < 2) continue
    if (known.has(p)) continue
    out.push(p)
  }
  return out
}

function partsOf(text        )           {
  return text
    .split(/[，。！？；、\n\r,.!?;:\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

// ─────────────────────────────────────────────────────────────
// 观测事实
// ─────────────────────────────────────────────────────────────

/** 观测里最值得说的几条（状态偏差最大的优先） */
function notableObservations(assessment                        )           {
  if (!assessment) return []
  return assessment.dimensions
    .filter((d) => d.state === '昏' || d.state === '乱' || d.state === '略')
    .sort(
      (a, b) =>
        (STATE_WEIGHT[b.state] ?? 0) - (STATE_WEIGHT[a.state] ?? 0),
    )
    .map((d) => `${d.label}·${d.state}　${d.detail}`)
}

/**
 * 找与某条原话对得上的观测事实。
 *
 * 只有当观测的主题与这条的主题相干时才贴——
 * 把「警策当机乱」贴到「念佛皮面」那条上，是张冠李戴，宁可不贴。
 */
function observationFor(s              , assessment                        )                     {
  if (!assessment) return undefined
  const sw = TOPIC_SYNONYMS[s.topic] ?? [s.topic]
  for (const d of assessment.dimensions) {
    const topics = DIMENSION_TOPICS[d.key] ?? []
    const hit = topics.some((t) => sw.includes(t) || t === s.topic)
    if (!hit) continue
    // 只取「有偏差」的观测；状态正常的没必要贴
    if (d.state === '安') continue
    return `${d.label}·${d.state}　${d.detail}`
  }
  return undefined
}

// ─────────────────────────────────────────────────────────────
// 路由（阿藏式：法门对口优先）
// ─────────────────────────────────────────────────────────────

/**
 * 选人。
 *
 * 判据（与阿藏一致）：**法门对口优先于提及量**——
 * 一个人物能不能对上手记里这件事，比他名气大不大重要。
 */
export function routeFigures(
  note         ,
  assessment             ,
)                    {
  const topics = detectTopics(note)
  const text = noteText(note)
  const obsTopics = observationTopics(assessment)

  const candidates                    = REVIEW_FIGURES.map((figure) => {
    const said           = []
    /** 主题 → 命中说法（同一主题只留一条，免得理由里啰嗦） */
    const topicHits = new Map                ()
    let score = 0

    // 人物关键词直接命中手记
    for (const kw of figure.keywords) {
      if (kw && text.includes(kw)) {
        score += 2
        const line = `你提到「${kw}」`
        if (!said.includes(line)) said.push(line)
      }
    }

    // 主题命中：人物覆盖该主题（关键词落在同义组内，或语料的 topic 就是它）
    for (const [topic, weight] of topics) {
      const covers = figureCoversTopic(figure, topic)
      if (!covers) continue
      score += weight * 1.5
      if (!topicHits.has(topic)) topicHits.set(topic, `你问的是「${topic}」`)
    }

    // 观测命中：系统看到的问题该找谁
    for (const [topic, weight] of obsTopics) {
      if (!figureCoversTopic(figure, topic)) continue
      score += weight * 1.2
      if (!topicHits.has(topic)) topicHits.set(topic, `本次观测到「${topic}」`)
    }

    // 语料覆盖加成：这个人手里有没有能对上号的原话
    const covered = figure.sayings.filter((s) => relevantSaying(s, topics, obsTopics)).length
    if (covered > 0) {
      score += Math.min(3, covered * 0.6)
    }

    const hits = dedupe([...said, ...topicHits.values()])
    return { figure, score: round2(score), hits }
  })

  return candidates
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || a.figure.title.localeCompare(b.figure.title))
}

/** 观测 → 主题权重 */
function observationTopics(assessment                        )                      {
  const out = new Map                ()
  if (!assessment) return out
  for (const d of assessment.dimensions) {
    const w = STATE_WEIGHT[d.state] ?? 1
    for (const t of DIMENSION_TOPICS[d.key] ?? []) {
      out.set(t, Math.max(out.get(t) ?? 0, w))
    }
  }
  return out
}

/**
 * 人物是否覆盖该主题。
 *
 * 语料带两层标签（见 data/review-figures.ts）：
 *   - `topic`  逐条精写的标签（「坐昏行掉」），给人读
 *   - `topics` 标准主题（「昏沉」「掉举」），给机器匹配
 * 路由以标准主题为主键，精写标签只作补充。
 */
function figureCoversTopic(figure              , topic        )          {
  const words = TOPIC_SYNONYMS[topic] ?? [topic]
  for (const kw of figure.keywords) {
    if (kw === topic) return true
    if (words.includes(kw)) return true
    for (const w of words) {
      if (kw.includes(w) || w.includes(kw)) return true
    }
  }
  for (const s of figure.sayings) {
    // 标准主题直接命中
    if (s.topics?.includes(topic)) return true
    // 精写标签命中，或经同义表转到标准主题
    if (s.topic === topic) return true
    for (const st of s.topics ?? []) {
      if (st === topic) return true
      if ((TOPIC_SYNONYMS[st] ?? []).includes(topic)) return true
    }
    const sw = TOPIC_SYNONYMS[s.topic] ?? []
    if (sw.includes(topic)) return true
  }
  for (const d of figure.domains) {
    if (d.includes(topic) || topic.includes(d)) return true
  }
  return false
}

/** 这条原话与当前主题是否相关 */
function relevantSaying(
  s              ,
  topics                     ,
  obsTopics                     ,
)          {
  const sw = TOPIC_SYNONYMS[s.topic] ?? []
  // 标准主题优先：这一条能不能用，看它的标准主题对不对得上
  for (const t of topics.keys()) {
    if (s.topics?.includes(t)) return true
    if (s.topic === t) return true
    if (sw.includes(t)) return true
    if (TOPIC_SYNONYMS[t]?.some((w) => sw.includes(w))) return true
  }
  for (const t of obsTopics.keys()) {
    if (s.topics?.includes(t)) return true
    if (s.topic === t) return true
    if (sw.includes(t)) return true
  }
  return false
}

// ─────────────────────────────────────────────────────────────
// 合成点评
// ─────────────────────────────────────────────────────────────

/**
 * 合成一份点评。
 *
 * 结构照用户要的三件事：**有问题的地方 / 解决办法 / 做得好的地方**，
 * 外加路由理由、材料未及、下次注意。
 *
 * @param preferFigureId 指定主答人物（用户换选时用）；不给则由路由决定
 */
export function buildReview(
  note         ,
  assessment             ,
  now         = Date.now(),
  preferFigureId         ,
)            {
  const topics = detectTopics(note)
  const obsTopics = observationTopics(assessment)
  const candidates = routeFigures(note, assessment)
  const obs = notableObservations(assessment)

  // 主答：指定的人物优先，否则取得分最高者；
  // 一个都没命中时用库里第一位（并在理由里说明）
  const preferred = preferFigureId
    ? candidates.find((c) => c.figure.id === preferFigureId)
    : undefined
  const primary = preferred ?? candidates[0]
  const figure = preferred?.figure ?? primary?.figure ?? REVIEW_FIGURES[0]
  const alternates = candidates
    .filter((c) => c.figure.id !== figure.id)
    .slice(0, 2)

  const relevant = figure.sayings.filter((s) => relevantSaying(s, topics, obsTopics))
  /**
   * 取某个语气的引文。
   *
   * 池里没有这个语气时，退回该人物的**全部**引文——
   * 否则「做得好的地方」会因为切题引文全是 critique 而整段空掉。
   * 「肯定」不一定切题，但总得说得出做得好在哪里。
   */
  const byTone = (tone                      , pool                )                 => {
    const t = pool.filter((s) => s.tone === tone)
    if (t.length > 0) return t
    return figure.sayings.filter((s) => s.tone === tone)
  }

  /**
   * 同一条原话只出一遍。
   *
   * 新旧两批语料来自同一批人物材料，个别地方会把同一句截成两截
   * （例如「念佛生死心」引全句、「生死心」引前半句）——
   * 面板里出现两遍近似原话，会让人以为说了两遍。
   * 判据：引文互相包含，或同出处且正文相同。
   */
  const dedupe = (points               )                => {
    const out                = []
    for (const p of points) {
      const key = p.quote ?? p.fact ?? ''
      if (!key) continue
      const dup = out.some((q) => {
        const k = q.quote ?? q.fact ?? ''
        if (!k) return false
        return k === key || k.includes(key) || key.includes(k)
      })
      if (!dup) out.push(p)
    }
    return out
  }

  // 有问题的地方
  // 观测事实按**主题**贴，不按下标——贴错了就成了张冠李戴
  const critiquePool = relevant.length > 0 ? relevant : figure.sayings
  const issues                = dedupe(
    byTone('critique', critiquePool)
      .slice(0, 6)
      .map((s) => ({
        fact: observationFor(s, assessment),
        quote: s.quote,
        source: s.source,
        gist: s.gist,
      })),
  ).slice(0, 3)

  // 办法
  const remedyPool = relevant.length > 0 ? relevant : figure.sayings
  const remedies                = dedupe(
    byTone('remedy', remedyPool)
      .slice(0, 6)
      .map((s) => ({
        quote: s.quote,
        source: s.source,
        gist: s.gist,
        action: s.action,
      })),
  ).slice(0, 3)

  // 做得好的地方（先认下自述里实在的善处，再引人物的肯定）
  const merits                = []
  const selfMerit = selfMeritFact(note)
  if (selfMerit) merits.push({ fact: selfMerit, gist: '这一条你做到了，继续持守。' })
  for (const s of byTone('affirm', critiquePool).slice(0, 2)) {
    merits.push({
      quote: s.quote,
      source: s.source,
      gist: s.gist,
    })
  }
  const uniqueMerits = dedupe(merits)

  // 材料未及
  const gaps = detectGaps(note, topics)

  const carry = remedies.find((r) => r.action)?.action ?? remedies[0]?.gist ?? ''
  return {
    sessionId: note.sessionId,
    createdAt: now,
    figureId: figure.id,
    figureTitle: figure.title,
    figureRank: figure.rank,
    figureIdentity: figure.identity,
    reason: primary
      ? `${reasonLine(primary.hits)}——${figure.title}的法门正对这一路。`
      : `你写的内容，库里没有直接对得上的法门；先由${figure.title}从最基本处说起。`,
    issues,
    remedies,
    merits: uniqueMerits,
    gaps,
    alternates: alternates.map((c) => ({
      id: c.figure.id,
      title: c.figure.title,
      why: c.hits[0] ?? '同一位格，可换他再看',
    })),
    carryOver: clip(carry, 46),
    topics: [...topics.keys()],
    facts: factsFrom(assessment),
  }
}

/**
 * 自述里实在的善处（只认具体做过的事）
 *
 * 返回的是一句**事实**，不是人物原话——所以放在 `fact` 而不是 `quote`：
 * 面板分「人物说的」和「观测到的」两层，混在一起就分不清了。
 */
function selfMeritFact(note         )                {
  const t = (note.texts.feeling ?? '').trim()
  const e = (note.texts.experience ?? '').trim()
  if (t.length >= 4) return `你写：${t.slice(0, 60)}`
  if (e.length >= 4) return `你写：${e.slice(0, 60)}`
  return null
}

/** 手记里提到、但材料没有覆盖的说法 */
function detectGaps(note         , topics                     )           {
  const covered = new Set        ()
  for (const t of topics.keys()) {
    for (const w of TOPIC_SYNONYMS[t] ?? []) covered.add(w)
  }
  const phrases = unmatchedPhrases(note, covered)
  const out           = []
  for (const p of phrases) {
    if (p.length < 4 || p.length > 24) continue
    if (out.some((o) => o.includes(p))) continue
    out.push(p)
    if (out.length >= 2) break
  }
  return out.map((p) => `你提到的「${p}」，材料未及——本库人物材料里没有对得上的语料，这里不下断语。`)
}

// ─────────────────────────────────────────────────────────────
// 修学账（日积月累）
// ─────────────────────────────────────────────────────────────

/** 待办：每次点评留下的一条「下次注意」 */
                            
                           
            
             
            
           
              
             
               
 

/** 修学账的汇总 */
                                  
             
                 
               
              
                 
                
             
                                                    
             
                      
             
                      
 

/** 日期键（YYYY-MM-DD） */
function dayKey(ts        )         {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function pad(n        )         {
  return String(n).padStart(2, '0')
}

/**
 * 修学账。
 *
 * 只数自己的事：写了几篇、连着写了几天、哪些题目反复出现、
 * 上次留了什么还没了。
 * 不打分、不排名、不与他人比（ADR-006 的口径）。
 */
export function practiceSummary(
  reviews             ,
  done                          = {},
)                  {
  const sorted = [...reviews].sort((a, b) => a.createdAt - b.createdAt)
  const days = new Set(sorted.map((r) => dayKey(r.createdAt)))
  const topicCount = new Map                ()
  for (const r of sorted) {
    for (const t of r.topics) topicCount.set(t, (topicCount.get(t) ?? 0) + 1)
  }
  const topTopics = [...topicCount.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic))
    .slice(0, 5)

  const carries              = sorted
    .filter((r) => r.carryOver.trim().length > 0)
    .map((r) => ({
      id: r.sessionId,
      at: r.createdAt,
      text: r.carryOver,
      done: done[r.sessionId] === true,
    }))

  return {
    reviews: sorted.length,
    days: days.size,
    streak: streakOf(sorted.map((r) => r.createdAt)),
    topTopics,
    pending: carries.filter((c) => !c.done).reverse(),
    settled: carries.filter((c) => c.done).reverse(),
  }
}

/** 连续记录天数（从最近一次往回数） */
function streakOf(times          )         {
  if (times.length === 0) return 0
  const days           = []
  for (const t of times) {
    const k = dayKey(t)
    if (!days.includes(k)) days.push(k)
  }
  days.sort()
  let streak = 1
  for (let i = days.length - 1; i > 0; i--) {
    const prev = new Date(`${days[i - 1]}T00:00:00`).getTime()
    const cur = new Date(`${days[i]}T00:00:00`).getTime()
    const diff = Math.round((cur - prev) / 86400000)
    if (diff === 1) streak += 1
    else break
  }
  return streak
}

// ─────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────
// 存储
// ─────────────────────────────────────────────────────────────

export const REVIEW_KEY = 'chanxiu.reviews'
export const REVIEW_DONE_KEY = 'chanxiu.reviewDone'

/** 点评的存储形状：sessionId → 点评 */
                                                   

export function reviewOf(store             , sessionId        )                        {
  return store[sessionId]
}

/** 存一份点评（同 id 覆盖） */
export function attachReview(store             , review           )              {
  return { ...store, [review.sessionId]: review }
}

/** 导出格式 */
                               
                           
                
                      
 

export function exportReviews(store             )               {
  return {
    format: 'chanxiu.reviews',
    version: '1.0',
    reviews: Object.values(store).sort((a, b) => a.createdAt - b.createdAt),
  }
}

export function importReviews(raw         )              {
  const out              = {}
  const doc = raw                         
  if (!doc || doc.format !== 'chanxiu.reviews' || !Array.isArray(doc.reviews)) return out
  for (const r of doc.reviews) {
    if (!r || !r.sessionId || !r.figureId) continue
    out[r.sessionId] = r
  }
  return out
}

// ─────────────────────────────────────────────────────────────
// 小工具
// ─────────────────────────────────────────────────────────────

function round2(n        )         {
  return Math.round(n * 100) / 100
}

function dedupe(xs          )           {
  const out           = []
  for (const x of xs) {
    if (!out.includes(x)) out.push(x)
  }
  return out
}

/** 截断过长的一句（待办栏位窄，太长会挤掉按钮） */
function clip(s        , n        )         {
  const t = s.trim()
  return t.length <= n ? t : t.slice(0, n - 1) + '…'
}

/**
 * 路由理由的措辞。
 *
 * 线索要立体：光说「本次观测到昏沉」像机器报表，
 * 掺上手记里的一句原话，才像人在接你的话。
 */
function reasonLine(hits          )         {
  const kinds = ['你提到', '你问的是', '本次观测到']
  const picked           = []
  for (const k of kinds) {
    const h = hits.find((x) => x.startsWith(k))
    if (h && !picked.includes(h) && picked.length < 2) picked.push(h)
  }
  if (picked.length === 0) return hits.slice(0, 2).join('，')
  return picked.join('，')
}
