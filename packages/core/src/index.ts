/**
 * 禅修 · 领域内核
 *
 * 零依赖、零平台 API。apps/* 依赖本包，packages/core 不依赖任何东西。
 */

export * from './types.ts'

// 单元库
export {
  ALL_UNITS, LIBRARY_VERSION,
  getUnit, requireUnit, unitsByCategory, unitsByTag, searchUnits,
  resolveVariant, validateLibrary,
  CLOCK_UNITS, BOARD_UNITS, RISE_UNITS, RITUAL_UNITS, COLLECTIVE_UNITS, LIFE_UNITS,
} from './units/index.ts'

// 堂规
export { TEMPLE_DEFAULT, HOME_DEFAULT } from './profiles/temple-default.ts'

// 编排
export {
  schedule, expandUnits, applyOverrides, effectiveDuration,
  buildAlarms, formatClock, formatStamp,
  withinAvailability, nextAvailableStart, compressionFactor, degradeScents,
  standardDay, SCENT_SKELETON, localMidnight, secondsOfDay,
  type ScheduleOptions,
} from './scheduler.ts'

// 旁白
export {
  narrate, narrateTransition, narrateResume, narrateWarning,
  adaptPronoun, VOICE_PROFILES,
} from './narrator.ts'

// 会话
export {
  createSession, tick, markDone, interrupt, resume, finish, summarize,
  indexAt, currentEvent, nextEvent, emptyStats,
} from './session.ts'

// 评估（依经典标准，见 ADR-006）
export {
  assess, observe, computeGrade, computeMetrics, summaryOf,
  DIMENSION_KEYS, DIMENSION_SOURCES,
  type DimensionKey, type Observations,
} from './assessment.ts'

// 历史
export {
  createHistoryStore, entryFrom, buildTrend, hasTrend, summarizeTrend,
  assessmentOf, metricSeries,
  HISTORY_KEY, HISTORY_LIMIT, TREND_MIN,
  type HistoryStore, type TrendPoint, type TrendSummary,
} from './history.ts'

// 手记（禅修记录，见 ADR-007）
export {
  emptyTexts, emptyNote, validateNote, normalizeNote, isNoteEmpty,
  noteText, noteLength, ratingLabel,
  audioMeta, durationLabel,
  attachNote, noteOf, entriesWithAudio, audioOverflow,
  removeAudio, audioUsage, bytesLabel,
  exportNotes, importNotes,
  MAX_TEXT_LENGTH, MAX_AUDIO_BYTES, MAX_AUDIO_COUNT, RATING_LABELS,
  type HistoryWithNotes, type NoteExport, type AudioUsage,
} from './notes.ts'

// 点评（阿藏式路由 + 人物语料，见 ADR-008）
export {
  buildReview, routeFigures, detectTopics, factsFrom,
  buildDelegation, practiceSummary,
  buildReviewMessages, parseModelReview, applyModelReview, REVIEW_RULES,
  attachReview, reviewOf, exportReviews, importReviews,
  TOPIC_SYNONYMS, REVIEW_KEY, REVIEW_DONE_KEY, REVIEW_FIGURES,
  type ZenReview, type ReviewPoint, type FigureCandidate,
  type ReviewFigure, type ReviewSaying, type ReviewPromptInput, type ParsedReview,
  type PracticeSummary, type CarryOver, type ReviewStore, type ReviewExport,
} from './review.ts'

// 一日作息（禅七日程模板）
export {
  ZEN7_DAY, DAILY_TEMPLATES, dailyItems, dailyCoverage,
} from './daily.ts'
export type {
  DailySchedule, DailyScent, DailyTask,
} from './daily.ts'

// 典籍
export {
  SCRIPTURES, scripturesByTitle,
  type Scripture,
} from './scriptures.ts'

// 开示（虚云、一诚法语索引）
export {
  TEACHINGS, teachingsByAuthor, teachingsByKind, teachingOf,
  TEACHING_KIND_NAMES,
  type Teaching, type TeachingKind,
} from './teachings.ts'

// 平台能力契约的类型（实现在 packages/platform）
export type {
  AudioRecorder, BlobStore, RecordedAudio, Transcriber, TranscriptionResult, ExactAlarm,
  AudioMeta, ZenNote, NoteTexts, NoteField, SelfRating,
  LlmConfig, LlmMessage, LlmClient,
} from './types.ts'
export { NOTE_FIELDS, NOTE_FIELD_LABELS } from './types.ts'

// 静音
export {
  ALLOWED_CHANNELS, FORBIDDEN_CHANNELS, isChannelAllowed, auditChannels,
  silentSessionConfig, ALLOWED_TONES, isToneAllowed, SCREEN_CONSTRAINTS,
  type AudioSessionConfig, type AllowedTone,
} from './silence.ts'

// 音频
export { AUDIO_SPECS, meaningOf, groupByMeaning, type AudioSpec } from './audio/specs.ts'
export { RitualAudio, type BusOptions } from './audio/webaudio.ts'
