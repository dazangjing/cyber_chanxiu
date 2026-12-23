/**
 * 禅修 · 领域内核
 *
 * 零依赖、零平台 API。apps/* 依赖本包，packages/core 不依赖任何东西。
 */

export * from './types.js'

// 单元库
export {
  ALL_UNITS, LIBRARY_VERSION,
  getUnit, requireUnit, unitsByCategory, unitsByTag, searchUnits,
  resolveVariant, validateLibrary,
  CLOCK_UNITS, BOARD_UNITS, RISE_UNITS, RITUAL_UNITS, COLLECTIVE_UNITS, LIFE_UNITS,
} from './units/index.js'

// 堂规
export { TEMPLE_DEFAULT, HOME_DEFAULT } from './profiles/temple-default.js'

// 编排
export {
  schedule, expandUnits, applyOverrides, effectiveDuration,
  buildAlarms, formatClock, formatStamp,
  withinAvailability, nextAvailableStart, compressionFactor, degradeScents,
  standardDay, SCENT_SKELETON, localMidnight, secondsOfDay,
                       
} from './scheduler.js'

// 旁白
export {
  narrate, narrateTransition, narrateResume, narrateWarning,
  adaptPronoun, VOICE_PROFILES,
} from './narrator.js'

// 会话
export {
  createSession, tick, markDone, interrupt, resume, finish, summarize,
  indexAt, currentEvent, nextEvent, emptyStats,
} from './session.js'

// 评估（依经典标准，见 ADR-006）
export {
  assess, observe, computeGrade, computeMetrics, summaryOf,
  DIMENSION_KEYS, DIMENSION_SOURCES,
                                       
} from './assessment.js'

// 历史
export {
  createHistoryStore, entryFrom, buildTrend, hasTrend, summarizeTrend,
  assessmentOf, metricSeries,
  HISTORY_KEY, HISTORY_LIMIT, TREND_MIN,
                                                        
} from './history.js'

// 手记（禅修记录，见 ADR-007）
export {
  emptyTexts, emptyNote, validateNote, normalizeNote, isNoteEmpty,
  noteText, noteLength, ratingLabel,
  audioMeta, durationLabel,
  attachNote, noteOf, entriesWithAudio, audioOverflow,
  removeAudio, audioUsage, bytesLabel,
  exportNotes, importNotes,
  MAX_TEXT_LENGTH, MAX_AUDIO_BYTES, MAX_AUDIO_COUNT, RATING_LABELS,
                                                          
} from './notes.js'

// 点评（阿藏式路由 + 人物语料，见 ADR-008）
export {
  buildReview, routeFigures, detectTopics, factsFrom,
  buildDelegation, practiceSummary,
  buildReviewMessages, parseModelReview, applyModelReview, REVIEW_RULES,
  attachReview, reviewOf, exportReviews, importReviews,
  TOPIC_SYNONYMS, REVIEW_KEY, REVIEW_DONE_KEY, REVIEW_FIGURES,
                                                         
                                                                                  
                                                                            
} from './review.js'

// 一日作息（禅七日程模板）
export {
  ZEN7_DAY, DAILY_TEMPLATES, dailyItems, dailyCoverage,
} from './daily.js'
             
                                       
                   

// 典籍
export {
  SCRIPTURES, scripturesByTitle,
                 
} from './scriptures.js'

// 开示（虚云、一诚法语索引）
export {
  TEACHINGS, teachingsByAuthor, teachingsByKind, teachingOf,
  TEACHING_KIND_NAMES,
                                   
} from './teachings.js'

// 平台能力契约的类型（实现在 packages/platform）
             
                                                                                        
                                                       
                                   
                   
export { NOTE_FIELDS, NOTE_FIELD_LABELS } from './types.js'

// 静音
export {
  ALLOWED_CHANNELS, FORBIDDEN_CHANNELS, isChannelAllowed, auditChannels,
  silentSessionConfig, ALLOWED_TONES, isToneAllowed, SCREEN_CONSTRAINTS,
                                            
} from './silence.js'

// 音频
export { AUDIO_SPECS, meaningOf, groupByMeaning,                } from './audio/specs.js'
export { RitualAudio,                 } from './audio/webaudio.js'
