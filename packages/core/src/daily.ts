/**
 * 一日作息：禅七日程模板
 *
 * 依《禅七仪规》七「坐香时间表」与各章仪规整理，
 * 给出从起床到安息的完整一日安排：早课、早四支、早六支、午板香、
 * 午四支、晚课香、养息香、晚四支、晚六支，中间穿插三餐、吃茶与休息。
 *
 * 每支香有确切的名字与时长；生活行（吃饭、吃茶、休息、宽衣）不叫「香」，
 * 但同样有名字与时长——一日禅修，本是香与行的交替。
 *
 * 说明（诚实）：
 *   时刻依《禅七仪规》所载的禅七时间表；不同时代、不同禅堂有出入，
 *   这里给的是「一套可用的完整日程」，不是唯一正确答案。
 */

/** 一日的行（生活行，不是坐香） */
export interface DailyTask {
  id: string
  /** 名字，如「早饭」「吃茶」 */
  name: string
  /** 类别 */
  kind: 'meal' | 'tea' | 'rest' | 'sleep' | 'work' | 'rite'
  /** 起始时刻（秒，自 00:00 起） */
  start: number
  /** 时长（秒） */
  duration: number
  /** 一句话说明 */
  note: string
}

/** 一支香 */
export interface DailyScent {
  id: string
  /** 香名，如「早四支香」 */
  name: string
  /** 起始时刻（秒） */
  start: number
  /** 时长（秒） */
  duration: number
  /** 行香圈子数与起字数 */
  circles: number
  chants: number
  /** 备注（原表所载） */
  note: string
  /** 该香内包含的单元 id（按先后） */
  segments: string[]
}

/** 一日作息 */
export interface DailySchedule {
  /** 禅七日程名 */
  name: string
  /** 依据 */
  source: string
  /** 支香 */
  scents: DailyScent[]
  /** 生活行 */
  tasks: DailyTask[]
}

/** 秒 → HH:MM */
function h(hour: number, minute = 0): number {
  return hour * 3600 + minute * 60
}

/**
 * 禅七一日（依《禅七仪规》七「禅七行香坐香时间表」）
 *
 * 该表载：早课香、早板香、早四支香、早六支香、午板香、午四支香、
 * 晚课香、养息香、晚四支香、晚六支香、晚八支香、晚十支香，
 * 各香的开静与止静时刻，以及行香圈子数与起字数。
 */
export const ZEN7_DAY: DailySchedule = {
  name: '禅七一日',
  source: '《禅七仪规》七　坐香时间表　禅七行香坐香时间表',
  scents: [
    {
      id: 's-zao-ke',
      name: '早课香',
      start: h(4, 30),
      duration: 45 * 60,
      circles: 4,
      chants: 4,
      note: '闻梆声过早堂',
      segments: ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-zao-ban',
      name: '早板香',
      start: h(5, 30),
      duration: 60 * 60,
      circles: 4,
      chants: 4,
      note: '二板开示　行大行',
      segments: ['COL.ASK_ANSWER', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-zao-si',
      name: '早四支香',
      start: h(7, 30),
      duration: 75 * 60,
      circles: 4,
      chants: 4,
      note: '开静吃点心　站板开示',
      segments: ['COL.ASK_ANSWER', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'BRD.JING_CE', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-zao-liu',
      name: '早六支香',
      start: h(9, 15),
      duration: 60 * 60,
      circles: 3,
      chants: 3,
      note: '闻梆声后开静　过午堂',
      segments: ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-wu-ban',
      name: '午板香',
      start: h(10, 30),
      duration: 75 * 60,
      circles: 6,
      chants: 6,
      note: '静中警策　开静吃汤　行大行　二板吃茶',
      segments: ['BRD.JING_CE', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-wu-si',
      name: '午四支香',
      start: h(12, 15),
      duration: 75 * 60,
      circles: 4,
      chants: 4,
      note: '下殿回堂养息　开静上晚殿',
      segments: ['RSE.CALL_START', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-wan-ke',
      name: '晚课香',
      start: h(15, 15),
      duration: 60 * 60,
      circles: 4,
      chants: 4,
      note: '开静后养息　站板开示',
      segments: ['COL.ASK_ANSWER', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-yang-xi',
      name: '养息香',
      start: h(18, 0),
      duration: 90 * 60,
      circles: 3,
      chants: 4,
      note: '二板吃茶　开静吃包子　五点半起香',
      segments: ['LIF.SIT_ZAZEN'],
    },
    {
      id: 's-wan-si',
      name: '晚四支香',
      start: h(20, 15),
      duration: 75 * 60,
      circles: 4,
      chants: 6,
      note: '开示吃茶　开大静　站板警策开示',
      segments: ['COL.ASK_ANSWER', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'BRD.JING_CE', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-wan-liu',
      name: '晚六支香',
      start: h(21, 30),
      duration: 45 * 60,
      circles: 3,
      chants: 3,
      note: '开静吃豆浆　站板开示　静中警策',
      segments: ['COL.ASK_ANSWER', 'RIT.WALK_CIRCLE', 'LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE'],
    },
    {
      id: 's-wan-ba',
      name: '晚八支香',
      start: h(23, 15),
      duration: 45 * 60,
      circles: 4,
      chants: 4,
      note: '开静吃水果　站板开示',
      segments: ['LIF.SIT_ZAZEN', 'RSE.STOP_SILENCE'],
    },
  ],
  tasks: [
    { id: 't-qi', name: '起床', kind: 'work', start: h(3, 30), duration: 30 * 60, note: '打四板起身' },
    { id: 't-chao-fan', name: '早饭', kind: 'meal', start: h(4, 20), duration: 20 * 60, note: '过早堂' },
    { id: 't-zao-cha', name: '早茶', kind: 'tea', start: h(6, 45), duration: 15 * 60, note: '开静吃点心' },
    { id: 't-wu-fan', name: '午饭', kind: 'meal', start: h(10, 15), duration: 30 * 60, note: '过午堂' },
    { id: 't-wu-cha', name: '午茶', kind: 'tea', start: h(11, 45), duration: 15 * 60, note: '二板吃茶' },
    { id: 't-wu-xi', name: '午歇', kind: 'rest', start: h(13, 30), duration: 30 * 60, note: '下殿回堂养息' },
    { id: 't-xia-cha', name: '晚茶', kind: 'tea', start: h(17, 30), duration: 15 * 60, note: '二板吃茶' },
    { id: 't-xia-fan', name: '晚饭', kind: 'meal', start: h(18, 30), duration: 30 * 60, note: '晚斋' },
    { id: 't-an-xi', name: '安息', kind: 'sleep', start: h(23, 0), duration: 4 * 3600 + 30 * 60, note: '放养息　听二板开静' },
  ],
}

/** 一日作息的别名（与模板同） */
export const DAILY_TEMPLATES: DailySchedule[] = [ZEN7_DAY]

/** 一天里所有条目（香与行混排，按时间） */
export function dailyItems(day: DailySchedule): Array<
  { kind: 'scent' | 'task'; start: number; duration: number; name: string; note: string; id: string }
> {
  const scents = day.scents.map((s) => ({
    kind: 'scent' as const,
    start: s.start,
    duration: s.duration,
    name: s.name,
    note: s.note,
    id: s.id,
  }))
  const tasks = day.tasks.map((t) => ({
    kind: 'task' as const,
    start: t.start,
    duration: t.duration,
    name: t.name,
    note: t.note,
    id: t.id,
  }))
  return [...scents, ...tasks].sort((a, b) => a.start - b.start)
}

/** 一日的覆盖时长（秒） */
export function dailyCoverage(day: DailySchedule): number {
  return dailyItems(day).reduce((s, i) => s + i.duration, 0)
}
