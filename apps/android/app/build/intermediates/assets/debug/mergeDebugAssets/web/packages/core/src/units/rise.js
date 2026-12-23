/**
 * 起止类（RSE）· 26 个
 *
 * 这一类是仪轨的"语法"：什么让一段静默结束、什么让一段行走开始。
 * 维那的每一句口令都在这里，旁白直接引原文。
 */
import { act, sig, unit, variant } from './factory.js'
                                             

export const RISE_UNITS               = [
  unit({
    id: 'RSE.CALL_START',
    name: '维那喊起',
    category: 'RSE',
    roles: [
      act('维那', '喊起', { utterance: '某某支香，打起精神来。' }),
      act('众', '香板头点地'),
    ],
    start: sig('board_soft', { label: '板叩一下' }),
    end: sig('board_soft', { label: '板叩一下' }),
    duration: 15,
    tags: ['起香', '口令'],
    variants: {
      lay: variant('lay', {
        roles: [act('维那', '喊起', { utterance: '某某支香，打起精神来。' })],
        note: '家庭模式：只由主修者承担维那',
      }),
    },
  }),

  unit({
    id: 'RSE.ANSWER_START',
    name: '众答起',
    category: 'RSE',
    roles: [act('众', '答：起', { utterance: '起——' })],
    start: sig(undefined, { utterance: '起——' }),
    end: sig(undefined, { utterance: '起——' }),
    duration: 8,
    tags: ['起香', '应答'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RSE.CALL_WALK',
    name: '喊行起来',
    category: 'RSE',
    roles: [act('维那', '喊：行起来', { utterance: '行起来。' })],
    start: sig('board_soft', { label: '板叩一下' }),
    end: sig('board_soft', { label: '板叩一下' }),
    duration: 10,
    tags: ['行香', '口令'],
  }),

  unit({
    id: 'RSE.ANSWER_WALK',
    name: '众起行香',
    category: 'RSE',
    roles: [act('众', '起身行香')],
    duration: 10,
    tags: ['行香'],
  }),

  unit({
    id: 'RSE.STOP_SILENCE',
    name: '止静',
    category: 'RSE',
    roles: [act('当值', '敲木鱼止静')],
    start: sig('woodfish', { label: '木鱼一下', vibration: 200 }),
    end: sig('woodfish', { label: '木鱼一下' }),
    duration: 10,
    tags: ['止静', '木鱼'],
  }),

  unit({
    id: 'RSE.RELEASE_LEGS',
    name: '放腿下位',
    category: 'RSE',
    roles: [act('众', '放腿，下位')],
    duration: 10,
    tags: ['下位'],
  }),

  unit({
    id: 'RSE.SIT_PAD',
    name: '收蒲团坐',
    category: 'RSE',
    roles: [act('众', '收蒲团，盘腿坐')],
    duration: 30,
    tags: ['坐', '蒲团'],
    variants: {
      lay: variant('lay', {
        roles: [act('众', '就坐垫坐')],
        duration: { nominal: 15 },
        note: '家庭模式：坐垫代替蒲团',
      }),
    },
  }),

  unit({
    id: 'RSE.PAD_UP',
    name: '蒲团归位',
    category: 'RSE',
    roles: [act('护七', '蒲团归位')],
    duration: 8,
    tags: ['蒲团'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RSE.STAND_DING',
    name: '站丁字步',
    category: 'RSE',
    roles: [act('众', '脚站丁字步')],
    duration: 8,
    tags: ['站姿'],
  }),

  unit({
    id: 'RSE.FRONT_BACK_EIGHT',
    name: '前八后二',
    category: 'RSE',
    roles: [act('众', '前八后二站定')],
    duration: 6,
    tags: ['站姿'],
  }),

  unit({
    id: 'RSE.LEGS_CROSSED',
    name: '两脚交叉',
    category: 'RSE',
    roles: [act('众', '站立两脚交叉相随')],
    duration: 8,
    tags: ['行香', '站姿'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RSE.BOW_HAND',
    name: '合掌',
    category: 'RSE',
    roles: [act('众', '两手垂直合掌')],
    duration: 6,
    tags: ['合掌'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RSE.TWO_BOWS',
    name: '两拜',
    category: 'RSE',
    roles: [act('众', '礼佛两拜')],
    duration: 20,
    tags: ['拜'],
    variants: {
      lay: variant('lay', { duration: { nominal: 12 }, note: '家庭模式：一拜' }),
    },
  }),

  unit({
    id: 'RSE.THREE_BOWS',
    name: '三拜',
    category: 'RSE',
    roles: [act('众', '礼佛三拜')],
    duration: 30,
    tags: ['拜'],
    variants: {
      lay: variant('lay', { duration: { nominal: 12 }, note: '家庭模式：一拜' }),
    },
  }),

  unit({
    id: 'RSE.PROSTRATE',
    name: '顶礼',
    category: 'RSE',
    roles: [act('众', '顶礼和尚')],
    duration: 25,
    tags: ['顶礼'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RSE.ONE_BOW_ANSWER',
    name: '一拜问讯',
    category: 'RSE',
    roles: [act('众', '一拜后问讯')],
    duration: 12,
    tags: ['问讯'],
  }),

  unit({
    id: 'RSE.ASK_INFORMATION',
    name: '问讯',
    category: 'RSE',
    roles: [act('众', '问讯')],
    duration: 10,
    tags: ['问讯'],
  }),

  unit({
    id: 'RSE.ANSWER_INFORMATION',
    name: '还礼',
    category: 'RSE',
    roles: [act('众', '点头还礼')],
    duration: 8,
    tags: ['问讯'],
  }),

  unit({
    id: 'RSE.SIT_STRAIGHT',
    name: '端身正坐',
    category: 'RSE',
    roles: [act('众', '端身正坐')],
    duration: 10,
    tags: ['坐姿'],
  }),

  unit({
    id: 'RSE.HAND_MUDRA',
    name: '弥陀印',
    category: 'RSE',
    roles: [act('众', '手捧弥陀印')],
    duration: 8,
    tags: ['坐姿', '印'],
    variants: {
      lay: variant('lay', {
        roles: [act('众', '两手搓于膝上')],
        note: '家庭模式：搓手代替印',
      }),
    },
  }),

  unit({
    id: 'RSE.LEGS_TWO_AND_HALF',
    name: '两把半',
    category: 'RSE',
    roles: [act('众', '敷腿两衣角，名两把半')],
    duration: 10,
    tags: ['坐姿'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RSE.LOWER_HEAD',
    name: '低头',
    category: 'RSE',
    roles: [act('众', '低头，不得昂脑')],
    duration: 6,
    tags: ['仪轨', '低头'],
    variants: {
      lay: variant('lay', { roles: [], duration: { nominal: 0 }, note: '家庭模式省略' }),
    },
  }),

  unit({
    id: 'RSE.RISE_FROM_SEAT',
    name: '从座起',
    category: 'RSE',
    roles: [act('众', '起前身')],
    duration: 8,
    tags: ['起'],
  }),

  unit({
    id: 'RSE.SIT_UP_STRAIGHT',
    name: '竖脊',
    category: 'RSE',
    roles: [act('众', '脊背直立')],
    duration: 8,
    tags: ['坐姿'],
    variants: {
      lay: variant('lay', {
        roles: [act('众', '靠椅坐')],
        note: '家庭模式：靠椅',
      }),
    },
  }),

  unit({
    id: 'RSE.COVER_EYES',
    name: '覆目',
    category: 'RSE',
    roles: [act('众', '覆目垂看')],
    duration: 10,
    tags: ['坐姿'],
    variants: {
      lay: variant('lay', {
        roles: [act('众', '闭目')],
        note: '家庭模式：闭目',
      }),
    },
  }),

  unit({
    id: 'RSE.WAIT_SIGNAL',
    name: '候命',
    category: 'RSE',
    roles: [act('众', '候当值信号')],
    duration: { nominal: 120, min: 30, max: 600 },
    compressible: true,
    tags: ['候命'],
  }),
]
