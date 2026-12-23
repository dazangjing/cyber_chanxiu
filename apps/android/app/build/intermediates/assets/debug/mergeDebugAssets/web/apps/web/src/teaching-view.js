/**
 * 参考资料（Web 端）
 *
 * 经文、语录、境界、仪轨四类资料，只索引首句与出处，不转载正文。
 * 逐条可展开看首句与出处，并注明回原书读全文。
 */
import {
  TEACHINGS, TEACHING_KIND_NAMES, teachingsByKind,
                    
} from '../../../packages/core/src/index.js'

                                  
                   
                       
                        
                         
 

export function renderTeachings(ctx                 , esc                       )         {
  const kinds                           = ['', 'sutra', 'quote', 'realm']

  const tabs = kinds
    .map((k) => {
      const label = k === '' ? '全部' : TEACHING_KIND_NAMES[k]
      const n = k === '' ? TEACHINGS.length : TEACHINGS.filter((t) => t.kind === k).length
      return `<button class="ref-tab ${ctx.kind === k ? 'on' : ''}" data-ref-kind="${k}">
        ${esc(label)}<span class="rt-n">${n}</span>
      </button>`
    })
    .join('')

  const sections = teachingsByKind()
    .filter((k) => !ctx.kind || k.kind === ctx.kind)
    .map((k) => `
      <div class="sec-sub">${esc(k.title)}</div>
      ${k.groups.map((g) => `
        <div class="ref-group">${esc(g.author)}${esc(g.title)}</div>
        ${g.items.map((t) => renderItem(t, ctx.openId, esc)).join('')}
      `).join('')}
    `).join('')

  return `
    <div class="sec-title">参考资料</div>
    <div class="setup-note">
      经文、语录、境界与仪轨四类。每条只摘首句并注明出处，
      全文请回原书读。
    </div>
    <div class="ref-tabs">${tabs}</div>
    ${sections}
    <div class="setup-note">共 ${TEACHINGS.length} 条。</div>`
}

function renderItem(t                                                                , openId               , esc                       )         {
  const open = openId === t.id
  return `
    <div class="ref-item ${open ? 'open' : ''}">
      <button class="ref-head" data-ref="${esc(t.id)}">
        <span class="ri-title">${esc(t.title)}</span>
        <span class="ri-arrow">${open ? '−' : '+'}</span>
      </button>
      ${open
        ? `<div class="ref-body">
            <div class="rb-excerpt">${esc(t.excerpt)}</div>
            <div class="rb-source">${esc(t.source)}</div>
            <div class="setup-note">此处仅摘首句，全文见原书。</div>
          </div>`
        : ''}
    </div>`
}

/** 参考资料的交互绑定 */
                                      
                   
                 
                              
             
                                            
 

export function bindTeachings(ctx                     )       {
  ctx.view.querySelectorAll('[data-ref]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.toggle((el               ).dataset.ref ?? '')
    })
  })
  ctx.view.querySelectorAll('[data-ref-kind]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.setKind(((el               ).dataset.refKind ?? '')                     )
    })
  })
}
