/**
 * 仪轨释义总表
 *
 * 「禅堂仪轨的每个动作，为何这么做」——按类别分文件存放，
 * 这里汇总成一张表，挂在单元的 why 字段上。
 *
 * 分文件的原因：六类释义各自成篇，合在一起两千多行，
 * 单独看比在文件里翻要清楚；也便于分类校订。
 */
import type { RitualWhy } from './why-types.ts'
import { WHY_CLK } from './why.clk.ts'
import { WHY_BRD } from './why.brd.ts'
import { WHY_RSE } from './why.rse.ts'
import { WHY_RIT } from './why.rit.ts'
import { WHY_COL } from './why.col.ts'
import { WHY_LIF } from './why.lif.ts'

export type { RitualWhy, WhyBasis } from './why-types.ts'

/** 全部仪轨的释义（unit id → 释义） */
export const UNIT_WHY: Record<string, RitualWhy> = {
  ...WHY_CLK,
  ...WHY_BRD,
  ...WHY_RSE,
  ...WHY_RIT,
  ...WHY_COL,
  ...WHY_LIF,
}

/** 取某个单元的释义 */
export function whyOf(id: string): RitualWhy | undefined {
  return UNIT_WHY[id]
}
