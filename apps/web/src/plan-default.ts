/**
 * 日程编排（Web 端）
 *
 * 按当前设置铺一份可执行的日程：三支香（早课／午板／晚四支），
 * 依堂规压缩或合并。**这是「还没有日程时的默认值」**——
 * 用户在「计划」页改过之后，存的是计划页那一份，此处不再插手。
 *
 * 独立成模块：编排规则与 UI 无关，且是「核心规则」的一部分，
 * 不该和页面的渲染调度混在一个文件里。
 */
import {
  localMidnight, schedule, standardDay,
  type SessionPlan, type TempleProfile,
} from '../../../packages/core/src/index.ts'
import type { Settings } from './store.ts'

/** 按设置铺一份日程（默认三支香） */
export function buildPlan(settings: Settings, profile: TempleProfile): SessionPlan {
  const days = Math.max(1, Math.min(30, settings.days))
  const dayPlans = []
  for (let d = 1; d <= days; d++) {
    dayPlans.push(
      standardDay(d, [
        {
          name: '早课香',
          start: 5 * 3600,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'RSE.STOP_SILENCE' },
          ],
        },
        {
          name: '午板香',
          start: 11 * 3600 + 30 * 60,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'RSE.STOP_SILENCE' },
          ],
        },
        {
          name: '晚四支香',
          start: 21 * 3600,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'RSE.STOP_SILENCE' },
          ],
        },
      ]),
    )
  }

  const compression =
    settings.mode === 'lay' ? 0.45 : settings.mode === 'fragment' ? 0.7 : 0

  return schedule({
    days,
    dayPlans,
    profile,
    compression,
    mergePolicy: settings.mode === 'lay' ? 'family' : 'none',
    epoch: localMidnight(new Date()),
  })
}
