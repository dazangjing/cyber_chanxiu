/**
 * 单元工厂：把 120 个单元的声明压缩到可读的密度。
 */
import type {
  AudioId, Duration, RoleAction, RoleId, Signal,
  UnitCategory, UnitSource, UnitVariant, VariantName, RitualUnit,
  RitualStep,
} from '../types.ts'
import { UNIT_STEPS } from './steps.ts'
import { STEP_WHY } from './steps-why.ts'
import { UNIT_WHY } from './why.ts'

export interface UnitSpec {
  id: string
  name: string
  category: UnitCategory
  chapter?: string
  roles: RoleAction[]
  start?: Signal
  end?: Signal
  duration: Duration | number
  variants?: Partial<Record<VariantName, UnitVariant>>
  compressible?: boolean
  tags?: string[]
  locked?: boolean
  source?: Partial<UnitSource>
  /** 动作细节 */
  steps?: RitualStep[]
  /** 标准图编号 */
  figure?: string
  /** 一句话提要 */
  gist?: string
}

const DEFAULT_CHAPTER = '五 禅七廿四支香'

/** 生成单元 */
export function unit(spec: UnitSpec): RitualUnit {
  const duration: Duration =
    typeof spec.duration === 'number'
      ? { nominal: spec.duration, min: Math.round(spec.duration * 0.6), max: Math.round(spec.duration * 1.5) }
      : spec.duration

  return {
    id: spec.id,
    name: spec.name,
    category: spec.category,
    chapter: spec.chapter ?? DEFAULT_CHAPTER,
    source: { book: '仪规', ...spec.source },
    roles: spec.roles,
    signals: {
      start: spec.start ?? {},
      end: spec.end ?? {},
    },
    duration,
    variants: (spec.variants ?? {}) as Record<string, UnitVariant>,
    compressible: spec.compressible ?? false,
    tags: spec.tags ?? [],
    locked: spec.locked ?? false,
    steps: withStepWhy(spec.steps ?? UNIT_STEPS[spec.id], spec.id),
    figure: spec.figure,
    gist: spec.gist,
    // 为何如此：动因、目的与效果
    why: UNIT_WHY[spec.id],
  }
}

/**
 * 把步骤的「为何如此」贴回每一步。
 *
 * 步骤释义按「unit id + 序号」索引单独存放（steps-why.ts），
 * 因为 steps.ts 是对原文的逐条记录，不该掺进解释——
 * 那一层只管「做什么」，解释是另一层的事。
 */
function withStepWhy(
  steps: RitualStep[] | undefined,
  unitId: string,
): RitualStep[] | undefined {
  if (!steps) return undefined
  const whys = STEP_WHY[unitId]
  if (!whys) return steps
  return steps.map((st, i) => {
    const w = whys[i]
    return w ? { ...st, why: w } : st
  })
}

/** 简写角色行为 */
export function act(
  role: RoleId,
  action: string,
  extra: Partial<RoleAction> = {},
): RoleAction {
  return { role, action, ...extra }
}

/** 简写信号 */
export function sig(
  audio?: AudioId,
  extra: Partial<Signal> = {},
): Signal {
  return { audio, ...extra }
}

/** 简写变体 */
export function variant(
  name: VariantName,
  spec: Partial<UnitVariant>,
): UnitVariant {
  return { name, ...spec }
}

/** 常用结束信号：木鱼一下 */
export const END_WOODFISH: Signal = { audio: 'woodfish', label: '木鱼一下' }
/** 常用结束信号：磬一响 */
export const END_QING: Signal = { audio: 'qing', label: '磬一响' }
/** 无声结束 */
export const END_SILENT: Signal = { label: '' }
/** 无声开始 */
export const START_SILENT: Signal = { label: '' }
