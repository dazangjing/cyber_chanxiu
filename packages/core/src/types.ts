/**
 * 禅修 · 领域类型定义
 *
 * 对应设计文档 §11「数据模型完整版」。
 * 本文件不依赖任何运行时，是整个工程的类型基座。
 */

// ─────────────────────────────────────────────────────────────
// 基础
// ─────────────────────────────────────────────────────────────

/** 禅林执事 */
export type RoleId =
  | '维那'      // 调度、喊口令、报时
  | '监香'      // 巡察、警策
  | '监值'      // 帘门、开关
  | '当值'      // 敲板木鱼、报钟
  | '悦众'      // 引磬、候命、门外配合
  | '散香师'    // 供茶供食
  | '护七'      // 供具递物
  | '香灯'      // 点香供灯
  | '司水'      // 供水
  | '夜巡'      // 巡夜报更
  | '和尚'      // 开示、考功
  | '班首'      // 开示
  | '众'        // 全体

export const ALL_ROLES: RoleId[] = [
  '维那', '监香', '监值', '当值', '悦众', '散香师',
  '护七', '香灯', '司水', '夜巡', '和尚', '班首', '众',
]

/** 单元六大类 */
export type UnitCategory = 'CLK' | 'BRD' | 'RSE' | 'RIT' | 'COL' | 'LIF'

export const CATEGORY_NAMES: Record<UnitCategory, string> = {
  CLK: '时钟类',
  BRD: '香板类',
  RSE: '起止类',
  RIT: '仪轨类',
  COL: '集体类',
  LIF: '生活类',
}

/** 音效标识 */
export type AudioId =
  | 'woodfish' | 'woodfish_2'
  | 'board' | 'board_soft' | 'hardwood'
  | 'fish' | 'bell' | 'bell_far'
  | 'qing' | 'qing_soft' | 'bang'
  | 'door' | 'curtain' | 'water' | 'footstep' | 'burn'

/** 提醒强度 */
export type Level = 'soft' | 'normal' | 'attn' | 'stop'

export const LEVEL_GAIN: Record<Level, number> = {
  soft: 0.25,
  normal: 0.55,
  attn: 0.85,
  stop: 0.0,
}

/** 变体名 */
export type VariantName = 'monastic' | 'lay' | 'silent'

// ─────────────────────────────────────────────────────────────
// 单元
// ─────────────────────────────────────────────────────────────

/** 声音/震动/语音信号 */
export interface Signal {
  /** 音效 id */
  audio?: AudioId
  /** 震动时长(ms) */
  vibration?: number
  /** 语音内容（原文） */
  utterance?: string
  /** 熄屏界面上的信号说明，如「木鱼二下」 */
  label?: string
}

/** 角色在某个单元中的行为 */
export interface RoleAction {
  role: RoleId
  /** 动作描述（用原文词汇） */
  action: string
  /** 原话，逐字取自仪轨原文 */
  utterance?: string
  /** 该角色在此单元发出的音效 */
  audio?: AudioId
  /** 旁白粒度 */
  narrate?: 'full' | 'terse' | 'silent'
}

/** 时长（秒） */
export interface Duration {
  nominal: number
  min: number
  max: number
}

/** 单元变体 */
export interface UnitVariant {
  name: VariantName
  /** 覆盖角色行为 */
  roles?: RoleAction[]
  /** 覆盖时长 */
  duration?: { nominal: number }
  /** 覆盖信号 */
  signals?: { start?: Signal; end?: Signal }
  /** 备注 */
  note?: string
}

/** 出处 */
export interface UnitSource {
  book: '仪规' | '虚云法语' | '一诚法语'
  page?: number
  quote?: string
}

/**
 * 解释的依据等级。
 *
 * 分三级，是为了让人知道哪句话有多可靠——不把通说冒充经文，
 * 也不把应用解读写成祖师原话。
 *
 * - `text`：原文自陈理由。引文逐字取自《禅七仪规》，由机检守住。
 * - `tradition`：禅门通说。依传统规矩与教理而立，不标具体经文出处。
 * - `app`：本应用的今用解读。给现代居士的落地说明，不是经典原话。
 */
export type WhyBasis = 'text' | 'tradition' | 'app'

/** 为何如此：动因、目的与效果 */
export interface RitualWhy {
  /** 为何这么做 */
  why: string
  /** 要达到的目的与效果 */
  effect: string
  /** 依据等级 */
  basis: WhyBasis
  /** 原文依据（basis 为 text 时必填，须逐字命中《禅七仪规》） */
  quote?: string
}

/** 仪轨的动作细节（一步一条，逐字或据原书改写） */
export interface RitualStep {
  /** 这一步做什么 */
  text: string
  /** 分类：姿态 / 手脚 / 器物 / 方位 / 声音 / 目光 */
  aspect?: 'posture' | 'hands' | 'feet' | 'objects' | 'direction' | 'sound' | 'gaze'
  /** 原书出处 */
  source?: string
  /** 为何这一步这样 */
  why?: RitualWhy
}

/** 原子法仪单元 */
export interface RitualUnit {
  id: string
  name: string
  category: UnitCategory
  chapter: string
  source: UnitSource
  roles: RoleAction[]
  signals: { start: Signal; end: Signal }
  duration: Duration
  variants: Record<string, UnitVariant>
  /** 是否可被家庭模式压缩 */
  compressible: boolean
  tags: string[]
  /** 寺院锁定，用户不可改 */
  locked: boolean
  /** 动作细节（鞋子摆放、坐姿等），逐条 */
  steps?: RitualStep[]
  /** 标准图（依《禅七仪规》所载图示命名），无图则为空 */
  figure?: string
  /** 一句话提要 */
  gist?: string
  /** 为何如此：这一动作的动因、目的与效果 */
  why?: RitualWhy
}

// ─────────────────────────────────────────────────────────────
// 堂规 Profile
// ─────────────────────────────────────────────────────────────

export interface UnitOverride {
  /** 目标单元 id */
  target: string
  enabled?: boolean
  variant?: VariantName
  duration?: { nominal?: number; min?: number; max?: number }
  /** 换用另一个单元 */
  replaceWith?: string
  /** 最多连续出现次数 */
  maxConsecutive?: number
}

export interface ProfileDefaults {
  /** 预备音提前量（秒） */
  preAlarmSeconds: number
  /** 环境音 */
  ambientEnabled: boolean
  /** 旁白开关 */
  voiceEnabled: boolean
  narrationLevel: 'full' | 'terse' | 'silent'
  /** 允许的压缩比例上限 0~1 */
  compressionAllowed: number
}

export interface TempleProfile {
  id: string
  name: string
  temple?: string
  version: string
  description?: string
  overrides: UnitOverride[]
  /** 角色映射：本堂角色 -> 实际扮演者角色 */
  roleMap: Partial<Record<RoleId, RoleId>>
  customUnits: RitualUnit[]
  defaults: ProfileDefaults
}

// ─────────────────────────────────────────────────────────────
// 日程
// ─────────────────────────────────────────────────────────────

/** 时刻，秒自午夜起 */
export type TimeOfDay = number

export interface TimeWindow {
  start: TimeOfDay
  end: TimeOfDay
}

export interface SegmentPlan {
  unitId: string
  variant?: VariantName
  /** 相对支香开始的偏移（秒） */
  offset?: number
  /** 覆盖标称时长 */
  duration?: number
}

export interface ScentSlot {
  /** 香名，如「早课香」 */
  name: string
  start: TimeOfDay
  length: number
  segments: SegmentPlan[]
  /** 是否小解七 */
  isResolve: boolean
}

export interface OpeningSlot {
  name: string
  start: TimeOfDay
  length: number
  /** 法语出处 */
  book: '虚云法语' | '一诚法语'
}

export interface MealSlot {
  name: string
  start: TimeOfDay
  length: number
}

export interface DayPlan {
  dayIndex: number
  scents: ScentSlot[]
  openings: OpeningSlot[]
  meals: MealSlot[]
}

export type MergePolicy = 'none' | 'family'

export interface ScheduleInput {
  days: number
  dayPlans: DayPlan[]
  profile: TempleProfile
  availability?: TimeWindow[]
  compression: number
  mergePolicy: MergePolicy
  /** 起始日期（毫秒时间戳） */
  epoch: number
}

// ─────────────────────────────────────────────────────────────
// 编排产物
// ─────────────────────────────────────────────────────────────

/** 排程后的事件 */
export interface UnitEvent {
  /** 唯一 id（含日期与序号） */
  id: string
  unitId: string
  unit: RitualUnit
  variant: VariantName
  /** 绝对开始时刻（毫秒时间戳） */
  start: number
  /** 绝对结束时刻 */
  end: number
  /** 实际时长（秒） */
  duration: number
  /** 该单元由谁扮演 */
  role: RoleId
  /** 角色动作 */
  action: string
  /** 开始信号 */
  startSignal: Signal
  /** 结束信号 */
  endSignal: Signal
  /** 是否被压缩过 */
  compressed: boolean
  /** 所属支香名 */
  scent: string
  /** 第几日 */
  dayIndex: number
}

export interface AlarmSpec {
  id: string
  /** 触发时刻（毫秒） */
  at: number
  level: Level
  audio?: AudioId
  vibration?: number
  utterance?: string
  /** 关联的单元事件 id */
  unitId: string
  /** 用途：预备 / 开始 / 结束 */
  kind: 'pre' | 'start' | 'end'
}

/**
 * 精确闹钟能力契约（ADR-005 的平台职责）
 *
 * 页面内的 setInterval 会被系统节流：熄屏后闹钟会延迟，
 * 进程被回收后甚至不响。要真正可靠，必须交给系统闹钟：
 *   - Android：AlarmManager.setExactAndAllowWhileIdle
 *   - iOS：UNUserNotificationCenter 本地通知
 *   - 鸿蒙：后台任务 / 通知
 *
 * 逻辑在 core，各端只实现「怎么登记」。
 */
export interface ExactAlarm {
  /** 登记一个闹钟 */
  schedule(spec: AlarmSpec): Promise<void>
  /** 取消一个闹钟 */
  cancel(id: string): Promise<void>
  /** 取消全部（重建日程时用） */
  cancelAll(): Promise<void>
}

export interface SessionPlan {
  id: string
  profileId: string
  libraryVersion: string
  days: number
  events: UnitEvent[]
  alarms: AlarmSpec[]
  /** 编排过程中的提示（只显示一次，如「已精简为每日 4 支香」） */
  notices: string[]
}

// ─────────────────────────────────────────────────────────────
// 会话
// ─────────────────────────────────────────────────────────────

export type SessionPhase =
  | 'idle'
  | 'armed'
  | 'active'
  | 'settling'
  | 'paused'
  | 'interrupted'
  | 'emergency'
  | 'completed'

export type InterruptionKind = 'L1' | 'L2' | 'L3'

export interface Interruption {
  at: number
  kind: InterruptionKind
  reason: string
  resumedAt?: number
}

export interface SessionStats {
  totalPlanned: number
  totalDone: number
  totalSkipped: number
  sitMinutes: number
  walkMinutes: number
  bellCount: number
  /** 警策次数（昏沉的直接痕迹） */
  warnings: number
  /** 下位次数（昏沉重者跪参立参） */
  demotions: number
  /** 警策后仍不移位的次数 */
  resistedWarnings: number
  /** 各单元的实际时长偏差（毫秒，正数为超时） */
  timeDrift: number
}

export interface SessionCursor {
  unitIndex: number
  phase: SessionPhase
  enteredAt: number
  elapsedInUnit: number
}

export interface Session {
  id: string
  profileId: string
  libraryVersion: string
  startedAt: number
  endedAt?: number
  status: 'running' | 'paused' | 'stopped' | 'completed'
  cursor: SessionCursor
  completedUnits: string[]
  skippedUnits: string[]
  /** 单元实际结束时刻（毫秒时间戳），用于计算准点偏差 */
  actualEnds: Record<string, number>
  interruptions: Interruption[]
  stats: SessionStats
}

// ─────────────────────────────────────────────────────────────
// 旁白
// ─────────────────────────────────────────────────────────────

export interface VoiceParams {
  rate: number
  pitch: number
  /** 句间留白 ms */
  pause: number
  reverb: number
  timbre: 'wood' | 'stone' | 'bell' | 'plain'
}

export interface Narration {
  /** 文本 */
  text: string
  /** 说话人 */
  speaker: RoleId
  /** 语音参数 */
  voice: VoiceParams
  /** 是否为引号内的原文 */
  quoted: boolean
}

// ─────────────────────────────────────────────────────────────
// 评估（依据经典，见 ADR-006）
// ─────────────────────────────────────────────────────────────

/** 维度状态：用止观语汇，不用分数 */
export type DimensionState = '安' | '略' | '昏' | '缺' | '乱'

/** 评估维度 */
export interface AssessmentDimension {
  /** 维度键 */
  key: string
  /** 维度名（中文） */
  label: string
  /** 状态 */
  state: DimensionState
  /** 事实性描述，只陈述观测到的现象，不下评价 */
  detail: string
  /** 经典出处 */
  source: string
}

/** 综合等第：传统禅修讲等第，不讲百分比 */
export type Grade = '上' | '中' | '下' | '未'

/** 一次禅修的评估 */
export interface Assessment {
  sessionId: string
  /** 评估时刻 */
  at: number
  /** 综合等第 */
  grade: Grade
  /** 各维度 */
  dimensions: AssessmentDimension[]
  /** 供趋势图使用的数值序列 */
  metrics: AssessmentMetrics
}

/** 趋势用数值 */
export interface AssessmentMetrics {
  /** 完成率 0~1 */
  completion: number
  /** 静坐分钟 */
  sitMinutes: number
  /** 行香分钟 */
  walkMinutes: number
  /** 警策次数 */
  warnings: number
  /** 下位次数 */
  demotions: number
  /** 中断次数 */
  interruptions: number
  /** 按时率 0~1 */
  punctuality: number
  /** 综合指数 0~100（仅用于趋势曲线，不代表好坏） */
  index: number
}

/** 历史记录条目 */
export interface HistoryEntry {
  id: string
  /** 开始时刻 */
  startedAt: number
  /** 结束时刻 */
  endedAt: number
  /** 时长（分钟） */
  minutes: number
  /** 计划支香数 */
  scents: number
  /** 完成的单元数 */
  unitsDone: number
  /** 略过的单元数 */
  unitsSkipped: number
  /** 评估 */
  assessment: Assessment
}

// ─────────────────────────────────────────────────────────────
// 禅修手记（自述 + 录音，见 ADR-007）
// ─────────────────────────────────────────────────────────────

/** 手记的四类文字 */
export interface NoteTexts {
  /** 感受 */
  feeling: string
  /** 困惑 */
  confusion: string
  /** 问题 */
  question: string
  /** 体验 */
  experience: string
}

/** 手记四类的键 */
export const NOTE_FIELDS = ['feeling', 'confusion', 'question', 'experience'] as const
export type NoteField = (typeof NOTE_FIELDS)[number]

export const NOTE_FIELD_LABELS: Record<NoteField, string> = {
  feeling: '感受',
  confusion: '困惑',
  question: '问题',
  experience: '体验',
}

/** 自评分 1~5 */
export type SelfRating = 1 | 2 | 3 | 4 | 5

/** 录音元数据（音频本体另存） */
export interface AudioMeta {
  /** 录音 id，用于取音频 */
  id: string
  /** 时长（毫秒） */
  durationMs: number
  /** MIME 类型 */
  mime: string
  /** 创建时刻 */
  createdAt: number
  /** 转写文本；为空表示未转写或转写失败 */
  transcript: string
  /** 转写状态 */
  transcriptStatus: 'none' | 'done' | 'failed' | 'unavailable'
  /** 字节数 */
  bytes: number
}

/** 一次禅修的手记 */
export interface ZenNote {
  /** 关联的会话 id */
  sessionId: string
  /** 记录时刻 */
  createdAt: number
  /** 四类文字 */
  texts: NoteTexts
  /** 自评分 */
  selfRating: SelfRating | null
  /** 录音（可选） */
  audio: AudioMeta | null
}

/** 手记是否为空（无任何内容） */
export function isNoteEmpty(note: ZenNote): boolean {
  const hasText = NOTE_FIELDS.some((f) => note.texts[f].trim().length > 0)
  return !hasText && note.selfRating === null && !note.audio
}

// ─────────────────────────────────────────────────────────────
// 平台能力契约（ADR-007）
// ─────────────────────────────────────────────────────────────

/** 录得的音频 */
export interface RecordedAudio {
  /** 音频数据 */
  blob: Blob
  /** 时长（毫秒） */
  durationMs: number
  /** MIME 类型 */
  mime: string
}

/** 转写结果 */
export interface TranscriptionResult {
  /** 转写文本；空串表示无内容或失败 */
  text: string
  /** 是否成功 */
  ok: boolean
  /** 失败原因（仅用于本地调试，不呈现给用户） */
  reason?: string
}

/** 录音能力契约 */
export interface AudioRecorder {
  /** 当前环境是否支持 */
  readonly supported: boolean
  /** 开始录音；不支持时抛错 */
  start(): Promise<void>
  /** 停止并返回音频 */
  stop(): Promise<RecordedAudio>
  /** 取消录音并丢弃数据 */
  cancel(): void
  /** 电平回调（可选，用于波形显示） */
  onLevel?(cb: (level: number) => void): void
}

/** 语音转写能力契约 */
export interface Transcriber {
  /** 当前环境是否支持 */
  readonly supported: boolean
  /** 是否支持实时出字 */
  readonly realtime: boolean
  /** 开始转写 */
  start(): Promise<void>
  /** 停止并返回结果 */
  stop(): Promise<TranscriptionResult>
  /** 取消 */
  cancel(): void
  /** 实时文本回调（可选） */
  onPartial?(cb: (text: string) => void): void
}

// ─────────────────────────────────────────────────────────────
// 大模型（禅修心得点评，可选能力）
// ─────────────────────────────────────────────────────────────

/**
 * 大模型服务配置（OpenAI 兼容）
 *
 * 用户自填：本地推理服务（Ollama / LM Studio）、云端服务、自建网关皆可。
 * **不预置任何 endpoint**——发到哪里由用户自己决定。
 */
export interface LlmConfig {
  /** 服务地址（如 http://127.0.0.1:11434/v1） */
  baseUrl: string
  /** 密钥（本地服务可留空） */
  apiKey: string
  /** 模型名 */
  model: string
  /** 采样温度，缺省 0.7 */
  temperature?: number
}

/** 一条对话消息 */
export interface LlmMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/**
 * 大模型能力契约。
 *
 * 逻辑在 core，各端只实现「怎么把话送出去」——
 * 与录音/转写同一路子（ADR-005、ADR-007）。
 */
export interface LlmClient {
  /** 当前环境是否支持（无网络环境返回 false） */
  readonly supported: boolean
  /** 发一轮对话，取回回复文本 */
  chat(messages: LlmMessage[], signal?: AbortSignal): Promise<string>
}

// ─────────────────────────────────────────────────────────────
// 静音
// ─────────────────────────────────────────────────────────────

export type ChannelKind =
  | 'alarm'
  | 'marketing'
  | 'achievement'
  | 'streak'
  | 'social'
  | 'recommendation'
  | 'onboarding_nudge'
  | 'daily_reminder'
  | 'update_notice'
  | 'crash_remote'
  | 'analytics'

export interface ChannelPolicy {
  id: string
  kind: ChannelKind
  allowed: boolean
  sound?: 'ritual' | null
  escalate: boolean
}

// ─────────────────────────────────────────────────────────────
// 存储
// ─────────────────────────────────────────────────────────────

export interface StorageAdapter {
  get<T>(key: string): Promise<T | null>
  set<T>(key: string, value: T): Promise<void>
  remove(key: string): Promise<void>
  keys(): Promise<string[]>
}

/**
 * 二进制存储（录音）。
 *
 * 与 StorageAdapter 分开：录音是二进制大对象，
 * Web 用 IndexedDB，Android/iOS 用各自的文件系统。
 */
export interface BlobStore {
  put(id: string, blob: Blob): Promise<void>
  get(id: string): Promise<Blob | null>
  remove(id: string): Promise<void>
  list(): Promise<string[]>
  /** 总占用字节数 */
  usage(): Promise<number>
}
