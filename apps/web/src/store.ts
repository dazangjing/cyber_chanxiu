/**
 * 本地存储
 *
 * 只存必要的：日程配置、会话状态。不存任何用于追踪的标识。
 */
import type {
  Session, SessionPlan, TempleProfile, HistoryEntry, StorageAdapter,
  ZenNote, ReviewStore,
} from '../../../packages/core/src/index.ts'
import { REVIEW_KEY, REVIEW_DONE_KEY, getUnit } from '../../../packages/core/src/index.ts'

const KEY_PLAN = 'chanxiu.plan'
const KEY_SESSION = 'chanxiu.session'
const KEY_SETTINGS = 'chanxiu.settings'
const KEY_PROFILE = 'chanxiu.profile'
const KEY_HISTORY = 'chanxiu.history'
const KEY_NOTES = 'chanxiu.notes'

export interface Settings {
  /** 已完成首次设置 */
  onboarded: boolean
  /** 禅七天数 */
  days: number
  /** 模式：monastic 寺院同款 / lay 家庭 / fragment 碎片时间 */
  mode: 'monastic' | 'lay' | 'fragment'
  /** 旁白级别 */
  narration: 'full' | 'terse' | 'silent'
  /** 声音总开关 */
  sound: boolean
  /** 震动开关 */
  vibration: boolean
  /** 是否把评估写入历史 */
  recordHistory: boolean
  /** 是否已读过录音说明（不再重复提示） */
  recordingConsented: boolean
  /** 大模型服务地址（OpenAI 兼容，如 http://127.0.0.1:11434/v1）；空则只做离线初评 */
  llmBaseUrl: string
  /** 大模型密钥（本地服务可留空） */
  llmApiKey: string
  /** 模型名 */
  llmModel: string
  /** 仪轨开始时是否出声 */
  voice: boolean
  /** 语速（0.6–1.4） */
  voiceRate: number
  /** 音色：空 = 系统语音；否则是 OpenAI TTS 音色名 */
  voiceName: string
  /** TTS 模型（OpenAI 兼容服务用） */
  voiceModel: string
  /** 播报引擎：本地离线 / 系统语音 / OpenAI 兼容远程 */
  voiceEngine: 'local' | 'system' | 'openai'
}

export const DEFAULT_SETTINGS: Settings = {
  // 首次打开直接进首页，不再有必须走完的向导。
  // 这个标记只说明「已经用过」，用于将来做升级提示。
  onboarded: true,
  days: 3,
  mode: 'monastic',
  narration: 'full',
  sound: true,
  vibration: true,
  recordHistory: true,
  recordingConsented: false,
  llmBaseUrl: '',
  llmApiKey: '',
  llmModel: '',
  voice: true,
  voiceRate: 0.85,
  voiceName: 'nova',
  voiceModel: 'tts-1',
  voiceEngine: 'local',
}

function safeGet(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function safeSet(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch {
    /* 隐私模式下 localStorage 不可用，降级为不持久化 */
  }
}

export function loadSettings(): Settings {
  const raw = safeGet(KEY_SETTINGS)
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s: Settings): void {
  safeSet(KEY_SETTINGS, JSON.stringify(s))
}

export function loadPlan(): SessionPlan | null {
  const raw = safeGet(KEY_PLAN)
  if (!raw) return null
  try {
    const plan = JSON.parse(raw) as SessionPlan
    // 单元的解释文字随版本更新；用当前内置单元覆盖旧存档里的副本，
    // 否则改过的说明要等重新排一次日程才生效。
    for (const ev of plan.events) {
      const fresh = getUnit(ev.unit.id)
      if (fresh) ev.unit = fresh
    }
    return plan
  } catch {
    return null
  }
}

export function savePlan(p: SessionPlan): void {
  safeSet(KEY_PLAN, JSON.stringify(p))
}

export function loadSession(): Session | null {
  const raw = safeGet(KEY_SESSION)
  if (!raw) return null
  try {
    return JSON.parse(raw) as Session
  } catch {
    return null
  }
}

export function saveSession(s: Session): void {
  safeSet(KEY_SESSION, JSON.stringify(s))
}

/** 结束这一回：清掉落盘的会话，首页回到未开始状态 */
export function clearSession(): void {
  try { localStorage.removeItem(KEY_SESSION) } catch { /* 存储不可用时忽略 */ }
}

export function loadProfileId(): string | null {
  return safeGet(KEY_PROFILE)
}

export function saveProfileId(id: string): void {
  safeSet(KEY_PROFILE, id)
}

/** 适配 core 的 StorageAdapter 接口 */
export const localStorageAdapter: StorageAdapter = {
  async get<T>(key: string): Promise<T | null> {
    const raw = safeGet(key)
    if (raw === null) return null
    try {
      return JSON.parse(raw) as T
    } catch {
      return null
    }
  },
  async set<T>(key: string, value: T): Promise<void> {
    safeSet(key, JSON.stringify(value))
  },
  async remove(key: string): Promise<void> {
    try {
      globalThis.localStorage?.removeItem(key)
    } catch {
      /* ignore */
    }
  },
  async keys(): Promise<string[]> {
    const out: string[] = []
    try {
      for (let i = 0; i < (globalThis.localStorage?.length ?? 0); i++) {
        const k = globalThis.localStorage?.key(i)
        if (k) out.push(k)
      }
    } catch {
      /* ignore */
    }
    return out
  },
}

/** 读取禅修历史 */
export function loadHistory(): HistoryEntry[] {
  const raw = safeGet(KEY_HISTORY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((e) => e && e.id && e.assessment)
  } catch {
    return []
  }
}

/** 读取手记（按会话 id 索引） */
export function loadNotes(): Record<string, ZenNote> {
  const raw = safeGet(KEY_NOTES)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const out: Record<string, ZenNote> = {}
    for (const [k, v] of Object.entries(parsed as Record<string, ZenNote>)) {
      if (v && typeof v === 'object' && v.sessionId && v.texts) out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

export function saveNotes(notes: Record<string, ZenNote>): void {
  safeSet(KEY_NOTES, JSON.stringify(notes))
}

/**
 * 读取点评（按会话 id 索引）
 *
 * 与手记同构：点评是可选的附加内容，单独存储，老数据无需迁移。
 */
export function loadReviews(): ReviewStore {
  const raw = safeGet(REVIEW_KEY)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const out: ReviewStore = {}
    for (const [k, v] of Object.entries(parsed as ReviewStore)) {
      if (v && typeof v === 'object' && v.sessionId && v.figureId) out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

export function saveReviews(reviews: ReviewStore): void {
  safeSet(REVIEW_KEY, JSON.stringify(reviews))
}

/** 读取「上次留下的事」的了结标记 */
export function loadReviewDone(): Record<string, boolean> {
  const raw = safeGet(REVIEW_DONE_KEY)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const out: Record<string, boolean> = {}
    for (const [k, v] of Object.entries(parsed as Record<string, boolean>)) {
      if (v === true) out[k] = true
    }
    return out
  } catch {
    return {}
  }
}

export function saveReviewDone(done: Record<string, boolean>): void {
  safeSet(REVIEW_DONE_KEY, JSON.stringify(done))
}

/** 清除全部本地数据（档案页的"清除"用） */
export function clearAll(): void {
  for (const k of [
    KEY_PLAN, KEY_SESSION, KEY_SETTINGS, KEY_PROFILE, KEY_HISTORY, KEY_NOTES,
    REVIEW_KEY, REVIEW_DONE_KEY,
  ]) {
    try {
      globalThis.localStorage?.removeItem(k)
    } catch {
      /* ignore */
    }
  }
}
