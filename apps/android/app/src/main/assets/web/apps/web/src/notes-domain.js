/**
 * 禅修手记 · 领域模块（Web 端）
 *
 * 把「手记 + 录音」这一件事从 main.ts 里独立出来：
 *   - 录音流程（降级逻辑，跨端一致的语义）
 *   - 手记的增删改与落盘
 *   - 手记面板的渲染与事件绑定
 *
 * 依赖方向：app → 本模块 → core / ui / platform（不反向依赖 main.ts）。
 * 状态通过参数传入，不持有模块级可变状态（除录音计时器）。
 */
import {
  emptyNote, validateNote, attachNote, noteOf, removeAudio,
  audioMeta, durationLabel, entryFrom,
  MAX_AUDIO_BYTES,
               
} from '../../../packages/core/src/index.js'
import {
  capabilityNotice, noteFields, ratingOptions, recorderView,
  canSave, saveHint, recordingConsent,
} from '../../../packages/ui/src/notes.js'
                                                                                                

// ─────────────────────────────────────────────────────────────
// 类型
// ─────────────────────────────────────────────────────────────

/** 录音状态机 */
                                                                        

/**
 * 手记相关状态（由 app 持有）。
 *
 * 注意：这里必须是 app 里同一个状态对象的**引用**，不是拷贝——
 * 本模块会直接改它（打开面板、写字、录音状态），
 * 拷贝会导致「改了但 app 看不到」。
 */
                            
                                
                    
                        
                          
                       
                       
                             
 

/** 渲染与绑定所需的上下文 */
                              
                  
                          
                                  
                   
                                                                  
                
                                
             
                                                              
                         
                         
                          
                       
             
                   
                 
                                       
                
                            
                 
                    
             
                                                     
                         
                          
                             
                                                 
 

// ─────────────────────────────────────────────────────────────
// 录音流程（降级逻辑统一在此，跨端一致）
// ─────────────────────────────────────────────────────────────

let recordTimer                    

function stopRecordTimer()       {
  if (recordTimer !== undefined) clearInterval(recordTimer)
  recordTimer = undefined
}

export async function startRecording(ctx             )                {
  const s = ctx.state
  s.recordState = 'recording'
  s.recordElapsed = 0
  s.recordPartial = ''
  s.draftNote = { ...s.draftNote, audio: null }

  // 计时
  recordTimer = setInterval(() => {
    s.recordElapsed += 100
    const el = ctx.view.querySelector('.rec-time')
    if (el) el.textContent = durationLabel(s.recordElapsed)
  }, 100)                     

  try {
    await ctx.recorder.start()
    // 实时转写（不支持则跳过，不影响录音）
    if (ctx.transcriber.supported) {
      ctx.transcriber.onPartial((t) => {
        s.recordPartial = t
        const el = ctx.view.querySelector('.rec-partial')
        if (el) el.textContent = t
      })
      ctx.transcriber.start().catch(() => {
        /* 转写启动失败：录音继续 */
      })
    }
    ctx.render()
  } catch {
    // 录音失败（权限被拒等）：静默回到空闲，不打扰
    stopRecordTimer()
    s.recordState = 'idle'
    s.recordElapsed = 0
    ctx.render()
  }
}

export async function stopRecording(ctx             )                {
  const s = ctx.state
  stopRecordTimer()
  s.recordState = 'transcribing'

  let blob              = null
  let durationMs = s.recordElapsed
  try {
    const rec = await ctx.recorder.stop()
    blob = rec.blob
    durationMs = rec.durationMs
  } catch {
    /* 录音失败 */
  }

  // 转写（失败不影响录音）
  let transcript = ''
  let status                                    = 'unavailable'
  if (ctx.transcriber.supported && blob) {
    const t = await ctx.transcriber.stop().catch(() => ({ text: '', ok: false }))
    transcript = t.text
    status = t.ok ? 'done' : 'failed'
  } else {
    ctx.transcriber.cancel()
  }

  if (blob && blob.size <= MAX_AUDIO_BYTES) {
    const id = `audio-${Date.now()}`
    await ctx.audioStore.put(id, blob).catch(() => {
      /* 存储失败：仅保留元数据 */
    })
    s.draftNote = {
      ...s.draftNote,
      audio: audioMeta(id, blob, durationMs, transcript, status, Date.now()),
    }
  }

  s.recordState = 'done'
  s.recordPartial = ''
  ctx.render()
}

export async function resetRecording(ctx             )                {
  const s = ctx.state
  stopRecordTimer()
  ctx.recorder.cancel()
  ctx.transcriber.cancel()
  const old = s.draftNote.audio
  if (old) await ctx.audioStore.remove(old.id).catch(() => {})
  s.draftNote = { ...s.draftNote, audio: null }
  s.recordState = 'idle'
  s.recordElapsed = 0
  s.recordPartial = ''
  ctx.render()
}

/** 删除一条录音本体，并清掉手记中的引用（文字保留） */
export async function removeAudioClip(ctx             , audioId        )                {
  if (!audioId) return
  await ctx.audioStore.remove(audioId).catch(() => {})
  ctx.state.notes = removeAudio(ctx.state.notes, [audioId])
  ctx.saveNotes(ctx.state.notes)
  ctx.render()
}

// ─────────────────────────────────────────────────────────────
// 手记的保存
// ─────────────────────────────────────────────────────────────

export async function saveDraftNote(ctx             )                {
  const s = ctx.state
  const sessionId = ctx.targetSessionId
  if (!sessionId) return
  const note          = {
    ...s.draftNote,
    sessionId,
    createdAt: Date.now(),
  }
  const problems = validateNote(note)
  if (problems.length > 0) return

  const next = attachNote({ notes: s.notes }, note)
  s.notes = next.notes
  ctx.saveNotes(s.notes)

  s.notePanelOpen = false
  s.draftNote = emptyNote('', Date.now())

  // 目标不在历史里（手记先于历史写入，或历史已被清理）：
  // 补一条历史条目，避免手记成为孤岛。
  ctx.ensureHistoryEntry(sessionId)

  ctx.render()
}

/** 打开手记面板：已有手记则载入编辑，没有则新建 */
export function openNotePanel(ctx             )       {
  const s = ctx.state
  s.notePanelOpen = true
  const targetId = ctx.targetSessionId ?? ''
  const existing = targetId ? noteOf({ notes: s.notes }, targetId) : undefined
  s.draftNote = existing
    ? { ...existing, texts: { ...existing.texts } }
    : emptyNote(targetId, Date.now())
  ctx.render()
}

// ─────────────────────────────────────────────────────────────
// 手记面板：渲染
// ─────────────────────────────────────────────────────────────

export function renderNotePanel(ctx             )         {
  const n = ctx.state.draftNote
  const notice = capabilityNotice(ctx.caps.canRecord, ctx.caps.canTranscribeRealtime)
  const fields = noteFields(n)
  const ratings = ratingOptions(n.selfRating)
  const rec = recorderView(
    ctx.state.recordState, ctx.state.recordElapsed, ctx.state.recordPartial, n.audio,
  )
  const hint = saveHint(n)
  const targetId = ctx.targetSessionId ?? ''
  const consent = recordingConsent(ctx.state.recordingConsented)
  const isEditing = Boolean(
    ctx.state.draftNote.createdAt && ctx.state.draftNote.sessionId
    && noteOf({ notes: ctx.state.notes }, ctx.state.draftNote.sessionId),
  )
  const { esc } = ctx

  // 补记往次时，说明记的是哪一次
  const target = ctx.selectedHistoryId
    ? ctx.historyEntry?.(ctx.selectedHistoryId)
    : undefined
  const targetLine = target
    ? `<div class="notecap">记于 ${new Date(target.startedAt).getMonth() + 1} 月 ${new Date(target.startedAt).getDate()} 日 那一回</div>`
    : ''

  const recordBlock = notice.canRecord
    ? `<div class="rec">
        <div class="rec-head">
          <span class="rec-title">录音</span>
          ${rec.state === 'recording' ? `<span class="rec-time">${esc(rec.elapsedLabel)}</span>` : ''}
          ${rec.audio ? `<span class="rec-time">${esc(rec.elapsedLabel)}</span>` : ''}
        </div>
        ${
          consent.needsNotice
            ? `<div class="notecap">${esc(consent.notice)}</div>
               <button class="ghost" id="btn-record-agree">知道了，开始录音</button>`
            : rec.state === 'idle'
              ? `<button class="ghost" id="btn-record">开始录音</button>`
              : rec.state === 'recording'
                ? `<button class="ghost" id="btn-record-stop">停止</button>`
                : `<button class="ghost" id="btn-record-again">重录</button>`
        }
        ${rec.partial ? `<div class="rec-partial">${esc(rec.partial)}</div>` : ''}
        ${rec.transcriptNote ? `<div class="rep-quote dim">${esc(rec.transcriptNote)}</div>` : ''}
      </div>`
    : ''

  return `
    <div class="notepanel">
      <div class="report-head">
        <span class="report-title">${isEditing ? '改一改' : '记一笔'}</span>
        <span class="report-note">本次禅修的记录</span>
      </div>
      ${targetLine}
      ${notice.message ? `<div class="notecap">${esc(notice.message)}</div>` : ''}
      ${fields
        .map(
          (f) => `<div class="nf">
            <div class="nf-label">${esc(f.label)}</div>
            <textarea class="nf-input" data-field="${f.key}" rows="2"
              placeholder="${esc(f.placeholder)}">${esc(f.value)}</textarea>
          </div>`,
        )
        .join('')}
      <div class="nf">
        <div class="nf-label">自评</div>
        <div class="rating">
          ${ratings
            .map(
              (r) => `<button class="ropt ${r.selected ? 'on' : ''}" data-rating="${r.value}">
                ${r.value}<span class="rlab">${esc(r.label.replace(/^[一二三四五]\s*/, ''))}</span>
              </button>`,
            )
            .join('')}
        </div>
      </div>
      ${recordBlock}
      <div class="notepanel-actions">
        <button class="ghost" id="btn-note-save" ${canSave(n) ? '' : 'disabled'}>保存</button>
        <button class="ghost" id="btn-note-cancel">取消</button>
      </div>
      ${hint ? `<div class="notecap">${esc(hint)}</div>` : ''}
      <div class="notecap" data-session="${esc(targetId)}"></div>
    </div>`
}

// ─────────────────────────────────────────────────────────────
// 手记面板：事件绑定
// ─────────────────────────────────────────────────────────────

export function bindNotePanel(ctx             )       {
  const s = ctx.state
  const $ = ctx.$

  ctx.view.querySelectorAll('[data-field]').forEach((el) => {
    const ta = el                       
    ta.addEventListener('input', () => {
      const key = ta.dataset.field                          
      s.draftNote = {
        ...s.draftNote,
        texts: { ...s.draftNote.texts, [key]: ta.value },
      }
      // 只更新保存按钮的可用态，不整页重绘（否则会丢失输入焦点）
      const save = $('btn-note-save')                            
      if (save) save.disabled = !canSave(s.draftNote)
    })
  })

  ctx.view.querySelectorAll('[data-rating]').forEach((el) => {
    el.addEventListener('click', () => {
      const v = Number((el               ).dataset.rating)                         
      s.draftNote = {
        ...s.draftNote,
        selfRating: s.draftNote.selfRating === v ? null : v,
      }
      ctx.render()
    })
  })

  $('btn-record')?.addEventListener('click', () => void startRecording(ctx))
  $('btn-record-stop')?.addEventListener('click', () => void stopRecording(ctx))
  $('btn-record-again')?.addEventListener('click', () => void resetRecording(ctx))
  $('btn-record-agree')?.addEventListener('click', () => {
    s.recordingConsented = true
    ctx.saveSettings()
    void startRecording(ctx)
  })

  $('btn-note-save')?.addEventListener('click', () => void saveDraftNote(ctx))
  $('btn-note-cancel')?.addEventListener('click', () => {
    s.notePanelOpen = false
    s.draftNote = emptyNote('', Date.now())
    ctx.render()
  })
}
