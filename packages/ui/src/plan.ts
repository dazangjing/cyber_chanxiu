/**
 * 禅修计划：日历式编排的界面派生与计划操作（纯函数）
 *
 * 计划分两层：
 *   - **日程骨架**（哪一天、哪些时段、每段放什么原子活动）——用户在计划页编辑
 *   - **编排结果**（core 的 schedule()）——由骨架算出绝对时刻与角色
 *
 * 本模块只做骨架层的纯计算；真正的时间编排交给 core。
 */
import type {
  DayPlan, SegmentPlan, RitualUnit,
} from '../../core/src/types.ts'
import { getUnit } from '../../core/src/units/index.ts'
import { standardDay } from '../../core/src/scheduler.ts'
import { ZEN7_DAY, type DailySchedule } from '../../core/src/daily.ts'

// ─────────────────────────────────────────────────────────────
// 计划骨架
// ─────────────────────────────────────────────────────────────

/** 一天中的一个时段（如「早课香 05:00–06:00」） */
export interface PlanSlot {
  id: string
  /** 时段名，如「早课香」 */
  name: string
  /** 起始时刻（秒，自 00:00 起） */
  start: number
  /** 时长（秒） */
  length: number
  /** 该时段内的原子活动（unit id 序列） */
  segments: SegmentPlan[]
  /** 是否小解七 */
  isResolve: boolean
}

/** 一整份计划骨架 */
export interface PlanSkeleton {
  /** 共几天 */
  days: number
  /** 每天的时段 */
  slots: PlanSlot[]
}

// ─────────────────────────────────────────────────────────────
// 模式预设
// ─────────────────────────────────────────────────────────────

export type PlanPreset = 'convenient' | 'intensive' | 'home' | 'custom'

export interface PlanPresetInfo {
  key: PlanPreset
  label: string
  hint: string
}

/** 可选的模式预设 */
export const PLAN_PRESETS: PlanPresetInfo[] = [
  { key: 'convenient', label: '方便禅七', hint: '每日两支，早晚各一，中间留足休息' },
  { key: 'intensive', label: '精进禅七', hint: '每日三支，依《禅七仪规》早晚四支香' },
  { key: 'home', label: '居家', hint: '在家不拘形式：早晚各一段，坐禅与行香自选，时段可再调' },
  { key: 'custom', label: '自定义', hint: '从空白开始，自己安排时段' },
]

/** 预设对应的日程（一天为单位） */
export function presetDay(preset: PlanPreset): PlanSlot[] {
  if (preset === 'intensive') {
    return [
      slot('早课香', 5 * 3600, 3600, ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'BRD.JING_CE', 'RSE.STOP_SILENCE']),
      slot('午板香', 11 * 3600 + 1800, 3600, ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE']),
      slot('晚四支香', 21 * 3600, 3600, ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'BRD.JING_CE', 'RSE.STOP_SILENCE']),
    ]
  }
  if (preset === 'home') {
    return [
      slot('晨坐', 7 * 3600, 1800, ['RSE.CALL_START', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE']),
      slot('午坐', 12 * 3600, 1200, ['RSE.CALL_START', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE']),
      slot('晚坐', 21 * 3600, 1800, ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE']),
    ]
  }
  if (preset === 'convenient') {
    return [
      slot('早课香', 6 * 3600, 1800, ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE']),
      slot('晚课香', 20 * 3600, 1800, ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE']),
    ]
  }
  return []
}

function slot(name: string, start: number, length: number, ids: string[]): PlanSlot {
  return {
    id: `slot-${name}-${start}`,
    name,
    start,
    length,
    segments: ids.map((unitId) => ({ unitId })),
    isResolve: false,
  }
}

// ─────────────────────────────────────────────────────────────
// 骨架操作（纯函数，返回新骨架）
// ─────────────────────────────────────────────────────────────

/** 用预设铺满整份计划 */
export function applyPreset(days: number, preset: PlanPreset): PlanSkeleton {
  const slots: PlanSlot[] = []
  for (let d = 1; d <= days; d++) {
    for (const s of presetDay(preset)) {
      slots.push({
        ...s,
        id: `d${d}-${s.id}`,
        segments: s.segments.map((x) => ({ ...x })),
      })
    }
  }
  return { days, slots }
}

/**
 * 用一日作息（禅七模板）铺满整份计划。
 *
 * 支香进「香」时段，吃饭、吃茶、休息、安息进「行」时段——
 * 一日禅修本就是香与行的交替。
 */
export function applyDailyTemplate(
  sk: PlanSkeleton,
  days: number,
  day: DailySchedule = ZEN7_DAY,
): PlanSkeleton {
  const slots: PlanSlot[] = []
  for (let d = 1; d <= days; d++) {
    for (const sc of day.scents) {
      slots.push({
        id: `d${d}-${sc.id}`,
        name: sc.name,
        start: sc.start,
        length: sc.duration,
        segments: sc.segments.map((unitId) => ({ unitId })),
        isResolve: false,
      })
    }
    for (const t of day.tasks) {
      slots.push({
        id: `d${d}-${t.id}`,
        name: t.name,
        start: t.start,
        length: t.duration,
        // 生活行不属于「原子活动」，用空段表示（界面上按行显示）
        segments: [],
        isResolve: false,
      })
    }
  }
  return { days, slots }
}

/** 换某一天为某个预设（局部调整） */
export function applyPresetToDay(
  sk: PlanSkeleton,
  dayIndex: number,
  preset: PlanPreset,
): PlanSkeleton {
  const others = sk.slots.filter((s) => !s.id.startsWith(`d${dayIndex}-`))
  const fresh = presetDay(preset).map((s) => ({
    ...s,
    id: `d${dayIndex}-${s.id}`,
    segments: s.segments.map((x) => ({ ...x })),
  }))
  return { ...sk, slots: [...others, ...fresh] }
}

/** 改一个时段的时间 */
export function moveSlot(
  sk: PlanSkeleton,
  slotId: string,
  start: number,
  length?: number,
): PlanSkeleton {
  return {
    ...sk,
    slots: sk.slots.map((s) =>
      s.id === slotId ? { ...s, start, length: length ?? s.length } : s,
    ),
  }
}

/** 改一个时段的名字 */
export function renameSlot(sk: PlanSkeleton, slotId: string, name: string): PlanSkeleton {
  return {
    ...sk,
    slots: sk.slots.map((s) => (s.id === slotId ? { ...s, name } : s)),
  }
}

/** 在时段里插入一个原子活动 */
export function addSegment(
  sk: PlanSkeleton,
  slotId: string,
  unitId: string,
  at?: number,
): PlanSkeleton {
  return {
    ...sk,
    slots: sk.slots.map((s) => {
      if (s.id !== slotId) return s
      const segs = [...s.segments]
      const at2 = at ?? segs.length
      segs.splice(at2, 0, { unitId })
      return { ...s, segments: segs }
    }),
  }
}

/** 移除时段里的一个原子活动 */
export function removeSegment(
  sk: PlanSkeleton,
  slotId: string,
  index: number,
): PlanSkeleton {
  return {
    ...sk,
    slots: sk.slots.map((s) => {
      if (s.id !== slotId) return s
      const segs = s.segments.filter((_, i) => i !== index)
      return { ...s, segments: segs }
    }),
  }
}

/** 移动时段里的原子活动 */
export function moveSegment(
  sk: PlanSkeleton,
  slotId: string,
  from: number,
  to: number,
): PlanSkeleton {
  return {
    ...sk,
    slots: sk.slots.map((s) => {
      if (s.id !== slotId) return s
      const segs = [...s.segments]
      if (from < 0 || from >= segs.length) return s
      const [item] = segs.splice(from, 1)
      segs.splice(Math.max(0, Math.min(segs.length, to)), 0, item)
      return { ...s, segments: segs }
    }),
  }
}

/** 删除一个时段 */
export function removeSlot(sk: PlanSkeleton, slotId: string): PlanSkeleton {
  return { ...sk, slots: sk.slots.filter((s) => s.id !== slotId) }
}

/** 新增一个空时段 */
export function addSlot(
  sk: PlanSkeleton,
  dayIndex: number,
  start: number,
  name = '新时段',
): PlanSkeleton {
  const s: PlanSlot = {
    id: `d${dayIndex}-slot-${start}-${sk.slots.length}`,
    name,
    start,
    length: 1800,
    segments: [],
    isResolve: false,
  }
  return { ...sk, slots: [...sk.slots, s] }
}

// ─────────────────────────────────────────────────────────────
// 需求 → 日程（自动编排）
// ─────────────────────────────────────────────────────────────

/** 从自然语言需求里解析出的意图 */
export interface PlanIntent {
  /** 每日支数 */
  scentsPerDay: number
  /** 起始小时 */
  startHour: number
  /** 起始分钟 */
  startMinute: number
  /** 每支时长（秒） */
  scentLength: number
  /** 是否提到坐禅/静坐 */
  wantsSitting: boolean
  /** 是否提到行香 */
  wantsWalking: boolean
  /** 是否提到密集/精进 */
  wantsIntensive: boolean
  /** 是否提到轻松/碎片 */
  wantsLight: boolean
  /** 命中的原文片段（给用户看依据） */
  matched: string[]
}

/** 解析需求文本，得出编排意图（启发式，不联网、不猜） */
export function parseIntent(text: string): PlanIntent {
  const t = text.trim()
  const matched: string[] = []

  // 支数
  let scentsPerDay = 2
  const numMatch = /([一二两三四五六七八九十\d]+)\s*支/.exec(t)
  if (numMatch) {
    const n = cnNum(numMatch[1])
    if (n >= 1 && n <= 6) {
      scentsPerDay = n
      matched.push(`${numMatch[1]}支`)
    }
  }

  // 起始时间：支持「七点」「7点」「07:30」「早上七点」
  let startHour = 6
  let startMinute = 0
  const cnTime = /([一二两三四五六七八九十\d]+)\s*[:：点时]/.exec(t)
  if (cnTime) {
    const h = cnNum(cnTime[1])
    if (h >= 0 && h <= 23) {
      startHour = h
      matched.push(`${cnTime[1]}点`)
    }
  }
  const hm = /(\d{1,2})\s*[:：]\s*(\d{1,2})/.exec(t)
  if (hm) {
    const h = Number(hm[1])
    const m = Number(hm[2])
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      startHour = h
      startMinute = m
      matched.push(`${h}:${String(m).padStart(2, '0')}`)
    }
  }

  // 时长：支持「四十五分钟」「45 分钟」「1 小时」「半小时」
  let scentLength = 1800
  const cnLen = /([一二两三四五六七八九十百零\d]+)\s*(分钟|分|小时)/.exec(t)
  if (cnLen) {
    const n = cnNum(cnLen[1])
    if (cnLen[2] === '小时' && n >= 1 && n <= 4) scentLength = n * 3600
    else if (n >= 5 && n <= 240) scentLength = n * 60
    matched.push(cnLen[0])
  } else if (/半\s*小时/.test(t)) {
    scentLength = 1800
    matched.push('半小时')
  }

  const wantsSitting = /坐禅|静坐|打坐|参禅|坐香/.test(t)
  const wantsWalking = /行香|经行|走路/.test(t)
  const wantsIntensive = /精进|密集|狠|多坐|长坐|打七/.test(t)
  const wantsLight = /轻松|碎片|零散|短|少/.test(t)

  if (wantsSitting) matched.push('坐禅')
  if (wantsWalking) matched.push('行香')
  if (wantsIntensive) matched.push('精进')
  if (wantsLight) matched.push('轻量')

  if (wantsIntensive) scentsPerDay = Math.max(scentsPerDay, 3)
  if (wantsLight) scentLength = Math.min(scentLength, 1200)
  if (wantsIntensive) scentLength = Math.max(scentLength, 2700)

  return {
    scentsPerDay,
    startHour,
    startMinute,
    scentLength,
    wantsSitting,
    wantsWalking,
    wantsIntensive,
    wantsLight,
    matched,
  }
}

function cnNum(s: string): number {
  const map: Record<string, number> = {
    一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
  }
  if (/^\d+$/.test(s)) return Number(s)
  if (map[s]) return map[s]
  // 「十X」「X十」「X十Y」：如 十五、四十五、二十
  const ten = /^十([一二三四五六七八九])?$/.exec(s)
  if (ten) return 10 + (ten[1] ? map[ten[1]] : 0)
  const xx = /^([一二三四五六七八九])十([一二三四五六七八九])?$/.exec(s)
  if (xx) return map[xx[1]] * 10 + (xx[2] ? map[xx[2]] : 0)
  return 0
}

/**
 * 按意图生成一天的时段。
 *
 * 间隔均匀分布：起始在 startHour，之后每支间隔 6~7 小时
 * （三支：早 5 / 午 11.5 / 晚 21，与寺院同款相合）。
 */
export function intentToDay(intent: PlanIntent, dayIndex: number): PlanSlot[] {
  const ids: string[] = ['RSE.CALL_START']
  if (intent.wantsWalking) ids.push('RIT.WALK_CIRCLE')
  ids.push('LIF.SIT_ZAZEN')
  if (intent.wantsIntensive) ids.push('BRD.JING_CE')
  ids.push('RSE.STOP_SILENCE')

  const gap = intent.scentLength >= 2700 ? 6 * 3600 : 7 * 3600
  const slots: PlanSlot[] = []
  for (let i = 0; i < intent.scentsPerDay; i++) {
    const start = intent.startHour * 3600 + intent.startMinute * 60 + i * gap
    slots.push({
      id: `d${dayIndex}-auto-${start}`,
      name: i === 0 ? '早课香' : i === intent.scentsPerDay - 1 ? '晚课香' : `第${i + 1}支香`,
      start,
      length: intent.scentLength,
      segments: ids.map((unitId) => ({ unitId })),
      isResolve: false,
    })
  }
  return slots
}

/** 按意图生成整份计划 */
export function intentToPlan(days: number, intent: PlanIntent): PlanSkeleton {
  const slots: PlanSlot[] = []
  for (let d = 1; d <= days; d++) {
    for (const s of intentToDay(intent, d)) {
      slots.push({ ...s, segments: s.segments.map((x) => ({ ...x })) })
    }
  }
  return { days, slots }
}

// ─────────────────────────────────────────────────────────────
// 骨架 → core 的 DayPlan
// ─────────────────────────────────────────────────────────────

/** 骨架转成 core 认识的 DayPlan（按天分组） */
export function toDayPlans(sk: PlanSkeleton): DayPlan[] {
  const byDay = new Map<number, PlanSlot[]>()
  for (const s of sk.slots) {
    const d = dayOfSlot(s.id)
    if (!byDay.has(d)) byDay.set(d, [])
    byDay.get(d)!.push(s)
  }
  const plans: DayPlan[] = []
  for (const d of [...byDay.keys()].sort((a, b) => a - b)) {
    const slots = byDay.get(d)!.sort((a, b) => a.start - b.start)
    plans.push(standardDay(d, slots.map((s) => ({
      name: s.name,
      start: s.start,
      segments: s.segments.map((x) => ({ ...x })),
    }))))
  }
  return plans
}

/** 从 slot id 里取天数（`d3-...` → 3） */
export function dayOfSlot(id: string): number {
  const m = /^d(\d+)-/.exec(id)
  return m ? Number(m[1]) : 1
}

// ─────────────────────────────────────────────────────────────
// 界面派生
// ─────────────────────────────────────────────────────────────

export interface PlanDayView {
  dayIndex: number
  label: string
  slots: Array<{
    id: string
    name: string
    time: string
    lengthLabel: string
    activities: Array<{ name: string; id: string; duration: string }>
  }>
}

export interface PlanView {
  days: number
  /** 每日时段一览 */
  dayViews: PlanDayView[]
  /** 编排后的提示（如有单元缺失） */
  notices: string[]
  /** 骨架里引用的、单元库中不存在的 id */
  unknownUnits: string[]
}

/** 把骨架派生成界面要显示的东西 */
export function planView(sk: PlanSkeleton, units: RitualUnit[]): PlanView {
  const byId = new Map(units.map((u) => [u.id, u]))
  const unknown = new Set<string>()

  const dayMap = new Map<number, PlanSlot[]>()
  for (const s of sk.slots) {
    const d = dayOfSlot(s.id)
    if (!dayMap.has(d)) dayMap.set(d, [])
    dayMap.get(d)!.push(s)
  }

  const dayViews: PlanDayView[] = [...dayMap.keys()].sort((a, b) => a - b).map((d) => ({
    dayIndex: d,
    label: `第 ${d} 日`,
    slots: dayMap.get(d)!
      .sort((a, b) => a.start - b.start)
      .map((s) => ({
        id: s.id,
        name: s.name,
        time: `${clock(s.start)} – ${clock(s.start + s.length)}`,
        lengthLabel: lengthLabel(s.length),
        activities: s.segments.map((seg) => {
          const u = byId.get(seg.unitId) ?? getUnit(seg.unitId)
          if (!u) unknown.add(seg.unitId)
          return {
            id: seg.unitId,
            name: u?.name ?? seg.unitId,
            duration: u ? lengthLabel(u.duration.nominal) : '—',
          }
        }),
      })),
  }))

  return {
    days: sk.days,
    dayViews,
    notices: unknown.size
      ? [`有 ${unknown.size} 个活动不在单元库中，已跳过`]
      : [],
    unknownUnits: [...unknown],
  }
}

/** 秒 → HH:MM */
export function clock(sec: number): string {
  const h = Math.floor(sec / 3600) % 24
  const m = Math.floor((sec % 3600) / 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 秒 → 「1 小时 30 分」 */
export function lengthLabel(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.round((sec % 3600) / 60)
  if (h === 0) return `${m} 分`
  if (m === 0) return `${h} 小时`
  return `${h} 小时 ${m} 分`
}

/**
 * 从自然语言需求生成计划。
 *
 * 诚实说明：这是**启发式**，不是 AI。
 * 只解析明确的关键词（几支、几点、多长、要不要坐禅/行香），
 * 解析不到就用预设兜底，并让用户看到命中了什么。
 */
export function planFromRequest(text: string, days: number): {
  skeleton: PlanSkeleton
  intent: PlanIntent
} {
  const intent = parseIntent(text)
  const hasSignal = intent.matched.length > 0
  const skeleton = hasSignal
    ? intentToPlan(days, intent)
    : applyPreset(days, 'convenient')
  return { skeleton, intent }
}

// ─────────────────────────────────────────────────────────────
// 国内禅堂（禅七）
// ─────────────────────────────────────────────────────────────

/** 一座禅堂的禅七作息预设 */
export interface TemplePreset {
  id: string
  /** 禅堂名 */
  name: string
  /** 所在地 */
  place: string
  /** 起香前的起身时刻（显示用） */
  wake: string
  /** 一句风格说明 */
  note: string
  /** 一日中的香（一天的量，铺满时按天数复制） */
  slots: PlanSlot[]
}

function temple(
  id: string, name: string, place: string, wake: string, note: string,
  times: number[],
): TemplePreset {
  const slots = times.map((t, i) => slot(
    i === 0 ? '早课香' : i === times.length - 1 ? '晚课香' : `第${i + 1}支香`,
    t, 3600,
    ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'BRD.JING_CE', 'RSE.STOP_SILENCE'],
  ))
  return { id, name, place, wake, note, slots }
}

/** 国内十座常打禅七的禅堂 */
export const TEMPLE_PRESETS: TemplePreset[] = [
  temple('gaomin', '高旻寺', '江苏扬州', '04:30', '来果老和尚一脉，钟板最严，香长话少',
    [4.5 * 3600, 6 * 3600, 10.5 * 3600, 18.5 * 3600]),
  temple('zhenru', '真如禅寺', '江西永修·云居山', '04:00', '虚云老和尚重兴，山中云里坐香',
    [4 * 3600, 6.5 * 3600, 13.5 * 3600, 18 * 3600]),
  temple('bailin', '柏林禅寺', '河北赵县', '05:00', '净慧老和尚生活禅，禅七接引在家众',
    [5 * 3600, 8.5 * 3600, 14 * 3600, 19 * 3600]),
  temple('sizu', '四祖寺', '湖北黄梅', '04:30', '四祖道信道场，农禅并重',
    [4.5 * 3600, 7 * 3600, 13.5 * 3600, 18.5 * 3600]),
  temple('wuzu', '五祖寺', '湖北黄梅', '04:30', '五祖弘忍、六祖得法处，东山法门',
    [4.5 * 3600, 7 * 3600, 14 * 3600, 19 * 3600]),
  temple('nanhua', '南华禅寺', '广东韶关', '04:00', '六祖真身所在，曹溪一脉',
    [4 * 3600, 6.5 * 3600, 13 * 3600, 18.5 * 3600]),
  temple('baofeng', '宝峰禅寺', '江西靖安', '04:30', '马祖道场，石门山下水边坐',
    [4.5 * 3600, 7.5 * 3600, 13.5 * 3600, 18.5 * 3600]),
  temple('tiantong', '天童禅寺', '浙江宁波', '04:00', '太白山下，曹洞钟板绵密',
    [4 * 3600, 6.5 * 3600, 14 * 3600, 19 * 3600]),
  temple('wolong', '卧龙禅寺', '陕西西安', '05:00', '西北禅门，闹市中的一支静香',
    [5 * 3600, 7.5 * 3600, 13.5 * 3600, 18.5 * 3600]),
  temple('shaolin', '少林寺', '河南登封·嵩山', '05:00', '达摩面壁之地，禅武并修',
    [5 * 3600, 8 * 3600, 14 * 3600, 19 * 3600]),
]

/** 按禅堂铺满整份计划 */
export function applyTemple(days: number, templeId: string): PlanSkeleton {
  const t = TEMPLE_PRESETS.find((x) => x.id === templeId) ?? TEMPLE_PRESETS[0]
  const slots: PlanSlot[] = []
  for (let d = 1; d <= days; d++) {
    for (const s of t.slots) {
      slots.push({
        ...s,
        id: `d${d}-${t.id}-${s.id}`,
        segments: s.segments.map((x) => ({ ...x })),
      })
    }
  }
  return { days, slots }
}
