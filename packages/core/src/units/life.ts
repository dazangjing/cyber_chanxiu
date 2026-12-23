/**
 * 生活类（LIF）· 14 个
 *
 * 斋食、盥洗、行脚、坐禅——禅堂里"活着"的那一半。
 */
import { act, sig, unit, variant } from './factory.ts'
import type { RitualUnit } from '../types.ts'

export const LIFE_UNITS: RitualUnit[] = [
  unit({
    id: 'LIF.WASH',
    name: '盥洗',
    category: 'LIF',
    roles: [act('众', '洗漱如厕')],
    start: sig('water', { label: '水声' }),
    end: sig('water', { label: '水声' }),
    duration: { nominal: 120, min: 60, max: 300 },
    compressible: true,
    tags: ['盥洗'],
    variants: {
      lay: variant('lay', { duration: { nominal: 60 } }),
    },
  }),

  unit({
    id: 'LIF.MEAL',
    name: '斋食',
    category: 'LIF',
    roles: [act('众', '过堂吃饭')],
    end: sig('qing', { label: '磬一响' }),
    duration: { nominal: 900, min: 300, max: 1800 },
    compressible: true,
    tags: ['斋'],
  }),

  unit({
    id: 'LIF.DRINK_TEA',
    name: '吃茶',
    category: 'LIF',
    roles: [act('众', '随缘吃茶')],
    end: sig('qing', { label: '磬一响' }),
    duration: { nominal: 300, min: 120, max: 600 },
    compressible: true,
    tags: ['茶'],
    variants: {
      lay: variant('lay', { duration: { nominal: 120 } }),
    },
  }),

  unit({
    id: 'LIF.CUP_WATER',
    name: '斟茶',
    category: 'LIF',
    roles: [act('护七', '分东西两边斟茶')],
    start: sig('water', { label: '水声' }),
    end: sig('water', { label: '水声' }),
    duration: 120,
    tags: ['茶'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'LIF.CUP_PICKUP',
    name: '散杯子',
    category: 'LIF',
    roles: [act('护七', '护七散杯子')],
    duration: 90,
    tags: ['茶'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'LIF.SNACK',
    name: '吃点',
    category: 'LIF',
    roles: [act('众', '吃点心')],
    end: sig('qing', { label: '磬一响' }),
    duration: { nominal: 240, min: 120, max: 600 },
    compressible: true,
    tags: ['点心'],
    variants: {
      lay: variant('lay', { duration: { nominal: 120 } }),
    },
  }),

  unit({
    id: 'LIF.COLD_WATER',
    name: '冲开水',
    category: 'LIF',
    roles: [act('当值', '冲开水')],
    start: sig('water', { label: '水声' }),
    end: sig('water', { label: '水声' }),
    duration: 180,
    tags: ['水'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'LIF.SLEEP',
    name: '睡眠',
    category: 'LIF',
    roles: [act('众', '养息')],
    end: sig('qing', { label: '磬一响' }),
    duration: { nominal: 600, min: 300, max: 1800 },
    compressible: true,
    tags: ['睡眠'],
  }),

  unit({
    id: 'LIF.WALK_OUT',
    name: '行脚',
    category: 'LIF',
    roles: [act('众', '出外行脚')],
    end: sig('qing', { label: '磬一响' }),
    start: sig('footstep', { label: '脚步' }),
    end: sig('footstep', { label: '脚步' }),
    duration: { nominal: 1800, min: 600, max: 3600 },
    compressible: true,
    tags: ['行脚'],
  }),

  unit({
    id: 'LIF.SIT_ZAZEN',
    name: '坐禅',
    category: 'LIF',
    roles: [act('众', '静坐')],
    end: sig('qing', { label: '磬一响' }),
    duration: { nominal: 1800, min: 300, max: 3600 },
    compressible: true,
    tags: ['坐禅'],
    variants: {
      lay: variant('lay', { duration: { nominal: 600 }, note: '家庭模式：十分钟' }),
    },
  }),

  unit({
    id: 'LIF.STAND_ZAZEN',
    name: '站禅',
    category: 'LIF',
    roles: [act('众', '站立参究')],
    end: sig('qing', { label: '磬一响' }),
    duration: { nominal: 900, min: 300, max: 1800 },
    compressible: true,
    tags: ['站禅'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'LIF.WASH_BOWL',
    name: '洗碗',
    category: 'LIF',
    roles: [act('护七', '收拾碗筷')],
    end: sig('qing', { label: '磬一响' }),
    duration: 180,
    tags: ['斋'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'LIF.FOLD_ROBE',
    name: '叠被',
    category: 'LIF',
    roles: [act('众', '叠好被单')],
    duration: 120,
    tags: ['起居'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'LIF.SLEEP_IN',
    name: '放参',
    category: 'LIF',
    roles: [act('众', '铺棕垫，挂腿坐')],
    duration: 60,
    tags: ['放参'],
  }),
]
