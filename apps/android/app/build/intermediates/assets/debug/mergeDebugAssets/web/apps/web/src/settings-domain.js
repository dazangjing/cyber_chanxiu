/**
 * 设置页 · 领域模块（Web 端）
 *
 * 只管「点评服务」这一件事：地址、密钥、模型的存取与连通性测试。
 * 怎么把话送出去由 platform 的 LlmClient 负责；
 * 面板呈现由 settings-view 负责。
 *
 * 隐私口径：**不预置任何 endpoint**，也不在未配置时发出任何请求。
 */
import { createLlmClient } from '../../../packages/platform/web/index.js'
                                                                              
import { bindSettingsPage } from './settings-view.js'
                                          
import { readTheme, setTheme,                } from './theme.js'

/** 设置页的状态 */
                                
             
                  
                          
                       
 

export const settingsState                = {
  testing: false,
  result: null,
}

/** 宿主提供的东西 */
                               
             
                          
           
                             
             
                    
 

let host                      = null

/** 启动时注入宿主 */
export function initSettings(h              )       {
  host = h
}

/** 面板派生所需的上下文 */
export function settingsCtx()                  {
  return {
    settings: host?.settings() ?? {
      onboarded: true, days: 3, mode: 'monastic', narration: 'full',
      sound: true, vibration: true, recordHistory: true, recordingConsented: false,
      llmBaseUrl: '', llmApiKey: '', llmModel: '',
    },
    theme: readTheme(),
    esc: escHtml,
    testResult: settingsState.result,
    testing: settingsState.testing,
  }
}

/** HTML 转义 */
export function escHtml(s        )         {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 绑定设置页事件 */
export function bindSettings()       {
  if (!host) return
  const view = document.getElementById('view')                      
  if (!view) return
  const ctx                      = {
    view,
    $: (id) => document.getElementById(id),
    onTheme: (t           ) => {
      setTheme(t)
      host .render()
    },
    onSetup: (patch) => {
      // 禅修设置：改动只落在设置里，下一次「开始」时才重新编排日程。
      const s = host .settings()
      host .save({ ...s, ...patch })
      host .render()
    },
    onConfig: (baseUrl, apiKey, model) => {
      const s = host .settings()
      host .save({
        ...s,
        llmBaseUrl: baseUrl.trim(),
        llmApiKey: apiKey.trim(),
        llmModel: model.trim(),
      })
      settingsState.result = null
      host .render()
    },
    onClear: () => {
      const s = host .settings()
      host .save({ ...s, llmBaseUrl: '', llmApiKey: '', llmModel: '' })
      settingsState.result = null
      host .render()
    },
    onTest: () => void testService(),
  }
  bindSettingsPage(ctx)
}

/** 连通性测试：发一句最短的话，看回不回 */
export async function testService()                {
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
