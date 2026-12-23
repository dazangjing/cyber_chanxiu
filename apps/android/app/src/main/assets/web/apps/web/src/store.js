/**
 * 本地存储
 *
 * 只存必要的：日程配置、会话状态。不存任何用于追踪的标识。
 */
             
                                                                    
                       
                                            
import { REVIEW_KEY, REVIEW_DONE_KEY } from '../../../packages/core/src/index.js'

const KEY_PLAN = 'chanxiu.plan'
const KEY_SESSION = 'chanxiu.session'
const KEY_SETTINGS = 'chanxiu.settings'
const KEY_PROFILE = 'chanxiu.profile'
const KEY_HISTORY = 'chanxiu.history'
const KEY_NOTES = 'chanxiu.notes'

                           
                
                    
             
              
                                                  
                                       
             
                                        
              
                
             
                    
                  
                        
                          
                             
                                                                
                    
                       
                   
            
                  
 

export const DEFAULT_SETTINGS           = {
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
}

function safeGet(key        )                {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function safeSet(key        , value        )       {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch {
    /* 隐私模式下 localStorage 不可用，降级为不持久化 */
  }
}

export function loadSettings()           {
  const raw = safeGet(KEY_SETTINGS)
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw)                     ) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s          )       {
  safeSet(KEY_SETTINGS, JSON.stringify(s))
}

export function loadPlan()                     {
  const raw = safeGet(KEY_PLAN)
  if (!raw) return null
  try {
    return JSON.parse(raw)               
  } catch {
    return null
  }
}

export function savePlan(p             )       {
  safeSet(KEY_PLAN, JSON.stringify(p))
}

export function loadSession()                 {
  const raw = safeGet(KEY_SESSION)
  if (!raw) return null
  try {
    return JSON.parse(raw)           
  } catch {
    return null
  }
}

export function saveSession(s         )       {
  safeSet(KEY_SESSION, JSON.stringify(s))
}

export function loadProfileId()                {
  return safeGet(KEY_PROFILE)
}

export function saveProfileId(id        )       {
  safeSet(KEY_PROFILE, id)
}

/** 适配 core 的 StorageAdapter 接口 */
export const localStorageAdapter                 = {
  async get   (key        )                    {
    const raw = safeGet(key)
    if (raw === null) return null
    try {
      return JSON.parse(raw)     
    } catch {
      return null
    }
  },
  async set   (key        , value   )                {
    safeSet(key, JSON.stringify(value))
  },
  async remove(key        )                {
    try {
      globalThis.localStorage?.removeItem(key)
    } catch {
      /* ignore */
    }
  },
  async keys()                    {
    const out           = []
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
export function loadHistory()                 {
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
export function loadNotes()                          {
  const raw = safeGet(KEY_NOTES)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const out                          = {}
    for (const [k, v] of Object.entries(parsed                           )) {
      if (v && typeof v === 'object' && v.sessionId && v.texts) out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

export function saveNotes(notes                         )       {
  safeSet(KEY_NOTES, JSON.stringify(notes))
}

/**
 * 读取点评（按会话 id 索引）
 *
 * 与手记同构：点评是可选的附加内容，单独存储，老数据无需迁移。
 */
export function loadReviews()              {
  const raw = safeGet(REVIEW_KEY)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const out              = {}
    for (const [k, v] of Object.entries(parsed               )) {
      if (v && typeof v === 'object' && v.sessionId && v.figureId) out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

export function saveReviews(reviews             )       {
  safeSet(REVIEW_KEY, JSON.stringify(reviews))
}

/** 读取「上次留下的事」的了结标记 */
export function loadReviewDone()                          {
  const raw = safeGet(REVIEW_DONE_KEY)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const out                          = {}
    for (const [k, v] of Object.entries(parsed                           )) {
      if (v === true) out[k] = true
    }
    return out
  } catch {
    return {}
  }
}

export function saveReviewDone(done                         )       {
  safeSet(REVIEW_DONE_KEY, JSON.stringify(done))
}

/** 清除全部本地数据（档案页的"清除"用） */
export function clearAll()       {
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
