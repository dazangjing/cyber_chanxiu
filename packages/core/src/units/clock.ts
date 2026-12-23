/**
 * 时钟类（CLK）· 18 个
 *
 * 对应设计文档 §4.2。法器是禅修的"时钟"，每个音都有明确的语义：
 * 磬＝止，木鱼＝起，梆＝注意，钟＝等待，板＝计数，鱼板＝转换。
 */
import { act, sig, unit, variant } from './factory.ts'
import type { RitualUnit } from '../types.ts'

export const CLOCK_UNITS: RitualUnit[] = [
  unit({
    id: 'CLK.STRIKE_FOUR_BOARDS',
    name: '打四板',
    category: 'CLK',
    chapter: '三 起七前事项',
    roles: [act('当值', '敲板四下，报起床信号')],
    start: sig('board', { label: '板四下', vibration: 200 }),
    end: sig('board', { label: '板四下' }),
    duration: 20,
    tags: ['起床', '板'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'CLK.STRIKE_FIVE_BOARDS',
    name: '打五板',
    category: 'CLK',
    chapter: '三 起七前事项',
    roles: [act('当值', '敲板五下，煞尾')],
    start: sig('board', { label: '板五下' }),
    end: sig('board', { label: '板五下' }),
    duration: 25,
    tags: ['煞尾', '板'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'CLK.STRIKE_THREE_BOARDS',
    name: '打三板',
    category: 'CLK',
    roles: [act('当值', '敲板三下')],
    start: sig('board', { label: '板三下' }),
    end: sig('board', { label: '板三下' }),
    duration: 18,
    tags: ['板'],
  }),

  unit({
    id: 'CLK.STRIKE_ONE_BOARD',
    name: '打一下板',
    category: 'CLK',
    roles: [act('当值', '敲板一下，催')],
    start: sig('board', { label: '板一下' }),
    end: sig('board', { label: '板一下' }),
    duration: 8,
    tags: ['板', '催'],
  }),

  unit({
    id: 'CLK.DRAW_YU',
    name: '打抽解',
    category: 'CLK',
    roles: [act('当值', '敲鱼板一下，抽解')],
    start: sig('fish', { label: '鱼板一下', vibration: 300 }),
    end: sig('fish', { label: '鱼板一下' }),
    duration: 10,
    tags: ['抽解', '鱼板'],
  }),

  unit({
    id: 'CLK.DRAW_YU_TWO',
    name: '打抽解二下',
    category: 'CLK',
    roles: [act('当值', '敲鱼板二下')],
    start: sig('fish', { label: '鱼板二下' }),
    end: sig('fish', { label: '鱼板二下' }),
    duration: 14,
    tags: ['抽解', '鱼板'],
  }),

  unit({
    id: 'CLK.GONG_INDICATE',
    name: '引磬',
    category: 'CLK',
    roles: [act('当值', '磬一响，知止')],
    start: sig('qing', { label: '磬一响' }),
    end: sig('qing', { label: '磬一响' }),
    duration: 30,
    tags: ['磬', '止'],
  }),

  unit({
    id: 'CLK.GONG_THREE',
    name: '引磬三下',
    category: 'CLK',
    roles: [act('当值', '磬三下，请起或开静')],
    start: sig('qing', { label: '磬三下' }),
    end: sig('qing', { label: '磬三下' }),
    duration: 45,
    tags: ['磬', '开静'],
  }),

  unit({
    id: 'CLK.GONG_NINE',
    name: '引磬九下',
    category: 'CLK',
    roles: [act('当值', '磬九下，集众')],
    start: sig('qing', { label: '磬九下' }),
    end: sig('qing', { label: '磬九下' }),
    duration: 90,
    tags: ['磬', '集众'],
    variants: {
      lay: variant('lay', {
        roles: [act('当值', '磬一响')],
        duration: { nominal: 30 },
        signals: { start: { audio: 'qing', label: '磬一响' } },
        note: '家庭模式：九下改一响',
      }),
    },
  }),

  unit({
    id: 'CLK.BELL_REPORT',
    name: '报钟',
    category: 'CLK',
    roles: [act('当值', '钟声一遍，报时')],
    start: sig('bell', { label: '钟一遍' }),
    end: sig('bell', { label: '钟一遍' }),
    duration: 60,
    tags: ['钟', '报时'],
  }),

  unit({
    id: 'CLK.BELL_THREE',
    name: '三钟',
    category: 'CLK',
    roles: [act('当值', '钟三下为一组，交三接')],
    start: sig('bell', { label: '钟三下' }),
    end: sig('bell', { label: '钟三下' }),
    duration: 50,
    tags: ['钟'],
  }),

  unit({
    id: 'CLK.TWO_BOARD_ONE_BELL',
    name: '二板一钟',
    category: 'CLK',
    roles: [act('当值', '报二板一钟，放参')],
    start: sig('bell', { label: '二板一钟' }),
    end: sig('bell', { label: '二板一钟' }),
    duration: 55,
    tags: ['钟', '放参'],
  }),

  unit({
    id: 'CLK.CLOUD_THREE',
    name: '云板三下',
    category: 'CLK',
    roles: [act('维那', '套打三下叫香')],
    start: sig('board', { label: '云板三下' }),
    end: sig('board', { label: '云板三下' }),
    duration: 40,
    tags: ['叫香', '云板'],
  }),

  unit({
    id: 'CLK.CLOUD_ONE',
    name: '板一下',
    category: 'CLK',
    roles: [act('维那', '敲一下叫香')],
    start: sig('board', { label: '板一下' }),
    end: sig('board', { label: '板一下' }),
    duration: 10,
    tags: ['叫香'],
  }),

  unit({
    id: 'CLK.BANG_DAO',
    name: '梆声',
    category: 'CLK',
    roles: [act('当值', '梆二下，开晚殿或煞尾')],
    start: sig('bang', { label: '梆二下', vibration: 250 }),
    end: sig('bang', { label: '梆二下' }),
    duration: 20,
    tags: ['梆', '晚殿'],
  }),

  unit({
    id: 'CLK.BANG_NIGHT',
    name: '夜巡梆',
    category: 'CLK',
    chapter: '八 虚云老和尚法语',
    roles: [act('夜巡', '梆声巡夜')],
    start: sig('bang', { label: '梆一声' }),
    end: sig('bang', { label: '梆一声' }),
    duration: 15,
    tags: ['梆', '夜巡'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'CLK.WOODFISH_ONE',
    name: '木鱼一下',
    category: 'CLK',
    roles: [act('当值', '敲木鱼一下')],
    start: sig('woodfish', { label: '木鱼一下' }),
    end: sig('woodfish', { label: '木鱼一下' }),
    duration: 8,
    tags: ['木鱼'],
  }),

  unit({
    id: 'CLK.WOODFISH_TWO',
    name: '木鱼二下',
    category: 'CLK',
    roles: [act('当值', '敲木鱼二下，起香')],
    start: sig('woodfish_2', { label: '木鱼二下', vibration: 200 }),
    end: sig('woodfish_2', { label: '木鱼二下' }),
    duration: 12,
    tags: ['木鱼', '起香'],
    variants: {
      lay: variant('lay', {
        roles: [act('当值', '敲木鱼一下')],
        duration: { nominal: 8 },
        signals: { start: { audio: 'woodfish', label: '木鱼一下' } },
        note: '家庭模式：二下改一下',
      }),
    },
  }),
]
