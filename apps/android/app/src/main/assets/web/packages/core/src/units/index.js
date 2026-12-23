/**
 * 单元库索引：注册、查询、校验。
 */
                                                                        
import { CLOCK_UNITS } from './clock.js'
import { BOARD_UNITS } from './board.js'
import { RISE_UNITS } from './rise.js'
import { RITUAL_UNITS } from './ritual.js'
import { COLLECTIVE_UNITS } from './collective.js'
import { LIFE_UNITS } from './life.js'

export const LIBRARY_VERSION = '2024.01'

export const ALL_UNITS               = [
  ...CLOCK_UNITS,
  ...BOARD_UNITS,
  ...RISE_UNITS,
  ...RITUAL_UNITS,
  ...COLLECTIVE_UNITS,
  ...LIFE_UNITS,
]

const BY_ID = new Map                    (
  ALL_UNITS.map((u) => [u.id, u]),
)

export function getUnit(id        )                         {
  return BY_ID.get(id)
}

export function requireUnit(id        )             {
  const u = BY_ID.get(id)
  if (!u) throw new Error(`未知单元：${id}`)
  return u
}

export function unitsByCategory(category              )               {
  return ALL_UNITS.filter((u) => u.category === category)
}

export function unitsByTag(tag        )               {
  return ALL_UNITS.filter((u) => u.tags.includes(tag))
}

export function searchUnits(query        )               {
  const q = query.trim()
  if (!q) return ALL_UNITS
  return ALL_UNITS.filter(
    (u) =>
      u.name.includes(q) ||
      u.id.toLowerCase().includes(q.toLowerCase()) ||
      u.tags.some((t) => t.includes(q)) ||
      u.roles.some((r) => r.action.includes(q)),
  )
}

/** 取某单元在指定变体下的最终形态（角色 / 时长 / 信号） */
export function resolveVariant(
  unit            ,
  variantName             ,
)   
                            
                                  
                                
  {
  const v = unit.variants[variantName]
  if (!v) {
    return { roles: unit.roles, duration: unit.duration, signals: unit.signals }
  }
  return {
    roles: v.roles ?? unit.roles,
    duration: v.duration
      ? { ...unit.duration, nominal: v.duration.nominal }
      : unit.duration,
    signals: {
      start: v.signals?.start ?? unit.signals.start,
      end: v.signals?.end ?? unit.signals.end,
    },
  }
}

/** 库自检：返回问题列表，空数组表示通过 */
export function validateLibrary()           {
  const problems           = []
  const seen = new Set        ()

  for (const u of ALL_UNITS) {
    if (seen.has(u.id)) problems.push(`重复 id：${u.id}`)
    seen.add(u.id)

    if (!u.name) problems.push(`${u.id} 缺名称`)
    if (u.roles.length === 0 && !u.variants.lay) {
      problems.push(`${u.id} 无角色且无 lay 变体，会产出空单元`)
    }
    if (u.duration.nominal < 0) problems.push(`${u.id} 负时长`)
    if (u.duration.min > u.duration.nominal) {
      problems.push(`${u.id} min > nominal`)
    }
    if (u.duration.nominal > u.duration.max) {
      problems.push(`${u.id} nominal > max`)
    }
    // 长时段（>2分钟）的单元必须有可感知的结束信号，
    // 否则用户无法知道这一段何时结束。短动作可以全程静默。
    const LONG = 120
    const endSensed =
      u.signals.end.audio || u.signals.end.utterance || u.signals.end.vibration
    const endVariantSensed = Object.values(u.variants).some(
      (v) => v.signals?.end?.audio || v.signals?.end?.utterance,
    )
    if (!endSensed && !endVariantSensed && u.duration.nominal > LONG) {
      problems.push(`${u.id} 长时段但结束信号完全静默，用户无法判断何时结束`)
    }
  }

  return problems
}

export { CLOCK_UNITS, BOARD_UNITS, RISE_UNITS, RITUAL_UNITS, COLLECTIVE_UNITS, LIFE_UNITS }
