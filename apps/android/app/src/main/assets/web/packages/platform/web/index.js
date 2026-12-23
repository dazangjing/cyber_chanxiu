/**
 * Web 端能力实现：录音、语音转写、音频存储
 *
 * 对应 ADR-007 的能力契约。四端行为一致，本文件只回答「怎么录、怎么转、怎么存」。
 *
 * 降级说明：
 *   - MediaRecorder：Chrome/Edge/Safari 现代版支持；Firefox 支持有限
 *   - SpeechRecognition：Chrome/Edge 支持（需联网）；Safari 部分支持；Firefox 不支持
 *   - 两者任一不可用时，文字输入仍然完整可用
 */
             
                                                             
                                                  
                                

// ─────────────────────────────────────────────────────────────
// 录音
// ─────────────────────────────────────────────────────────────

/** 选择浏览器支持的音频格式 */
function pickMimeType()                     {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',      // Safari
    'audio/ogg;codecs=opus',
  ]
  const MR = (globalThis       ).MediaRecorder
  if (!MR) return undefined
  for (const t of candidates) {
    try {
      if (MR.isTypeSupported?.(t)) return t
    } catch {
      /* 继续尝试 */
    }
  }
  return undefined
}

export class WebAudioRecorder                          {
           supported         

          recorder                       = null
          chunks         = []
          startedAt = 0
          stream                     = null
          levelCb                                   = null
          audioCtx                      = null
          analyser                      = null
          levelTimer                    

  constructor() {
    this.supported =
      typeof (globalThis       ).MediaRecorder !== 'undefined' &&
      typeof (globalThis       ).navigator?.mediaDevices?.getUserMedia === 'function'
  }

  async start()                {
    if (!this.supported) {
      throw new Error('当前环境不支持录音')
    }
    // 麦克风权限由用户在浏览器弹窗中确认；被拒则抛错，由调用方降级
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })

    const mimeType = pickMimeType()
    this.chunks = []
    this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined)
    this.recorder.ondataavailable = (e           ) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data)
    }
    this.startedAt = Date.now()
    this.recorder.start()
    this.startLevelMeter()
  }

  async stop()                         {
    const rec = this.recorder
    if (!rec) throw new Error('未在录音')
    const blob = await new Promise      ((resolve) => {
      rec.onstop = () => {
        resolve(new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' }))
      }
      rec.stop()
    })
    const durationMs = Date.now() - this.startedAt
    this.teardown()
    return { blob, durationMs, mime: blob.type }
  }

  cancel()       {
    try {
      this.recorder?.stop()
    } catch {
      /* 已停止 */
    }
    this.teardown()
  }

  onLevel(cb                         )       {
    this.levelCb = cb
  }

  /** 电平表（用于波形显示） */
          startLevelMeter()       {
    if (!this.levelCb || !this.stream) return
    try {
      const Ctx = (globalThis       ).AudioContext
      this.audioCtx = new Ctx()
      const src = this.audioCtx.createMediaStreamSource(this.stream)
      this.analyser = this.audioCtx.createAnalyser()
      this.analyser.fftSize = 512
      src.connect(this.analyser)
      const buf = new Uint8Array(this.analyser.frequencyBinCount)
      const tick = () => {
        if (!this.analyser || !this.levelCb) return
        this.analyser.getByteTimeDomainData(buf)
        let sum = 0
        for (const v of buf) {
          const d = (v - 128) / 128
          sum += d * d
        }
        this.levelCb(Math.min(1, Math.sqrt(sum / buf.length) * 3))
        this.levelTimer = setTimeout(tick, 60)                     
      }
      tick()
    } catch {
      /* 电平表失败不影响录音 */
    }
  }

          teardown()       {
    if (this.levelTimer !== undefined) clearTimeout(this.levelTimer)
    this.levelTimer = undefined
    this.analyser = null
    try {
      this.audioCtx?.close()
    } catch {
      /* ignore */
    }
    this.audioCtx = null
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.recorder = null
    this.chunks = []
  }
}

// ─────────────────────────────────────────────────────────────
// 语音转写
// ─────────────────────────────────────────────────────────────

                              
              
                     
                         
               
              
               
                                     
                                    
                            
 

function getRecognitionCtor()                                                {
  const w = globalThis       
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export class WebTranscriber                        {
           supported         
           realtime         

          rec                               = null
          finalText = ''
          partialCb                                  = null
          errored = false

  constructor(lang = 'zh-CN') {
    const Ctor = getRecognitionCtor()
    this.supported = Boolean(Ctor)
    this.realtime = Boolean(Ctor)
    this.lang = lang
  }

          lang        

  async start()                {
    const Ctor = getRecognitionCtor()
    if (!Ctor) throw new Error('当前环境不支持语音转写')

    this.finalText = ''
    this.errored = false

    const rec = new Ctor()
    rec.lang = this.lang
    rec.continuous = true
    rec.interimResults = true

    rec.onresult = (e     ) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) this.finalText += r[0].transcript
        else interim += r[0].transcript
      }
      if (interim) this.partialCb?.(interim)
    }
    rec.onerror = () => {
      this.errored = true
    }
    rec.onend = () => {}

    this.rec = rec
    rec.start()
  }

  async stop()                               {
    const rec = this.rec
    if (!rec) {
      return { text: '', ok: false, reason: '未在转写' }
    }
    // 给引擎一点时间吐出最后一段
    await new Promise((r) => setTimeout(r, 400))
    try {
      rec.stop()
    } catch {
      /* ignore */
    }
    this.rec = null
    const text = this.finalText.trim()
    if (this.errored && !text) {
      return { text: '', ok: false, reason: '识别失败' }
    }
    return { text, ok: text.length > 0 }
  }

  cancel()       {
    try {
      this.rec?.abort()
    } catch {
      /* ignore */
    }
    this.rec = null
    this.finalText = ''
  }

  onPartial(cb                        )       {
    this.partialCb = cb
  }
}

// ─────────────────────────────────────────────────────────────
// 音频存储（IndexedDB）
// ─────────────────────────────────────────────────────────────

const DB_NAME = 'chanxiu-audio'
const STORE = 'clips'

function openDb()                       {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export class IndexedDbBlobStore                      {
          db                              = null

          handle()                       {
    this.db ??= openDb()
    return this.db
  }

  async put(id        , blob      )                {
    const db = await this.handle()
    await new Promise      ((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(blob, id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  async get(id        )                       {
    const db = await this.handle()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(id)
      req.onsuccess = () => resolve((req.result        ) ?? null)
      req.onerror = () => reject(req.error)
    })
  }

  async remove(id        )                {
    const db = await this.handle()
    await new Promise      ((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  async list()                    {
    const db = await this.handle()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).getAllKeys()
      req.onsuccess = () => resolve((req.result            ) ?? [])
      req.onerror = () => reject(req.error)
    })
  }

  async usage()                  {
    const db = await this.handle()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).getAll()
      req.onsuccess = () => {
        const blobs = (req.result          ) ?? []
        resolve(blobs.reduce((s, b) => s + (b?.size ?? 0), 0))
      }
      req.onerror = () => reject(req.error)
    })
  }
}

// ─────────────────────────────────────────────────────────────
// 能力探测
// ─────────────────────────────────────────────────────────────

                               
             
                    
               
                                
              
                        
                      
                   
 

export function detectCapabilities()               {
  const canRecord =
    typeof (globalThis       ).MediaRecorder !== 'undefined' &&
    typeof (globalThis       ).navigator?.mediaDevices?.getUserMedia === 'function'
  const canTranscribeRealtime = Boolean(getRecognitionCtor())
  const canStoreAudio = typeof (globalThis       ).indexedDB !== 'undefined'
  return {
    canRecord,
    canTranscribeRealtime,
    canStoreAudio,
    textOnly: !canRecord && !canTranscribeRealtime,
  }
}

// ─────────────────────────────────────────────────────────────
// 屏幕保活（Wake Lock）
//
// 移动端的核心痛点：熄屏后页面仍在跑，但屏幕是黑的——
// 熄屏全屏闹钟就等于没有。Wake Lock 让屏幕在禅修期间保持常亮。
//
// 支持情况：
//   - Chrome / Edge / Android WebView 89+：支持
//   - Safari / Firefox：不支持（静默降级，闹钟改由系统通知兜底）
//   - 页面切到后台时锁会被系统释放，回来后需重新申请
// ─────────────────────────────────────────────────────────────

                                
                   
                          
                                                      
 

                        
                                                        
 

/** 当前环境是否支持 Wake Lock */
export function supportsWakeLock()          {
  return typeof (globalThis       ).navigator !== 'undefined'
    && 'wakeLock' in (globalThis       ).navigator
}

/** 申请屏幕常亮；不支持或被拒时静默返回 null */
export async function requestWakeLock()                          {
  try {
    const wl = (globalThis       ).navigator?.wakeLock                            
    if (!wl) return null
    return await wl.request('screen')
  } catch {
    // 权限被拒、页面不可见等：静默降级
    return null
  }
}

/** 释放屏幕常亮 */
export async function releaseWakeLock(sentinel                )                {
  try {
    const s = sentinel                               
    if (s && !s.released) await s.release()
  } catch {
    /* 已释放 */
  }
}

/** 恒不锁屏的哨兵（用于释放流程的空实现） */
export function noWakeLock()          {
  return null
}

// ─────────────────────────────────────────────────────────────
// 大模型（可选能力：用户自填 endpoint 才启用）
// ─────────────────────────────────────────────────────────────

/**
 * OpenAI 兼容的对话接口。
 *
 * 只做一件事：把消息发到用户自己填的服务地址，取回回复文本。
 * 不预置任何 endpoint——发到哪里由用户决定（ADR-008）。
 * 服务不可用时抛错，调用方降级到离线初评。
 */
export class WebLlmClient                      {
           supported         
          config           

  constructor(config           ) {
    this.config = config
    this.supported = typeof globalThis.fetch === 'function'
  }

  /** 换配置（设置页改了地址就换一个） */
  setConfig(config           )       {
    this.config = config
  }

  async chat(messages              , signal              )                  {
    const base = this.config.baseUrl.trim().replace(/\/+$/, '')
    if (!base) throw new Error('未配置服务地址')
    if (!this.config.model.trim()) throw new Error('未配置模型名')

    const headers                         = { 'Content-Type': 'application/json' }
    if (this.config.apiKey.trim()) headers.Authorization = `Bearer ${this.config.apiKey.trim()}`

    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        model: this.config.model.trim(),
        messages,
        temperature: this.config.temperature ?? 0.7,
        stream: false,
      }),
    })

    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`服务返回 ${res.status}${body ? '：' + body.slice(0, 120) : ''}`)
    }
    const doc = (await res.json())     
                                                         
     
    const text = doc.choices?.[0]?.message?.content
    if (!text) throw new Error('服务没有返回内容')
    return text
  }
}

/** 造一个客户端（配置不全也造，由 chat 自己报错） */
export function createLlmClient(config           )            {
  return new WebLlmClient(config)
}
