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
import type {
  AudioRecorder, BlobStore, LlmClient, LlmConfig, LlmMessage,
  RecordedAudio, Transcriber, TranscriptionResult,
} from '../../core/src/types.ts'

// ─────────────────────────────────────────────────────────────
// 录音
// ─────────────────────────────────────────────────────────────

/** 选择浏览器支持的音频格式 */
function pickMimeType(): string | undefined {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',      // Safari
    'audio/ogg;codecs=opus',
  ]
  const MR = (globalThis as any).MediaRecorder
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

export class WebAudioRecorder implements AudioRecorder {
  readonly supported: boolean

  private recorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private startedAt = 0
  private stream: MediaStream | null = null
  private levelCb: ((level: number) => void) | null = null
  private audioCtx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private levelTimer: number | undefined

  constructor() {
    this.supported =
      typeof (globalThis as any).MediaRecorder !== 'undefined' &&
      typeof (globalThis as any).navigator?.mediaDevices?.getUserMedia === 'function'
  }

  async start(): Promise<void> {
    if (!this.supported) {
      throw new Error('当前环境不支持录音')
    }
    // 麦克风权限由用户在浏览器弹窗中确认；被拒则抛错，由调用方降级
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })

    const mimeType = pickMimeType()
    this.chunks = []
    this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined)
    this.recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data)
    }
    this.startedAt = Date.now()
    this.recorder.start()
    this.startLevelMeter()
  }

  async stop(): Promise<RecordedAudio> {
    const rec = this.recorder
    if (!rec) throw new Error('未在录音')
    const blob = await new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        resolve(new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' }))
      }
      rec.stop()
    })
    const durationMs = Date.now() - this.startedAt
    this.teardown()
    return { blob, durationMs, mime: blob.type }
  }

  cancel(): void {
    try {
      this.recorder?.stop()
    } catch {
      /* 已停止 */
    }
    this.teardown()
  }

  onLevel(cb: (level: number) => void): void {
    this.levelCb = cb
  }

  /** 电平表（用于波形显示） */
  private startLevelMeter(): void {
    if (!this.levelCb || !this.stream) return
    try {
      const Ctx = (globalThis as any).AudioContext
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
        this.levelTimer = setTimeout(tick, 60) as unknown as number
      }
      tick()
    } catch {
      /* 电平表失败不影响录音 */
    }
  }

  private teardown(): void {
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

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: any) => void) | null
  onerror: ((e: any) => void) | null
  onend: (() => void) | null
}

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | undefined {
  const w = globalThis as any
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export class WebTranscriber implements Transcriber {
  readonly supported: boolean
  readonly realtime: boolean

  private rec: SpeechRecognitionLike | null = null
  private finalText = ''
  private partialCb: ((text: string) => void) | null = null
  private errored = false

  constructor(lang = 'zh-CN') {
    const Ctor = getRecognitionCtor()
    this.supported = Boolean(Ctor)
    this.realtime = Boolean(Ctor)
    this.lang = lang
  }

  private lang: string

  async start(): Promise<void> {
    const Ctor = getRecognitionCtor()
    if (!Ctor) throw new Error('当前环境不支持语音转写')

    this.finalText = ''
    this.errored = false

    const rec = new Ctor()
    rec.lang = this.lang
    rec.continuous = true
    rec.interimResults = true

    rec.onresult = (e: any) => {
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

  async stop(): Promise<TranscriptionResult> {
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

  cancel(): void {
    try {
      this.rec?.abort()
    } catch {
      /* ignore */
    }
    this.rec = null
    this.finalText = ''
  }

  onPartial(cb: (text: string) => void): void {
    this.partialCb = cb
  }
}

// ─────────────────────────────────────────────────────────────
// 音频存储（IndexedDB）
// ─────────────────────────────────────────────────────────────

const DB_NAME = 'chanxiu-audio'
const STORE = 'clips'

function openDb(): Promise<IDBDatabase> {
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

export class IndexedDbBlobStore implements BlobStore {
  private db: Promise<IDBDatabase> | null = null

  private handle(): Promise<IDBDatabase> {
    this.db ??= openDb()
    return this.db
  }

  async put(id: string, blob: Blob): Promise<void> {
    const db = await this.handle()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(blob, id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  async get(id: string): Promise<Blob | null> {
    const db = await this.handle()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(id)
      req.onsuccess = () => resolve((req.result as Blob) ?? null)
      req.onerror = () => reject(req.error)
    })
  }

  async remove(id: string): Promise<void> {
    const db = await this.handle()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  }

  async list(): Promise<string[]> {
    const db = await this.handle()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).getAllKeys()
      req.onsuccess = () => resolve((req.result as string[]) ?? [])
      req.onerror = () => reject(req.error)
    })
  }

  async usage(): Promise<number> {
    const db = await this.handle()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).getAll()
      req.onsuccess = () => {
        const blobs = (req.result as Blob[]) ?? []
        resolve(blobs.reduce((s, b) => s + (b?.size ?? 0), 0))
      }
      req.onerror = () => reject(req.error)
    })
  }
}

// ─────────────────────────────────────────────────────────────
// 能力探测
// ─────────────────────────────────────────────────────────────

export interface Capabilities {
  /** 可以录音 */
  canRecord: boolean
  /** 可以实时转写 */
  canTranscribeRealtime: boolean
  /** 音频可存储 */
  canStoreAudio: boolean
  /** 是否完全离线可用（仅文字） */
  textOnly: boolean
}

export function detectCapabilities(): Capabilities {
  const canRecord =
    typeof (globalThis as any).MediaRecorder !== 'undefined' &&
    typeof (globalThis as any).navigator?.mediaDevices?.getUserMedia === 'function'
  const canTranscribeRealtime = Boolean(getRecognitionCtor())
  const canStoreAudio = typeof (globalThis as any).indexedDB !== 'undefined'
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

interface WakeLockSentinelLike {
  released: boolean
  release(): Promise<void>
  addEventListener(type: string, fn: () => void): void
}

interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>
}

/** 当前环境是否支持 Wake Lock */
export function supportsWakeLock(): boolean {
  return typeof (globalThis as any).navigator !== 'undefined'
    && 'wakeLock' in (globalThis as any).navigator
}

/** 申请屏幕常亮；不支持或被拒时静默返回 null */
export async function requestWakeLock(): Promise<unknown | null> {
  try {
    const wl = (globalThis as any).navigator?.wakeLock as WakeLockLike | undefined
    if (!wl) return null
    return await wl.request('screen')
  } catch {
    // 权限被拒、页面不可见等：静默降级
    return null
  }
}

/** 释放屏幕常亮 */
export async function releaseWakeLock(sentinel: unknown | null): Promise<void> {
  try {
    const s = sentinel as WakeLockSentinelLike | null
    if (s && !s.released) await s.release()
  } catch {
    /* 已释放 */
  }
}

/** 恒不锁屏的哨兵（用于释放流程的空实现） */
export function noWakeLock(): unknown {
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
export class WebLlmClient implements LlmClient {
  readonly supported: boolean
  private config: LlmConfig

  constructor(config: LlmConfig) {
    this.config = config
    this.supported = typeof globalThis.fetch === 'function'
  }

  /** 换配置（设置页改了地址就换一个） */
  setConfig(config: LlmConfig): void {
    this.config = config
  }

  async chat(messages: LlmMessage[], signal?: AbortSignal): Promise<string> {
    const base = this.config.baseUrl.trim().replace(/\/+$/, '')
    if (!base) throw new Error('未配置服务地址')
    if (!this.config.model.trim()) throw new Error('未配置模型名')

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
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
    const doc = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const text = doc.choices?.[0]?.message?.content
    if (!text) throw new Error('服务没有返回内容')
    return text
  }
}

/** 造一个客户端（配置不全也造，由 chat 自己报错） */
export function createLlmClient(config: LlmConfig): LlmClient {
  return new WebLlmClient(config)
}
