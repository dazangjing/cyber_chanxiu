/**
 * 集体类（COL）· 16 个
 */
import { act, sig, unit, variant } from './factory.ts'
import type { RitualUnit } from '../types.ts'

export const COLLECTIVE_UNITS: RitualUnit[] = [
  unit({
    id: 'COL.ALL_BOW',
    name: '普礼一拜',
    category: 'COL',
    roles: [act('众', '众人同拜')],
    duration: 25,
    tags: ['拜', '集体'],
    variants: {
      lay: variant('lay', {
        roles: [act('众', '点头')],
        duration: { nominal: 8 },
        note: '家庭模式：点头代替拜',
      }),
    },
  }),

  unit({
    id: 'COL.NO_BOW',
    name: '不拜',
    category: 'COL',
    roles: [act('当值', '当值不拜')],
    duration: 5,
    tags: ['拜'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'COL.INVITE_UP',
    name: '请起',
    category: 'COL',
    roles: [act('维那', '请众起身')],
    start: sig('qing', { label: '磬一响' }),
    end: sig('qing', { label: '磬一响' }),
    duration: 10,
    tags: ['请起'],
  }),

  unit({
    id: 'COL.FORM_ORDER',
    name: '排班',
    category: 'COL',
    roles: [act('众', '依序站位')],
    duration: 30,
    tags: ['站位', '集体'],
  }),

  unit({
    id: 'COL.TWO_SIDES',
    name: '分两边',
    category: 'COL',
    roles: [act('众', '分两边站')],
    duration: 12,
    tags: ['站位'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'COL.SIT_TWO_SIDES',
    name: '两边坐',
    category: 'COL',
    roles: [act('众', '两边挂腿子坐')],
    duration: 15,
    tags: ['坐'],
  }),

  unit({
    id: 'COL.ASK_LEAD',
    name: '请班首',
    category: 'COL',
    roles: [act('维那', '请首座和尚')],
    duration: 12,
    tags: ['请'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'COL.PASS_TOKEN',
    name: '递香板',
    category: 'COL',
    roles: [act('众', '传香板')],
    duration: 15,
    tags: ['香板'],
  }),

  unit({
    id: 'COL.RECEIVE_TOKEN',
    name: '接香板',
    category: 'COL',
    roles: [act('众', '接香板')],
    duration: 12,
    tags: ['香板'],
  }),

  unit({
    id: 'COL.THREE_BOWS_UP',
    name: '上堂三拜',
    category: 'COL',
    roles: [act('众', '顶礼三拜')],
    duration: 30,
    tags: ['拜'],
    variants: {
      lay: variant('lay', { duration: { nominal: 12 }, note: '家庭模式：一拜' }),
    },
  }),

  unit({
    id: 'COL.SIT_CLOSE',
    name: '亲近',
    category: 'COL',
    roles: [act('众', '就近而坐')],
    duration: 15,
    tags: ['坐'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'COL.STAND_BY_ROLE',
    name: '依位',
    category: 'COL',
    roles: [act('众', '各归本位')],
    duration: 20,
    tags: ['站位', '集体'],
  }),

  unit({
    id: 'COL.WAIT_ORDER',
    name: '候众齐',
    category: 'COL',
    roles: [act('维那', '等大众齐')],
    duration: 40,
    tags: ['集体'],
  }),

  unit({
    id: 'COL.COUNT_HEAD',
    name: '点数',
    category: 'COL',
    roles: [act('维那', '点数人数')],
    duration: 20,
    tags: ['点名'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'COL.ASK_ANSWER',
    name: '请答',
    category: 'COL',
    roles: [act('班首', '应答')],
    duration: 30,
    tags: ['开示'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'COL.LEAVE_TOGETHER',
    name: '一同出堂',
    category: 'COL',
    roles: [act('众', '随维那出堂')],
    duration: 25,
    tags: ['出堂'],
  }),
]
