/**
 * 手记面板的界面派生
 *
 * 纯函数：把状态派生成界面上该显示什么。四端共用同一份派生，
 * 保证跨端表现一致（ADR-007）。
 */
             
                                            
                                
import { NOTE_FIELDS, NOTE_FIELD_LABELS } from '../../core/src/types.js'
import {
  RATING_LABELS, durationLabel, isNoteEmpty, noteLength,
  bytesLabel, entriesWithAudio,
} from '../../core/src/notes.js'

// ─────────────────────────────────────────────────────────────
// 能力提示
// ─────────────────────────────────────────────────────────────

                                   
               
                    
               
                        
                          
                        
 

/**
 * 根据能力给出提示。
 *
 * 原则：只在「用户想做但做不了」时说话，且说清楚能做什么。
 * 绝不显示技术错误信息。
 */
export function capabilityNotice(
  canRecord         ,
  canTranscribe         ,
)                   {
  let message                = null
  if (!canRecord) {
    message = '此设备不支持录音，可直接用文字记录。'
  } else if (!canTranscribe) {
    message = '此设备不支持语音转文字，录音会照常保存。'
  }
  return { canRecord, canTranscribe, message }
}

/**
 * 录音前的隐私说明。
 *
 * 只在第一次录音前显示一次（之后记住已同意）。
 * 说明音频存哪里、会不会外传。
 */
export const RECORDING_NOTICE =
  '录音只存在这台设备上，不上传。若本机支持语音转文字，' +
  '转写由系统或浏览器提供，可能需联网。'

                               
                
                      
             
                
 

/**
 * 是否需要提示录音说明。
 * @param consented 用户此前是否已同意（存在本地标记）
 */
export function recordingConsent(consented         )               {
  return {
    needsNotice: !consented,
    notice: RECORDING_NOTICE,
  }
}

// ─────────────────────────────────────────────────────────────
// 输入面板
// ─────────────────────────────────────────────────────────────

                                
                
               
               
                     
           
                
 

const PLACEHOLDERS                            = {
  feeling: '这一场下来，心里的感受',
  confusion: '哪里卡住了，哪里不明白',
  question: '想问的问题',
  experience: '身体、场景、干扰等具体情形',
}

export function noteFields(note         )                  {
  return NOTE_FIELDS.map((f) => ({
    key: f,
    label: NOTE_FIELD_LABELS[f],
    value: note.texts[f] ?? '',
    placeholder: PLACEHOLDERS[f],
    length: (note.texts[f] ?? '').length,
  }))
}

/** 自评分选项 */
                               
                   
               
             
                   
 

export function ratingOptions(current                   )                 {
  return ([1, 2, 3, 4, 5]                ).map((v) => ({
    value: v,
    label: RATING_LABELS[v],
    selected: current === v,
  }))
}

// ─────────────────────────────────────────────────────────────
// 录音状态
// ─────────────────────────────────────────────────────────────

                                                                        

                               
                    
                 
                   
                
                      
                   
                 
              
                         
                        
                               
 

export function recorderView(
  state             ,
  elapsedMs        ,
  partial        ,
  audio                  ,
)               {
  let transcriptNote                = null
  if (audio) {
    switch (audio.transcriptStatus) {
      case 'done':
        transcriptNote = null
        break
      case 'failed':
        transcriptNote = '未转写'
        break
      case 'unavailable':
        transcriptNote = '未转写'
        break
      default:
        transcriptNote = null
    }
  }
  return {
    state,
    elapsedMs,
    elapsedLabel: durationLabel(elapsedMs),
    partial,
    audio,
    transcriptNote,
  }
}

// ─────────────────────────────────────────────────────────────
// 详情展示：自述与系统评估并列
// ─────────────────────────────────────────────────────────────

                                    
               
                 
              
                    
                                                 
                   
                                                     
           
          
                         
                           
                          
          
 

                                      
               
              
               
                   
                                                                     
 

/**
 * 自述与系统评估并列。
 *
 * 明确区分两者性质：
 *   自述 = 用户自己的话
 *   观测 = 系统从仪轨数据里看到的
 *
 * 不合成总分，不做一致性暗示。
 */
export function noteDetail(
  note                     ,
  systemGrade        ,
  systemGradeNote        ,
  systemDimensions                                                         ,
)                                                                  {
  const system                      = {
    title: '系统观测',
    note: '依《止观》诸部所立标准，由仪轨数据推得',
    grade: systemGrade,
    gradeNote: systemGradeNote,
    dimensions: systemDimensions,
  }

  if (!note || isNoteEmpty(note)) {
    return { self: null, system }
  }

  const fields = NOTE_FIELDS
    .map((f) => ({
      label: NOTE_FIELD_LABELS[f],
      value: (note.texts[f] ?? '').trim(),
    }))
    .filter((f) => f.value.length > 0)

  const self                    = {
    title: '自己的话',
    note: '本次禅修的记录',
    fields,
    rating: note.selfRating
      ? { value: note.selfRating, label: RATING_LABELS[note.selfRating] }
      : null,
    audio: note.audio
      ? {
          durationLabel: durationLabel(note.audio.durationMs),
          transcriptLabel: note.audio.transcript,
          hasTranscript: note.audio.transcript.trim().length > 0,
        }
      : null,
  }

  return { self, system }
}

/** 手记是否可保存 */
export function canSave(note         )          {
  return !isNoteEmpty(note)
}

/** 保存前的提示（空则不显示） */
export function saveHint(note         )                {
  if (isNoteEmpty(note)) return '还没有内容'
  if (noteLength(note) === 0 && !note.audio && note.selfRating === null) {
    return '还没有内容'
  }
  return null
}

// ─────────────────────────────────────────────────────────────
// 录音存储管理
// ─────────────────────────────────────────────────────────────

                              
             
               
             
               
               
                    
              
                  
            
                       
                        
                                                      
 

/**
 * 录音存储的呈现。
 *
 * 只在超出上限时提示——平时不打扰。
 */
export function storageView(
  notes                         ,
  maxCount        ,
)              {
  const withAudio = entriesWithAudio(notes)
  const bytes = withAudio.reduce((s, n) => s + (n.audio?.bytes ?? 0), 0)
  const overflow = Math.max(0, withAudio.length - maxCount)
  const removable = withAudio
    .slice(maxCount)
    .map((n) => ({
      audioId: n.audio .id,
      label: `${new Date(n.audio .createdAt).getMonth() + 1} 月 ${new Date(n.audio .createdAt).getDate()} 日`,
    }))

  let notice                = null
  if (overflow > 0) {
    notice = `录音已存 ${withAudio.length} 条，超出上限 ${maxCount} 条。可清理较早的 ${overflow} 条，文字记录会保留。`
  }

  return {
    count: withAudio.length,
    usage: bytesLabel(bytes),
    overLimit: overflow > 0,
    overflow,
    notice,
    removable,
  }
}
