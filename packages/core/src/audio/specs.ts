/**
 * 法器音效合成参数表
 *
 * 对应设计文档 §5.2。全部为参数化合成，不使用采样文件。
 *
 * 关键设计：不同法器音必须能被**盲听分辨**，并暗示相应动作。
 *   磬 → 该止（悠长渐隐）
 *   木鱼 → 该起（干脆向上）
 *   钟 → 该等（低沉绵长）
 *   梆 → 该注意（硬而短）
 *   板 → 计数用（中性）
 *   鱼板 → 该转换（金属锐）
 */
import type { AudioId } from '../types.ts'

export interface AudioSpec {
  id: AudioId
  /** 合成方式 */
  method: 'bandpass-noise' | 'pulse' | 'detuned-sine' | 'fm-metal' | 'sweep-noise'
  /** 中心频率 Hz */
  freq: number
  /** 谐波/分音频率列表（Hz） */
  partials?: number[]
  /** 失谐比例 */
  detune?: number
  /** 频率调制指数（FM 法） */
  modIndex?: number
  /** 调制频率（FM 法） */
  modFreq?: number
  /** 带通/高通/低通 */
  filter: 'none' | 'bp' | 'hp' | 'lp'
  /** 滤波截止 Hz */
  cutoff?: number
  /** Q 值 */
  q?: number
  /** 噪声时长 s（噪声法） */
  noiseDur?: number
  /** 攻击时间 ms */
  attack: number
  /** 衰减时间 ms */
  decay: number
  /** 混响量 */
  reverb: number
  /** 重复次数（板/梆的连击） */
  repeats?: number
  /** 连击间隔 ms */
  repeatGap?: number
  /** 语义 */
  meaning: string
}

export const AUDIO_SPECS: Record<AudioId, AudioSpec> = {
  woodfish: {
    id: 'woodfish',
    method: 'bandpass-noise',
    freq: 180,
    filter: 'bp',
    cutoff: 180,
    q: 8,
    noiseDur: 0.06,
    attack: 3,
    decay: 90,
    reverb: 0.08,
    meaning: '该起',
  },

  woodfish_2: {
    id: 'woodfish_2',
    method: 'bandpass-noise',
    freq: 180,
    filter: 'bp',
    cutoff: 180,
    q: 8,
    noiseDur: 0.06,
    attack: 3,
    decay: 90,
    reverb: 0.08,
    repeats: 2,
    repeatGap: 220,
    meaning: '该起（起香）',
  },

  board: {
    id: 'board',
    method: 'bandpass-noise',
    freq: 620,
    filter: 'bp',
    cutoff: 620,
    q: 12,
    noiseDur: 0.05,
    attack: 1,
    decay: 120,
    reverb: 0.10,
    meaning: '计数／起止板',
  },

  board_soft: {
    id: 'board_soft',
    method: 'bandpass-noise',
    freq: 620,
    filter: 'bp',
    cutoff: 620,
    q: 12,
    noiseDur: 0.05,
    attack: 2,
    decay: 180,
    reverb: 0.12,
    partials: [190],
    meaning: '卓香板／扬板',
  },

  hardwood: {
    id: 'hardwood',
    method: 'bandpass-noise',
    freq: 1800,
    filter: 'hp',
    cutoff: 1200,
    q: 20,
    noiseDur: 0.02,
    attack: 0.5,
    decay: 45,
    reverb: 0.05,
    meaning: '敲格子',
  },

  fish: {
    id: 'fish',
    method: 'pulse',
    freq: 1150,
    partials: [1900],
    filter: 'none',
    attack: 1,
    decay: 60,
    reverb: 0.07,
    meaning: '抽解／该转换',
  },

  bell: {
    id: 'bell',
    method: 'detuned-sine',
    freq: 220,
    partials: [443, 887],
    detune: 0.007,
    filter: 'none',
    attack: 8,
    decay: 4200,
    reverb: 0.25,
    meaning: '报钟／该等',
  },

  bell_far: {
    id: 'bell_far',
    method: 'detuned-sine',
    freq: 220,
    partials: [443, 887],
    detune: 0.007,
    filter: 'lp',
    cutoff: 2500,
    attack: 8,
    decay: 6000,
    reverb: 0.35,
    meaning: '远钟／夜巡',
  },

  qing: {
    id: 'qing',
    method: 'fm-metal',
    freq: 880,
    modIndex: 320,
    modFreq: 1245,
    filter: 'hp',
    cutoff: 400,
    attack: 6,
    decay: 3500,
    reverb: 0.30,
    meaning: '该止／知止',
  },

  qing_soft: {
    id: 'qing_soft',
    method: 'fm-metal',
    freq: 880,
    modIndex: 180,
    modFreq: 1245,
    filter: 'hp',
    cutoff: 400,
    attack: 6,
    decay: 2600,
    reverb: 0.30,
    meaning: '轻磬',
  },

  bang: {
    id: 'bang',
    method: 'pulse',
    freq: 780,
    filter: 'none',
    attack: 1,
    decay: 70,
    reverb: 0.09,
    repeats: 2,
    repeatGap: 180,
    meaning: '该注意',
  },

  door: {
    id: 'door',
    method: 'bandpass-noise',
    freq: 90,
    filter: 'lp',
    cutoff: 1200,
    q: 1,
    noiseDur: 0.12,
    attack: 2,
    decay: 260,
    reverb: 0.14,
    meaning: '门',
  },

  curtain: {
    id: 'curtain',
    method: 'sweep-noise',
    freq: 2000,
    filter: 'bp',
    cutoff: 2000,
    q: 2,
    noiseDur: 0.4,
    attack: 80,
    decay: 500,
    reverb: 0.12,
    meaning: '帘',
  },

  water: {
    id: 'water',
    method: 'sweep-noise',
    freq: 1500,
    filter: 'bp',
    cutoff: 1500,
    q: 3,
    noiseDur: 0.3,
    attack: 20,
    decay: 400,
    reverb: 0.10,
    meaning: '水',
  },

  footstep: {
    id: 'footstep',
    method: 'bandpass-noise',
    freq: 70,
    filter: 'lp',
    cutoff: 400,
    q: 1,
    noiseDur: 0.04,
    attack: 2,
    decay: 90,
    reverb: 0.06,
    meaning: '脚步',
  },

  burn: {
    id: 'burn',
    method: 'sweep-noise',
    freq: 800,
    filter: 'bp',
    cutoff: 800,
    q: 2,
    noiseDur: 1.2,
    attack: 100,
    decay: 2000,
    reverb: 0.08,
    meaning: '香',
  },
}

/** 按语义查音效（供 UI 展示"这个音代表什么"） */
export function meaningOf(id: AudioId): string {
  return AUDIO_SPECS[id]?.meaning ?? ''
}

/** 按语义分组，用于仪轨库的音效浏览 */
export function groupByMeaning(): Record<string, AudioId[]> {
  const out: Record<string, AudioId[]> = {}
  for (const spec of Object.values(AUDIO_SPECS)) {
    ;(out[spec.meaning] ??= []).push(spec.id)
  }
  return out
}
