/**
 * 设置页 · 领域模块（Web 端）
 *
 * 只管「点评服务」这一件事：地址、密钥、模型的存取与连通性测试。
 * 怎么把话送出去由 platform 的 LlmClient 负责；
 * 面板呈现由 settings-view 负责。
 *
 * 隐私口径：**不预置任何 endpoint**，也不在未配置时发出任何请求。
 */
import { createLlmClient } from '../../../packages/platform/web/index.ts'
import type { SettingsContext, SettingsBindContext } from './settings-view.ts'
import { bindSettingsPage } from './settings-view.ts'
import type { Settings } from './store.ts'
import { readTheme, setTheme, type ThemeName } from './theme.ts'

/** 设置页的状态 */
export interface SettingsState {
  /** 正在测试 */
  testing: boolean
  /** 测试结果说明；null 表示没测过 */
  result: string | null
}

export const settingsState: SettingsState = {
  testing: false,
  result: null,
}

/** 宿主提供的东西 */
export interface SettingsHost {
  /** 当前设置 */
  settings: () => Settings
  /** 写盘 */
  save: (s: Settings) => void
  /** 重新渲染 */
  render: () => void
}

let host: SettingsHost | null = null

/** 启动时注入宿主 */
export function initSettings(h: SettingsHost): void {
  host = h
}

/** 面板派生所需的上下文 */
export function settingsCtx(): SettingsContext {
  return {
    settings: host?.settings() ?? {
      onboarded: true, days: 3, mode: 'monastic', narration: 'full',
      sound: true, vibration: true, recordHistory: true, recordingConsented: false,
      llmBaseUrl: '', llmApiKey: '', llmModel: '',
      voice: true, voiceRate: 0.85, voiceName: 'nova', voiceModel: 'tts-1',
      voiceEngine: 'local',
    },
    theme: readTheme(),
    esc: escHtml,
    testResult: settingsState.result,
    testing: settingsState.testing,
  }
}

/** HTML 转义 */
export function escHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 绑定设置页事件 */
export function bindSettings(): void {
  if (!host) return
  const view = document.getElementById('view') as HTMLElement | null
  if (!view) return
  const ctx: SettingsBindContext = {
    view,
    $: (id) => document.getElementById(id),
    onTheme: (t: ThemeName) => {
      setTheme(t)
      host!.render()
    },
    onSetup: (patch) => {
      // 禅修设置：改动只落在设置里，下一次「开始」时才重新编排日程。
      const s = host!.settings()
      host!.save({ ...s, ...patch })
      host!.render()
    },
    onConfig: (baseUrl, apiKey, model) => {
      const s = host!.settings()
      host!.save({
        ...s,
        llmBaseUrl: baseUrl.trim(),
        llmApiKey: apiKey.trim(),
        llmModel: model.trim(),
      })
      settingsState.result = null
      host!.render()
    },
    onClear: () => {
      const s = host!.settings()
      host!.save({ ...s, llmBaseUrl: '', llmApiKey: '', llmModel: '' })
      settingsState.result = null
      host!.render()
    },
    onTest: () => void testService(),
  }
  bindSettingsPage(ctx)
}

/** 连通性测试：发一句最短的话，看回不回 */
export async function testService(): Promise<void> {
  if (!host || settingsState.testing) return
  const cfg = host.settings()
  if (!cfg.llmBaseUrl.trim() || !cfg.llmModel.trim()) {
    settingsState.result = '先把地址与模型名填了。'
    host.render()
    return
  }
  settingsState.testing = true
  settingsState.result = null
  host.render()
  try {
    const client = createLlmClient({
      baseUrl: cfg.llmBaseUrl,
      apiKey: cfg.llmApiKey,
      model: cfg.llmModel,
      temperature: 0,
    })
    const reply = await client.chat([
      { role: 'user', content: '只回一个字：好' },
    ])
    settingsState.result = `通了：${cfg.llmModel} 回的是「${reply.trim().slice(0, 20)}」。`
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const hint = /failed to fetch|networkerror|load failed/i.test(msg)
      ? '（多半是地址不通，或该服务没允许本页的跨源请求）'
      : ''
    settingsState.result = `连不上：${msg}${hint}`
  } finally {
    settingsState.testing = false
    host.render()
  }
}
