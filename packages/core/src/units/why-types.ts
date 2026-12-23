/**
 * 仪轨释义的公共类型与写作规约
 *
 * 为什么要有「依据等级」三级：
 * 一条「为什么」如果不标出处，读者无从判断它是经典原话、禅门共识，
 * 还是这个应用自己加的理解。混在一起讲，久而久之就成了似是而非的「祖师大意」。
 *
 *   text       原文自陈理由。quote 逐字取自《禅七仪规》，由机检守住。
 *   tradition  禅门通说。依传统规矩与教理而立，不标具体经文出处。
 *   app        本应用的今用解读。给现代居士的落地说明，不是经典原话。
 */

/** 依据等级 */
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
