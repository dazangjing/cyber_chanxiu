/**
 * 仪轨标准图
 *
 * 《禅七仪规》原文附图两百余幅（行香、坐香、止静、巡寮各阶段的姿态）。
 * 本工程不能转载原书图片，故：
 *   - 每个仪轨标注它对应原书的图号（figure），用户可回原书对照
 *   - 界面配一幅「标准图」——用 SVG 画的姿态示意（线描，非照片），
 *     与原书图号一一对应
 *
 * 线条图只表达姿态要领（头、手、足、器的位置），不是原书的复制品。
 */

/** 仪轨 → 原书图号 */
export const UNIT_FIGURES: Record<string, { figure: string; caption: string }> = {
  'RIT.WALK_CIRCLE': { figure: '图32', caption: '行香：双手垂放，左手外摆三分，右手前后甩七分' },
  'RIT.WALK_CIRCLE_TWO': { figure: '图33', caption: '走两圈：步随前行，目不回顾' },
  'LIF.SIT_ZAZEN': { figure: '图45', caption: '坐香：盘腿，两脚齐砖缝，手垂膝上' },
  'BRD.JING_CE': { figure: '图52', caption: '警策：香板左手靠左，柄垂下' },
  'LIF.REST_YANGXI': { figure: '图61', caption: '养息：鞋尖向佛凳，被单摆枕头' },
  'LIF.SLEEP': { figure: '图70', caption: '吉祥卧：右手枕头，左手搭膝，两腿相叠' },
  'RIT.STAND': { figure: '图28', caption: '住立：两脚微分，双手垂放' },
}

/** 一幅标准图的抽象描述（供 SVG 绘制） */
export interface FigurePose {
  /** 姿态类型 */
  pose: 'walk' | 'sit' | 'stand' | 'bow' | 'lie' | 'board'
  /** 标题 */
  title: string
  /** 要点（与 steps 对应） */
  points: string[]
}
