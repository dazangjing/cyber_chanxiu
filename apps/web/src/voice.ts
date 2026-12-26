/**
 * 语音播报与「声音」页（Web 端）
 *
 * 引擎三档（设置页可择）：
 *   - 本地·禅诵（默认）→ 壳内原生 TTS（`chanxiuTts`），念诵节奏
 *   - 系统语音        → 浏览器 `speechSynthesis`
 *   - 远程服务        → OpenAI 兼容 `/audio/speech`
 *
 * 三者皆不出声时静默，不打断坐香。
 *
 * ⚠ **念诵节奏之参数三端须一致** —— 原生桥收到 `chant` 旗标后，
 * 自行按「语速 ×0.85、音高 0.85、句读留白」处理（见各端 TtsBridge）。
 * 故此处只传旗标，不在页面层改文本 —— 否则各端念法不一。
 */
import { speakNative, stopNative } from './native-tts.ts'
import type { Settings } from './store.ts'

/** 远程 TTS 音频（一次只放一段） */
let ttsAudio: HTMLAudioElement | null = null

/** 语音设置（声音页与播报共用） */
export interface VoiceSettings {
  /** 是否播报 */
  voice: boolean
  /** 语速倍率 */
  voiceRate: number
  /** 远程引擎的音色（OpenAI 兼容） */
  voiceName: string
  /** 远程引擎的模型 */
  voiceModel: string
  /** 引擎：local（本地·禅诵）／system（系统语音）／openai（远程服务） */
  voiceEngine: 'local' | 'system' | 'openai'
  /** 远程服务地址（OpenAI 兼容） */
  llmBaseUrl: string
  /** 远程服务密钥 */
  llmApiKey: string
}

/**
 * 仪轨开始时的语音播报。
 *
 * 远程不通时自动退回本地（唱诵）—— 宁可念得糙些，不可不出声。
 */
export function speak(text: string, settings: VoiceSettings): void {
  if (!settings.voice || !text) return
  const engine = settings.voiceEngine
  if (engine === 'openai') {
    const base = settings.llmBaseUrl.trim().replace(/\/$/, '')
    if (base && settings.voiceName) {
      void speakRemote(base, text, settings).catch(() => speakLocal(text, settings))
      return
    }
  }
  if (engine === 'system') {
    speakSystem(text, settings)
    return
  }
  speakLocal(text, settings)
}

/**
 * 本地·禅诵：走壳内原生 TTS。
 *
 * 无原生桥时退回系统语音（浏览器里没有壳，只能如此）。
 */
export function speakLocal(text: string, settings: VoiceSettings): void {
  if (speakNative(text, settings.voiceRate, true)) return
  speakSystem(text, settings)
}

/** 系统语音（浏览器自带） */
export function speakSystem(text: string, settings: VoiceSettings): void {
  const synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return
  try {
    const u = new SpeechSynthesisUtterance(text)
    u.rate = settings.voiceRate
    u.pitch = -1
    u.lang = 'zh-CN'
    synth.speak(u)
  } catch {
    /* 系统语音不可用：静默 */
  }
}

/** 远程 TTS（OpenAI 兼容 `/audio/speech`） */
export async function speakRemote(
  base: string,
  text: string,
  settings: VoiceSettings,
): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const key = settings.llmApiKey.trim()
  if (key) headers.Authorization = `Bearer ${key}`
  const res = await fetch(`${base}/audio/speech`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: settings.voiceModel || 'tts-1',
      voice: settings.voiceName,
      input: text,
      response_format: 'mp3',
      speed: settings.voiceRate,
    }),
  })
  if (!res.ok) throw new Error(`tts ${res.status}`)
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  if (ttsAudio) ttsAudio.pause()
  ttsAudio = new Audio(url)
  ttsAudio.onended = () => URL.revokeObjectURL(url)
  await ttsAudio.play()
}

/** 停掉一切播报（原生与远程） */
export function stopSpeaking(): void {
  stopNative()
  if (ttsAudio) {
    ttsAudio.pause()
    ttsAudio = null
  }
}

/* ─────────────────────────────────────────────────────────────
   声音页
   ───────────────────────────────────────────────────────────── */

/** 声音页之呈现 */
export function renderVoice(s: Settings, esc: (t: string) => string): string {
  const onOff = ([['on', '开'], ['off', '关']] as const).map(([v, label]) =>
    `<button class="opt ${(v === 'on') === s.voice ? 'active' : ''}" data-voice-on="${v}">${label}</button>`,
  ).join('')
  const rates = [0.7, 0.85, 1, 1.15].map((r) =>
    `<button class="opt ${s.voiceRate === r ? 'active' : ''}" data-voice-rate="${r}">${r}×</button>`,
  ).join('')
  const engines: Array<['local' | 'system' | 'openai', string]> = [
    ['local', '本地·禅诵'], ['system', '系统语音'], ['openai', '远程服务'],
  ]
  const engineOpts = engines.map(([v, label]) =>
    `<button class="opt ${s.voiceEngine === v ? 'active' : ''}" data-voice-engine="${v}">${label}</button>`,
  ).join('')
  const voices: Array<[string, string]> = [
    ['', '系统语音'], ['nova', 'nova'], ['shimmer', 'shimmer'],
    ['alloy', 'alloy'], ['onyx', 'onyx'], ['fable', 'fable'], ['echo', 'echo'],
  ]
  const voiceOpts = voices.map(([v, label]) =>
    `<button class="opt ${s.voiceName === v ? 'active' : ''}" data-voice-name="${v}">${esc(label)}</button>`,
  ).join('')
  const remotePart = s.voiceEngine === 'openai'
    ? `
    <div class="setup-group">
      <div class="setup-label">音色</div>
      ${voiceOpts}
    </div>
    <div class="setup-group">
      <div class="setup-label">TTS 模型</div>
      <input class="lib-search" id="voice-model" value="${esc(s.voiceModel)}"
        placeholder="tts-1">
    </div>
    <div class="notecap">${s.llmBaseUrl.trim()
      ? '走「设置」里填的 OpenAI 兼容 /audio/speech；不通时退回本地。'
      : '还没填服务地址：会退回本地语音。地址与密钥在「设置」里填。'}</div>`
    : s.voiceEngine === 'local'
      ? `<div class="notecap">本地推理，不联网。按唱诵节奏：慢起、低音、句逗留白。</div>`
      : `<div class="notecap">用设备自带语音，不联网。</div>`

  return `
    <div class="sec-title">声音</div>
    <div class="notecap">每一支香、每一段仪轨开始时，念一声它的名字。</div>

    <div class="sec-sub">播报</div>
    <div class="setup-group">
      <div class="setup-label">仪轨开始出声</div>
      ${onOff}
    </div>
    <div class="setup-group">
      <div class="setup-label">引擎</div>
      ${engineOpts}
    </div>
    <div class="setup-group">
      <div class="setup-label">语速</div>
      ${rates}
    </div>
    ${remotePart}
    <button class="ghost" id="btn-voice-test">试听一句</button>`
}

/** 声音页之事件绑定 */
export function bindVoice(
  view: HTMLElement,
  $: (id: string) => HTMLElement | null,
  get: () => Settings,
  set: (s: Settings) => void,
  render: () => void,
  persist: () => void,
): void {
  view.querySelectorAll('[data-voice-on]').forEach((el) => {
    el.addEventListener('click', () => {
      set({ ...get(), voice: (el as HTMLElement).dataset.voiceOn === 'on' })
      persist()
      render()
    })
  })
  view.querySelectorAll('[data-voice-rate]').forEach((el) => {
    el.addEventListener('click', () => {
      set({ ...get(), voiceRate: Number((el as HTMLElement).dataset.voiceRate) })
      persist()
      render()
    })
  })
  view.querySelectorAll('[data-voice-name]').forEach((el) => {
    el.addEventListener('click', () => {
      set({ ...get(), voiceName: (el as HTMLElement).dataset.voiceName ?? '' })
      persist()
      render()
    })
  })
  view.querySelectorAll('[data-voice-engine]').forEach((el) => {
    el.addEventListener('click', () => {
      const v = (el as HTMLElement).dataset.voiceEngine
      set({
        ...get(),
        voiceEngine: v === 'system' ? 'system' : v === 'openai' ? 'openai' : 'local',
      })
      persist()
      render()
    })
  })
  $('voice-model')?.addEventListener('change', (e) => {
    set({ ...get(), voiceModel: (e.target as HTMLInputElement).value.trim() || 'tts-1' })
    persist()
  })
  $('btn-voice-test')?.addEventListener('click', () => speak('坐禅，开始', get()))
}
