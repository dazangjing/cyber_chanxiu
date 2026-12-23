/**
 * 仪轨类（RIT）· 24 个
 *
 * 进堂出堂、帘门开关、蒲团香炉——禅堂里"动作"的骨架。
 */
import { act, sig, unit, variant } from './factory.ts'
import type { RitualUnit } from '../types.ts'

export const RITUAL_UNITS: RitualUnit[] = [
  unit({
    id: 'RIT.ENTER_HALL',
    name: '进堂',
    category: 'RIT',
    roles: [act('众', '次第而行入堂')],
    duration: 30,
    tags: ['进堂'],
    variants: {
      lay: variant('lay', {
        roles: [act('众', '就座')],
        duration: { nominal: 10 },
        note: '家庭模式：直接就座',
      }),
    },
  }),

  unit({
    id: 'RIT.LEAVE_HALL',
    name: '出堂',
    category: 'RIT',
    roles: [act('众', '次第而出')],
    duration: 25,
    tags: ['出堂'],
  }),

  unit({
    id: 'RIT.RETURN_HALL',
    name: '回堂',
    category: 'RIT',
    roles: [act('众', '绕佛回堂')],
    duration: 30,
    tags: ['回堂'],
  }),

  unit({
    id: 'RIT.SILK_CURTAIN',
    name: '放帘',
    category: 'RIT',
    roles: [act('监值', '放帘')],
    start: sig('curtain', { label: '帘落' }),
    end: sig('curtain', { label: '帘落' }),
    duration: 10,
    tags: ['帘'],
  }),

  unit({
    id: 'RIT.OPEN_CURTAIN',
    name: '挂帘',
    category: 'RIT',
    roles: [act('监值', '挂帘')],
    start: sig('curtain', { label: '帘起' }),
    end: sig('curtain', { label: '帘起' }),
    duration: 10,
    tags: ['帘'],
  }),

  unit({
    id: 'RIT.CLOSE_DOOR',
    name: '关门',
    category: 'RIT',
    roles: [act('监值', '掩门')],
    start: sig('door', { label: '门闭' }),
    end: sig('door', { label: '门闭' }),
    duration: 8,
    tags: ['门'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.OPENDOOR',
    name: '开门',
    category: 'RIT',
    roles: [act('监值', '开门')],
    start: sig('door', { label: '门开' }),
    end: sig('door', { label: '门开' }),
    duration: 8,
    tags: ['门'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.CARRY_PU',
    name: '提蒲团',
    category: 'RIT',
    roles: [act('众', '提蒲团随行')],
    duration: 12,
    tags: ['蒲团'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.PICKUP_SB',
    name: '取香板',
    category: 'RIT',
    roles: [act('众', '取香板在手')],
    duration: 10,
    tags: ['香板'],
  }),

  unit({
    id: 'RIT.HANG_SB',
    name: '挂香板',
    category: 'RIT',
    roles: [act('众', '香板挂于壁')],
    duration: 8,
    tags: ['香板'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.MOVE_PAD',
    name: '移棕蒲团',
    category: 'RIT',
    roles: [act('护七', '向上移蒲团')],
    duration: 8,
    tags: ['蒲团'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.ROLL_MAT',
    name: '卷棕垫',
    category: 'RIT',
    roles: [act('护七', '卷起棕垫')],
    duration: 8,
    tags: ['棕垫'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.ROLL_CURTAIN',
    name: '卷帘子',
    category: 'RIT',
    roles: [act('当值', '卷起帘子')],
    duration: 10,
    tags: ['帘'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.LAMP_OFF',
    name: '放灯',
    category: 'RIT',
    roles: [act('香灯', '放灯下')],
    duration: 8,
    tags: ['灯'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.INCENSE_LIGHT',
    name: '点香',
    category: 'RIT',
    roles: [act('香灯', '点三支香')],
    duration: 30,
    tags: ['香'],
    variants: {
      lay: variant('lay', {
        roles: [act('香灯', '点一支香')],
        duration: { nominal: 15 },
      }),
    },
  }),

  unit({
    id: 'RIT.BURN_REMAINS',
    name: '香下炉',
    category: 'RIT',
    roles: [act('当值', '香下炉')],
    duration: 10,
    tags: ['香'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.HANDOVER_TOKEN',
    name: '交牌',
    category: 'RIT',
    roles: [act('当值', '移交当值牌')],
    duration: 10,
    tags: ['牌'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.WALK_CIRCLE',
    name: '走圈子',
    category: 'RIT',
    roles: [act('众', '顺圈子行')],
    start: sig('footstep', { label: '脚步' }),
    end: sig('footstep', { label: '脚步' }),
    duration: { nominal: 300, min: 60, max: 600 },
    compressible: true,
    tags: ['行香', '圈子'],
    variants: {
      lay: variant('lay', { duration: { nominal: 60 }, note: '家庭模式：走一圈' }),
    },
  }),

  unit({
    id: 'RIT.WALK_CIRCLE_TWO',
    name: '走两圈',
    category: 'RIT',
    roles: [act('众', '走两个圈子')],
    start: sig('footstep', { label: '脚步' }),
    end: sig('footstep', { label: '脚步' }),
    duration: { nominal: 180, min: 40, max: 360 },
    compressible: true,
    tags: ['行香', '圈子'],
    variants: {
      lay: variant('lay', { duration: { nominal: 40 } }),
    },
  }),

  unit({
    id: 'RIT.WALK_CIRCLE_FOUR',
    name: '走四圈',
    category: 'RIT',
    roles: [act('众', '走四个圈子')],
    start: sig('footstep', { label: '脚步' }),
    end: sig('footstep', { label: '脚步' }),
    duration: { nominal: 360, min: 80, max: 720 },
    compressible: true,
    tags: ['行香', '圈子'],
    variants: {
      lay: variant('lay', { duration: { nominal: 80 } }),
    },
  }),

  unit({
    id: 'RIT.WALK_CIRCLE_SIX',
    name: '走六圈',
    category: 'RIT',
    roles: [act('众', '走六个圈子')],
    start: sig('footstep', { label: '脚步' }),
    end: sig('footstep', { label: '脚步' }),
    duration: { nominal: 540, min: 120, max: 1080 },
    compressible: true,
    tags: ['行香', '圈子'],
    variants: {
      lay: variant('lay', { duration: { nominal: 120 } }),
    },
  }),

  unit({
    id: 'RIT.BACK_TO_BASE',
    name: '归本位',
    category: 'RIT',
    roles: [act('众', '归本位站定')],
    duration: 10,
    tags: ['站位'],
  }),

  unit({
    id: 'RIT.LEAVE_PLACE',
    name: '下位巡香',
    category: 'RIT',
    roles: [act('监香', '离位而行')],
    duration: 60,
    compressible: true,
    tags: ['巡香'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RIT.EXAMINE_HAIR',
    name: '整衣',
    category: 'RIT',
    roles: [act('众', '拂整衣物')],
    duration: 12,
    tags: ['仪容'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),
]
