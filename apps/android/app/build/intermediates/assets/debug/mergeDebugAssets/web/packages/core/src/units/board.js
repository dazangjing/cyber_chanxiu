/**
 * 香板类（BRD）· 22 个
 *
 * 香板是禅堂的"手杖"：卓、扬、催、点地、巡、交叉、警策……皆由它完成。
 */
import { act, sig, unit, variant } from './factory.js'
                                             

export const BOARD_UNITS               = [
  unit({
    id: 'BRD.UP_SB',
    name: '卓香板',
    category: 'BRD',
    roles: [act('众', '横持香板立于白砖')],
    start: sig('board_soft', { label: '板叩一下' }),
    end: sig('board_soft', { label: '板叩一下' }),
    duration: 12,
    tags: ['香板', '卓'],
  }),

  unit({
    id: 'BRD.PLAIN_SB',
    name: '平放香板',
    category: 'BRD',
    roles: [act('众', '抚膝平放香板')],
    duration: 8,
    tags: ['香板'],
  }),

  unit({
    id: 'BRD.YANG_BAN',
    name: '扬板',
    category: 'BRD',
    roles: [act('众', '举香板至眉')],
    start: sig('board_soft', { label: '板叩一下' }),
    end: sig('board_soft', { label: '板叩一下' }),
    duration: 10,
    tags: ['香板', '扬板'],
  }),

  unit({
    id: 'BRD.CUEI_BAN',
    name: '催板',
    category: 'BRD',
    roles: [act('当值', '敲催板二下')],
    start: sig('board', { label: '板二下', vibration: 200 }),
    end: sig('board', { label: '板二下' }),
    duration: 14,
    tags: ['催板'],
  }),

  unit({
    id: 'BRD.STRIKE_GRID',
    name: '敲格子',
    category: 'BRD',
    roles: [act('当值', '板椎击格一下')],
    start: sig('hardwood', { label: '硬木一下' }),
    end: sig('hardwood', { label: '硬木一下' }),
    duration: 8,
    tags: ['板椎', '格子'],
  }),

  unit({
    id: 'BRD.GRID_THREE',
    name: '悦众敲三下',
    category: 'BRD',
    roles: [act('悦众', '门外敲格三下')],
    start: sig('hardwood', { label: '硬木三下' }),
    end: sig('hardwood', { label: '硬木三下' }),
    duration: 18,
    tags: ['板椎', '格子'],
  }),

  unit({
    id: 'BRD.SB_TOUCH_GROUND',
    name: '香板点地',
    category: 'BRD',
    roles: [act('众', '香板头点地')],
    duration: 6,
    tags: ['香板', '点地'],
  }),

  unit({
    id: 'BRD.SB_DOWN',
    name: '香板放下',
    category: 'BRD',
    roles: [act('众', '放香板于地')],
    duration: 6,
    tags: ['香板'],
  }),

  unit({
    id: 'BRD.SB_UP_FROM_GROUND',
    name: '举香板',
    category: 'BRD',
    roles: [act('众', '板离地')],
    start: sig('board_soft', { label: '板叩一下' }),
    end: sig('board_soft', { label: '板叩一下' }),
    duration: 8,
    tags: ['香板'],
  }),

  unit({
    id: 'BRD.XUN_XIANG',
    name: '巡香',
    category: 'BRD',
    roles: [act('监香', '举香板巡察众')],
    end: sig('qing', { label: '磬一响' }),
    duration: { nominal: 180, min: 60, max: 300 },
    compressible: true,
    tags: ['巡香', '香板'],
    variants: {
      lay: variant('lay', { duration: { nominal: 60 }, note: '家庭模式缩短巡察' }),
    },
  }),

  unit({
    id: 'BRD.BAN_ZHU',
    name: '板椎横持',
    category: 'BRD',
    roles: [act('当值', '板椎横放膝上')],
    duration: 6,
    tags: ['板椎'],
  }),

  unit({
    id: 'BRD.BAN_ZHU_HOLD',
    name: '持板椎候',
    category: 'BRD',
    roles: [act('当值', '板椎在手候命')],
    duration: { nominal: 60, min: 20, max: 120 },
    compressible: true,
    tags: ['板椎'],
  }),

  unit({
    id: 'BRD.SB_CROSS',
    name: '交叉递香板',
    category: 'BRD',
    roles: [act('众', '两手交接香板')],
    duration: 10,
    tags: ['香板'],
  }),

  unit({
    id: 'BRD.SB_HANDOVER',
    name: '交香板',
    category: 'BRD',
    roles: [act('众', '交于左手')],
    duration: 8,
    tags: ['香板'],
  }),

  unit({
    id: 'BRD.SB_ROUND',
    name: '打个圆相',
    category: 'BRD',
    roles: [act('维那', '香板绕一圆相')],
    duration: 6,
    tags: ['香板', '圆相'],
  }),

  unit({
    id: 'BRD.SB_TO_ALTAR',
    name: '指香桌',
    category: 'BRD',
    roles: [act('维那', '指向香桌')],
    duration: 5,
    tags: ['香板'],
  }),

  unit({
    id: 'BRD.SB_TOUCH_ALTAR',
    name: '抚佛龛',
    category: 'BRD',
    roles: [act('众', '抚佛凳，二指竖起')],
    duration: 5,
    tags: ['香板', '佛龛'],
  }),

  unit({
    id: 'BRD.SB_ON_SEAT',
    name: '香板置座',
    category: 'BRD',
    roles: [act('众', '放座位后')],
    duration: 6,
    tags: ['香板'],
  }),

  unit({
    id: 'BRD.JING_CE',
    name: '警策',
    category: 'BRD',
    roles: [act('和尚', '下香板警策', { utterance: '坐。' })],
    start: sig('board_soft', { label: '板叩一下' }),
    end: sig('board_soft', { label: '板叩一下' }),
    duration: 10,
    tags: ['警策'],
  }),

  unit({
    id: 'BRD.JING_CE_FOLLOW',
    name: '挨后警策',
    category: 'BRD',
    roles: [act('和尚', '警策后回位')],
    duration: 30,
    tags: ['警策'],
  }),

  unit({
    id: 'BRD.FAN_CIRCLE',
    name: '绕佛扇形',
    category: 'BRD',
    roles: [act('维那', '用香板将佛前人两边拨开，对面站立')],
    duration: 40,
    tags: ['香板', '站位'],
  }),

  unit({
    id: 'BRD.TWO_HANDS',
    name: '两手分持',
    category: 'BRD',
    roles: [act('众', '双手平持香板')],
    duration: 8,
    tags: ['香板'],
  }),
]
