/**
 * 设置页：外观与点评服务配置（Web 端）
 *
 * 只管呈现与接线；配置存在哪、怎么存由 store 负责，
 * 「怎么把话送出去」由 platform 的 LlmClient 负责。
 *
 * 原则：**不预置任何 endpoint**。发到哪里，由用户自己填、自己决定。
 */
                                          
import { THEMES, THEME_SWATCH, readTheme,                } from './theme.js'

                                  
                    
             
                  
                
                            
                                        
                           
               
                  
 

export function renderSettingsPage(ctx                 )         {
  const { esc } = ctx
  const s = ctx.settings
  const configured = Boolean(s.llmBaseUrl.trim() && s.llmModel.trim())

  // 主题做成色样卡片：六套光看名字分不出（墨夜 / 枯木 / 夜修都是深底），
  // 得让人一眼看见底色与主色差在哪。
  const themeOpts = THEMES.map((t) => {
    if (t.id === 'auto') {
      return `<button class="theme-card ${ctx.theme === 'auto' ? 'active' : ''}"
        data-theme-opt="auto" title="${esc(t.hint)}">
        <span class="tc-sw"><i class="tc-auto"></i></span>
        <span class="tc-name">${esc(t.name)}</span>
        <span class="tc-hint">${esc(t.hint)}</span>
      </button>`
    }
    const sw = THEME_SWATCH[t.id]
    return `<button class="theme-card ${ctx.theme === t.id ? 'active' : ''}"
      data-theme-opt="${t.id}" title="${esc(t.hint)}">
      <span class="tc-sw">
        <i style="background:${sw[0]}"></i>
        <i style="background:${sw[1]}"></i>
        <i style="background:${sw[2]}"></i>
      </span>
      <span class="tc-name">${esc(t.name)}</span>
      <span class="tc-hint">${esc(t.hint)}</span>
    </button>`
  }).join('')

  return `
    <div class="sec-title">设置</div>

    <div class="sec-sub">外观</div>
    <div class="theme-grid">${themeOpts}</div>
    <div class="notecap">
      六套主题各有所指：墨夜是灯下的夜修，晨光与黄檗白天用，
      夜修与枯木是深色，汝窑取宋瓷釉色。若想随系统深浅自动切换，选「跟随系统」。
    </div>

    <div class="sec-sub">禅修</div>
    <div class="notecap">改动在下一次「开始」时生效；已在进行的那一回不受影响。</div>
    <div class="setup-group">
      <div class="setup-label">模式</div>
      ${([['monastic', '寺院同款'], ['lay', '家庭'], ['fragment', '碎片时间']]         ).map(([m, label]) =>
        `<button class="opt ${s.mode === m ? 'active' : ''}" data-set-mode="${m}">${label}</button>`).join('')}
    </div>
    <div class="setup-group">
      <div class="setup-label">禅七天数</div>
      ${[1, 3, 7, 10].map((d) =>
        `<button class="opt ${s.days === d ? 'active' : ''}" data-set-days="${d}">${d} 日</button>`).join('')}
    </div>
    <div class="setup-group">
      <div class="setup-label">旁白</div>
      ${([['full', '完整'], ['terse', '简'], ['silent', '无']]         ).map(([n, label]) =>
        `<button class="opt ${s.narration === n ? 'active' : ''}" data-set-narration="${n}">${label}</button>`).join('')}
    </div>

    <div class="sec-sub">点评服务</div>
    <div class="notecap">
      禅修记完之后，可请一位佛菩萨或禅宗祖师点评。不填这里，就只做离线初评——
      依内置的《禅七仪规》与人物材料索引给出一份带出处的点评，全程不出网。
    </div>
    <div class="notecap">
      填了之后，点「请他深评」才会把这一次的手记发给你填的服务。
      地址、密钥、模型都只存在这台设备上；App 不自带任何服务地址。
    </div>
    <div class="nf">
      <div class="nf-label">服务地址</div>
      <input class="nf-input" id="llm-base-url" type="url" inputmode="url"
        placeholder="http://127.0.0.1:11434/v1" value="${esc(s.llmBaseUrl)}" />
    </div>
    <div class="nf">
      <div class="nf-label">密钥</div>
      <input class="nf-input" id="llm-api-key" type="password" autocomplete="off"
        placeholder="本地服务可留空" value="${esc(s.llmApiKey)}" />
    </div>
    <div class="nf">
      <div class="nf-label">模型</div>
      <input class="nf-input" id="llm-model" type="text"
        placeholder="如 qwen2.5:7b、gpt-4o-mini" value="${esc(s.llmModel)}" />
    </div>
    <div class="notepanel-actions">
      <button class="ghost" id="btn-llm-test" ${configured && !ctx.testing ? '' : 'disabled'}>
        ${ctx.testing ? '正在试…' : '试一下'}
      </button>
      <button class="ghost" id="btn-llm-clear">清空</button>
    </div>
    ${ctx.testResult !== null ? `<div class="notecap">${esc(ctx.testResult)}</div>` : ''}
    <div class="setup-note">
      协议为 OpenAI 兼容（POST {base}/chat/completions）：本地推理服务、云端服务、自建网关皆可。
      未配置时，全部功能照旧可用，只是点评走离线初评。
    </div>
    <div class="setup-note">
      浏览器会拦截跨源请求：若服务在别的地址上，需让它允许本页来源
      （本地服务一般默认允许；自建网关须配 CORS）。
    </div>
  `
}

/** 设置页的事件绑定 */
                                      
                   
                                       
            
                                 
               
                                                                    
                            
                                                                                                         
             
                     
            
                    
 

export function bindSettingsPage(ctx                     )       {
  const read = (id        )         =>
    (ctx.$(id)                           )?.value ?? ''

  // 主题：点一下就换，不用等保存
  ctx.view.querySelectorAll             ('[data-theme-opt]').forEach((el) => {
    el.addEventListener('click', () => {
      const t = el.dataset.themeOpt                         
      if (t) ctx.onTheme(t)
    })
  })

  // 输入时不整页重绘（否则会丢焦点）；只在失焦时写盘
  const ids = ['llm-base-url', 'llm-api-key', 'llm-model']
  for (const id of ids) {
    const el = ctx.$(id)                           
    if (!el) continue
    el.addEventListener('change', () => {
      ctx.onConfig(read('llm-base-url'), read('llm-api-key'), read('llm-model'))
    })
  }

  // 禅修设置：模式 / 天数 / 旁白（改动在下一次「开始」时生效）
  ctx.view.querySelectorAll             ('[data-set-mode]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.onSetup({ mode: el.dataset.setMode                     })
    })
  })
  ctx.view.querySelectorAll             ('[data-set-days]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.onSetup({ days: Number(el.dataset.setDays) })
    })
  })
  ctx.view.querySelectorAll             ('[data-set-narration]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.onSetup({ narration: el.dataset.setNarration                          })
    })
  })

  ctx.$('btn-llm-test')?.addEventListener('click', () => ctx.onTest())
  ctx.$('btn-llm-clear')?.addEventListener('click', () => ctx.onClear())
}
