/**
 * 默认堂规：山门禅堂的通行规矩。
 */
import type { TempleProfile } from '../types.ts'

export const TEMPLE_DEFAULT: TempleProfile = {
  id: 'temple.default',
  name: '山门通行堂规',
  temple: '通用',
  version: '1.0',
  description: '依《禅七仪规》通行仪轨，未作增删。',

  overrides: [],

  roleMap: {},

  customUnits: [],

  defaults: {
    preAlarmSeconds: 180,
    ambientEnabled: false,
    voiceEnabled: true,
    narrationLevel: 'full',
    compressionAllowed: 0,
  },
}

/** 家庭堂规：启用 lay 变体，压缩行坐，允许轮值 */
export const HOME_DEFAULT: TempleProfile = {
  id: 'temple.home',
  name: '家庭简仪',
  temple: '在家',
  version: '1.0',
  description: '在家共修：省去堂内执事专责，保留仪轨骨架与法器信号。',

  overrides: [
    // 家庭不点四板五板（由 App 闹钟直接唤醒）
    { target: 'CLK.STRIKE_FOUR_BOARDS', enabled: false },
    { target: 'CLK.STRIKE_FIVE_BOARDS', enabled: false },
    { target: 'CLK.BANG_NIGHT', enabled: false },
    { target: 'CLK.GONG_NINE', variant: 'lay' },
    { target: 'CLK.WOODFISH_TWO', variant: 'lay' },
    // 起香与行香口令由主修者自己承担
    { target: 'RSE.CALL_START', variant: 'lay' },
    { target: 'RSE.ANSWER_START', enabled: false },
    // 行香、坐禅、斋食用短变体
    { target: 'RIT.WALK_CIRCLE', variant: 'lay' },
    { target: 'RIT.WALK_CIRCLE_TWO', variant: 'lay' },
    { target: 'RIT.WALK_CIRCLE_FOUR', variant: 'lay' },
    { target: 'RIT.WALK_CIRCLE_SIX', variant: 'lay' },
    { target: 'LIF.SIT_ZAZEN', variant: 'lay' },
    { target: 'LIF.SNACK', variant: 'lay' },
    { target: 'LIF.DRINK_TEA', variant: 'lay' },
    { target: 'LIF.WASH', variant: 'lay' },
    // 堂内专责减除
    { target: 'RIT.CLOSE_DOOR', enabled: false },
    { target: 'RIT.OPENDOOR', enabled: false },
    { target: 'RIT.HANG_SB', enabled: false },
    { target: 'RIT.MOVE_PAD', enabled: false },
    { target: 'RIT.ROLL_MAT', enabled: false },
    { target: 'RIT.ROLL_CURTAIN', enabled: false },
    { target: 'RIT.LAMP_OFF', enabled: false },
    { target: 'RIT.BURN_REMAINS', enabled: false },
    { target: 'RIT.HANDOVER_TOKEN', enabled: false },
    { target: 'RIT.LEAVE_PLACE', enabled: false },
    { target: 'RIT.EXAMINE_HAIR', enabled: false },
    { target: 'RIT.PICKUP_SB', enabled: false },
    { target: 'BRD.XUN_XIANG', enabled: false },
    { target: 'BRD.BAN_ZHU_HOLD', enabled: false },
    { target: 'RSE.PAD_UP', enabled: false },
    { target: 'RSE.PROSTRATE', enabled: false },
    { target: 'RSE.BOW_HAND', enabled: false },
    { target: 'RSE.LEGS_CROSSED', enabled: false },
    { target: 'RSE.LEGS_TWO_AND_HALF', enabled: false },
    { target: 'RSE.LOWER_HEAD', enabled: false },
    { target: 'COL.COUNT_HEAD', enabled: false },
    { target: 'COL.ASK_ANSWER', enabled: false },
    { target: 'COL.ASK_LEAD', enabled: false },
    { target: 'COL.NO_BOW', enabled: false },
    { target: 'COL.SIT_CLOSE', enabled: false },
    { target: 'COL.TWO_SIDES', enabled: false },
    { target: 'LIF.CUP_WATER', enabled: false },
    { target: 'LIF.CUP_PICKUP', enabled: false },
    { target: 'LIF.COLD_WATER', enabled: false },
    { target: 'LIF.WASH_BOWL', enabled: false },
    { target: 'LIF.FOLD_ROBE', enabled: false },
  ],

  roleMap: {
    维那: '维那',
    监香: '监香',
    当值: '当值',
    悦众: '悦众',
    众: '众',
  },

  customUnits: [],

  defaults: {
    preAlarmSeconds: 120,
    ambientEnabled: false,
    voiceEnabled: true,
    narrationLevel: 'full',
    compressionAllowed: 0.45,
  },
}
