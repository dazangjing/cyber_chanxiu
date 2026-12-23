/**
 * 禅修手记
 *
 * 对应 ADR-007：手记挂在历史条目上，由用户主动在档案页记录。
 *
 * 原则：
 *   - 文字输入永远可用（兜底）
 *   - 录音可选
 *   - 转写可选，失败不影响其它
 *   - 跨端一致：本文件不含任何平台 API
 */
             
                                                       
                   
import { NOTE_FIELDS, isNoteEmpty } from './types.js'

// ─────────────────────────────────────────────────────────────
// 构造与校验
// ─────────────────────────────────────────────────────────────

export const MAX_TEXT_LENGTH = 2000
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024      // 单条 10MB
export const MAX_AUDIO_COUNT = 20                    // 保留最近 20 条

export function emptyTexts()            {
  return { feeling: '', confusion: '', question: '', experience: '' }
}

export function emptyNote(sessionId        , now        )          {
  return {
    sessionId,
    createdAt: now,
    texts: emptyTexts(),
    selfRating: null,
    audio: null,
  }
}

/**
 * 校验手记。
 * 返回问题列表，空数组表示通过。
 */
export function validateNote(note         )           {
  const problems           = []

  if (!note.sessionId) problems.push('缺会话 id')

  for (const f of NOTE_FIELDS) {
    const v = note.texts[f]
    if (typeof v !== 'string') {
      problems.push(`${f} 不是字符串`)
    } else if (v.length > MAX_TEXT_LENGTH) {
      problems.push(`${f} 超过 ${MAX_TEXT_LENGTH} 字`)
    }
  }

  if (note.selfRating !== null) {
    const r = note.selfRating
    if (!Number.isInteger(r) || r < 1 || r > 5) {
      problems.push('自评分须为 1~5 的整数')
    }
  }

  if (note.audio) {
    if (note.audio.bytes > MAX_AUDIO_BYTES) {
      problems.push(`录音超过 ${Math.round(MAX_AUDIO_BYTES / 1024 / 1024)}MB 上限`)
    }
    if (note.audio.durationMs < 0) problems.push('录音时长为负')
    if (note.audio.transcriptStatus === 'done' && !note.audio.transcript.trim()) {
      problems.push('标记为已转写但文本为空')
    }
  }

  return problems
}

/** 裁剪过长文本（保存前的温和处理） */
export function normalizeNote(note         )          {
  const texts = { ...note.texts }
  for (const f of NOTE_FIELDS) {
    texts[f] = (texts[f] ?? '').slice(0, MAX_TEXT_LENGTH)
  }
  return { ...note, texts }
}

/** 是否为空手记 */
export { isNoteEmpty }

/** 提取手记的纯文本（用于导出与检索） */
export function noteText(note         )         {
  const parts           = []
  for (const f of NOTE_FIELDS) {
    const v = note.texts[f]?.trim()
    if (v) parts.push(v)
  }
  const t = note.audio?.transcript?.trim()
  if (t) parts.push(t)
  return parts.join('\n')
}

/** 手记里有多少字（不含录音转写） */
export function noteLength(note         )         {
  return NOTE_FIELDS.reduce((s, f) => s + (note.texts[f]?.trim().length ?? 0), 0)
}

/** 自评分的描述（用中性语汇，不作评价） */
export const RATING_LABELS                             = {
  1: '一　未得力',
  2: '二　力有未逮',
  3: '三　如法而行',
  4: '四　稍得相应',
  5: '五　轻安绵密',
}

export function ratingLabel(r                   )         {
  return r === null ? '' : RATING_LABELS[r]
}

// ─────────────────────────────────────────────────────────────
// 音频元数据
// ─────────────────────────────────────────────────────────────

export function audioMeta(
  id        ,
  blob      ,
  durationMs        ,
  transcript        ,
  transcriptStatus                               ,
  createdAt        ,
)            {
  return {
    id,
    durationMs: Math.max(0, Math.round(durationMs)),
    mime: blob.type || 'audio/webm',
    createdAt,
    transcript: transcript.trim(),
    transcriptStatus,
    bytes: blob.size,
  }
}

/** 录音时长的人话表述 */
export function durationLabel(ms        )         {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} 秒`
  const m = Math.floor(s / 60)
  const r = s % 60
  return r ? `${m} 分 ${r} 秒` : `${m} 分`
}

// ─────────────────────────────────────────────────────────────
// 与历史条目的关联
// ─────────────────────────────────────────────────────────────

/**
 * 把手记挂到历史条目上。
 *
 * 历史条目（HistoryEntry）不含 notes 字段——手记是可选的附加内容，
 * 单独存储，通过 sessionId 关联。这样历史 JSON 保持轻量，
 * 且未记录手记的老条目无需迁移。
 */
                                   
                                
 

export function attachNote(
  store                  ,
  note         ,
)                   {
  if (isNoteEmpty(note)) return store
  const problems = validateNote(note)
  if (problems.length > 0) {
    throw new Error(`手记不合法：${problems.join('; ')}`)
  }
  return { notes: { ...store.notes, [note.sessionId]: normalizeNote(note) } }
}

export function noteOf(
  store                  ,
  sessionId        ,
)                      {
  return store.notes[sessionId]
}

/** 找出有录音的条目（用于存储上限管理） */
export function entriesWithAudio(
  notes                         ,
)            {
  return Object.values(notes)
    .filter((n) => n.audio)
    .sort((a, b) => b.audio .createdAt - a.audio .createdAt)
}

/**
 * 超出上限时给出应清理的 id 列表。
 * 保留最近 MAX_AUDIO_COUNT 条，其余建议清理。
 */
export function audioOverflow(
  notes                         ,
)           {
  const withAudio = entriesWithAudio(notes)
  if (withAudio.length <= MAX_AUDIO_COUNT) return []
  return withAudio
    .slice(MAX_AUDIO_COUNT)
    .map((n) => n.audio .id)
}

/**
 * 移除指定的录音。
 *
 * 同时把手记里的音频引用置空——文字记录要保留，
 * 否则删了音频会让那一条手记变成无内容的空壳。
 */
export function removeAudio(
  notes                         ,
  audioIds          ,
)                          {
  const drop = new Set(audioIds)
  const out                          = {}
  for (const [k, n] of Object.entries(notes)) {
    if (n.audio && drop.has(n.audio.id)) {
      out[k] = { ...n, audio: null }
    } else {
      out[k] = n
    }
  }
  return out
}

/** 音频占用统计（字节） */
                             
             
               
             
               
                
                  
 

export function audioUsage(notes                         )             {
  const withAudio = entriesWithAudio(notes)
  const bytes = withAudio.reduce((s, n) => s + (n.audio?.bytes ?? 0), 0)
  return {
    count: withAudio.length,
    bytes,
    overflow: Math.max(0, withAudio.length - MAX_AUDIO_COUNT),
  }
}

/** 字节数的人话表述 */
export function bytesLabel(bytes        )         {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(0)} KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(1)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}

// ─────────────────────────────────────────────────────────────
// 导出格式（跨端可互换）
// ─────────────────────────────────────────────────────────────

                             
                         
                
                  
 

export function exportNotes(notes                         )             {
  return {
    format: 'chanxiu.notes',
    version: '1.0',
    notes: Object.values(notes).sort((a, b) => a.createdAt - b.createdAt),
  }
}

export function importNotes(raw         )                          {
  const out                          = {}
  const doc = raw                       
  if (!doc || doc.format !== 'chanxiu.notes' || !Array.isArray(doc.notes)) {
    return out
  }
  for (const n of doc.notes) {
    if (!n || !n.sessionId) continue
    if (validateNote(n).length > 0) continue
    out[n.sessionId] = normalizeNote(n)
  }
  return out
}
