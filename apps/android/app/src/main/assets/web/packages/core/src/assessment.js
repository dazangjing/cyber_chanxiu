/**
 * 评估引擎
 *
 * 对应设计文档与 ADR-006：依《禅法秘要经》《童蒙止观》《摩诃止观》
 * 的标准，从仪轨数据中做**可观测**的评估。
 *
 * 三条硬规则：
 *   1. 只有能从数据里测出来的，才算维度（悟性、境界之类不可观测者一律不做）
 *   2. 不给百分比分数，给等第（甲乙丙丁的上中下）
 *   3. 措辞只陈述现象，不下评价；不出现「好/差/进步/退步」
 */
             
                                                                     
                                         
                   

// ─────────────────────────────────────────────────────────────
// 维度定义
// ─────────────────────────────────────────────────────────────

export const DIMENSION_KEYS = [
  '不落昏沉',
  '不掉举',
  '行住坐卧',
  '如法而行',
  '警策当机',
  '不断',
]         

                                                          

/** 经典出处 */
export const DIMENSION_SOURCES                               = {
  不落昏沉: '《童蒙止观·修习止观坐禅法要》「不落昏沉，不落掉举」；《禅七仪规》「警策昏沉，三香板不下位者罚」',
  不掉举: '《摩诃止观·观阴晴天》「如果太松，则妄想容易袭进，妄想一起，则掉举难伏」',
  行住坐卧: '《禅七仪规·行住坐卧日行仪规》「行住坐卧四威仪中，全在一双眼睛收得好」',
  如法而行: '《禅七仪规·禅堂规约》「钟板参差者，巡寮跪香行礼；不服者出堂」',
  警策当机: '《禅七仪规》「警策昏沉……监香即向彼卓香板，令彼下位跪参」',
  不断: '《禅七仪规》「三交三接」「内外交参，打成一片」',
}

// ─────────────────────────────────────────────────────────────
// 观测量的提取
// ─────────────────────────────────────────────────────────────

                               
              
                 
              
              
              
                 
             
                  
             
                   
                  
                          
             
                       
                      
                                   
             
                    
             
                     
                
                      
                       
                   
                    
                        
                    
                          
 

/** 从会话与计划中提取可观测量 */
export function observe(
  plan             ,
  session         ,
)               {
  const events = plan.events
  const doneIds = new Set(session.completedUnits)
  const skippedIds = new Set(session.skippedUnits)

  let warnings = 0
  let demotions = 0
  let resisted = 0
  let timely = 0
  let untimely = 0

  for (const ev of events) {
    const counted = doneIds.has(ev.id) || skippedIds.has(ev.id)
    if (!counted) continue
    if (ev.unit.tags.includes('警策')) {
      warnings += 1
      // 警策当机：应落在坐禅单元内
      if (isSittingUnit(ev)) timely += 1
      else untimely += 1
    }
    if (ev.unit.tags.includes('下位')) demotions += 1
    if (ev.unit.id === 'BRD.JING_CE_FOLLOW') resisted += 1
  }

  // 中断时是否处于坐禅单元
  let interruptionsWhileSitting = 0
  for (const it of session.interruptions) {
    const ev = eventAt(events, it.at)
    if (ev && isSittingUnit(ev)) interruptionsWhileSitting += 1
  }

  const end = session.endedAt ?? session.startedAt
  const totalMinutes = Math.max(0, Math.round((end - session.startedAt) / 60000))

  return {
    planned: events.length,
    done: session.completedUnits.length,
    skipped: session.skippedUnits.length,
    warnings,
    demotions,
    resistedWarnings: resisted,
    interruptions: session.interruptions.length,
    interruptionsWhileSitting,
    sitMinutes: session.stats.sitMinutes,
    walkMinutes: session.stats.walkMinutes,
    totalMinutes,
    timeDrift: session.stats.timeDrift,
    timelyWarnings: timely,
    untimelyWarnings: untimely,
  }
}

/** 是否是静坐类单元（可被警策的对象） */
function isSittingUnit(ev           )          {
  return (
    ev.unit.tags.includes('坐禅') ||
    ev.unit.tags.includes('坐') ||
    ev.unit.id === 'RSE.SIT_PAD' ||
    ev.unit.id === 'RSE.COVER_EYES'
  )
}

function eventAt(events             , at        )                        {
  for (const e of events) {
    if (at >= e.start && at <= e.end) return e
  }
  return undefined
}

// ─────────────────────────────────────────────────────────────
// 维度判定
// ─────────────────────────────────────────────────────────────

/**
 * 不落昏沉。
 *
 * 观测：警策与下位的次数相对坐禅时长的密度。
 * 判据：
 *   无警策 -> 安
 *   警策密度 < 每 20 分钟 1 次 -> 安（偶尔）
 *   密度 <= 每 10 分钟 1 次 -> 略
 *   下位 >= 警策半数，或警策后仍不移位 -> 昏
 */
function judgeDrowsiness(o              )                      {
  const minutes = Math.max(1, o.sitMinutes)
  const perHour = (o.warnings / minutes) * 60
  let state                
  let detail        

  if (o.warnings === 0 && o.demotions === 0) {
    state = '安'
    detail = `静坐 ${o.sitMinutes} 分钟，无警策，无下位。`
  } else if (o.resistedWarnings > 0 || o.demotions >= Math.ceil(o.warnings / 2)) {
    state = '昏'
    detail = `警策 ${o.warnings} 次，下位 ${o.demotions} 次，警策后不移位 ${o.resistedWarnings} 次。`
  } else if (perHour <= 6) {
    state = '安'
    detail = `静坐 ${o.sitMinutes} 分钟，警策 ${o.warnings} 次，下位 ${o.demotions} 次。`
  } else {
    state = '略'
    detail = `静坐 ${o.sitMinutes} 分钟，警策 ${o.warnings} 次，下位 ${o.demotions} 次。`
  }

  return {
    key: '不落昏沉',
    label: '不落昏沉',
    state,
    detail,
    source: DIMENSION_SOURCES['不落昏沉'],
  }
}

/**
 * 不掉举。
 *
 * 观测：静坐中被中断的次数（心易散则掉举），以及动静配比（动多则掉举）。
 */
function judgeRestlessness(o              )                      {
  const sittingBreaks = o.interruptionsWhileSitting
  const ratio = o.totalMinutes > 0 ? o.sitMinutes / o.totalMinutes : 0

  let state                
  let detail        

  if (o.interruptions === 0 && o.sitMinutes > 0) {
    state = '安'
    detail = `静坐 ${o.sitMinutes} 分钟，坐中未被打断；静坐占总时长 ${(ratio * 100).toFixed(0)}%。`
  } else if (sittingBreaks === 0) {
    state = '略'
    detail = `坐中未被打断，共中断 ${o.interruptions} 次；静坐占总时长 ${(ratio * 100).toFixed(0)}%。`
  } else if (sittingBreaks >= 3) {
    state = '乱'
    detail = `坐中被打断 ${sittingBreaks} 次，共中断 ${o.interruptions} 次；静坐占总时长 ${(ratio * 100).toFixed(0)}%。`
  } else {
    state = '略'
    detail = `坐中被打断 ${sittingBreaks} 次，共中断 ${o.interruptions} 次；静坐占总时长 ${(ratio * 100).toFixed(0)}%。`
  }

  return {
    key: '不掉举',
    label: '不掉举',
    state,
    detail,
    source: DIMENSION_SOURCES['不掉举'],
  }
}

/**
 * 行住坐卧平衡。
 *
 * 观测：静 / 动 / 行 / 卧 的时长配比。
 * 原文「行住坐卧四威仪」——四者皆当有，不在多少，在其备。
 */
function judgeBalance(o              )                      {
  const total = Math.max(1, o.totalMinutes)
  const sit = (o.sitMinutes / total) * 100
  const walk = (o.walkMinutes / total) * 100
  const rest = Math.max(0, 100 - sit - walk)

  let state                
  if (o.sitMinutes === 0 && o.walkMinutes === 0) {
    state = '缺'
  } else if (sit >= 40 && walk >= 5) {
    state = '安'
  } else if (sit >= 20) {
    state = '略'
  } else {
    state = '缺'
  }

  return {
    key: '行住坐卧',
    label: '行住坐卧',
    state,
    detail: `静坐 ${o.sitMinutes} 分（${sit.toFixed(0)}%），行香 ${o.walkMinutes} 分（${walk.toFixed(0)}%），其余 ${rest.toFixed(0)}%。`,
    source: DIMENSION_SOURCES['行住坐卧'],
  }
}

/**
 * 如法而行（准点）。
 *
 * 观测：各单元实际耗时与标称耗时的偏差。
 * 原文「钟板参差者……罚」——参差即不合式。
 */
function judgePunctuality(o              )                      {
  const driftMinutes = o.timeDrift / 60000
  const abs = Math.abs(driftMinutes)

  let state                
  if (o.done === 0) {
    state = '缺'
  } else if (abs <= 3) {
    state = '安'
  } else if (abs <= 10) {
    state = '略'
  } else {
    state = '乱'
  }

  const dir = driftMinutes > 0 ? '迟' : '早'
  return {
    key: '如法而行',
    label: '如法而行',
    state,
    detail:
      o.done === 0
        ? '无完成的单元。'
        : `合计较标称${dir} ${abs.toFixed(1)} 分（累计偏移 ${driftMinutes.toFixed(1)} 分）。`,
    source: DIMENSION_SOURCES['如法而行'],
  }
}

/**
 * 警策当机。
 *
 * 观测：警策发生在坐禅单元内（昏沉当下则策之）还是单元外。
 */
function judgeTiming(o              )                      {
  if (o.warnings === 0) {
    return {
      key: '警策当机',
      label: '警策当机',
      state: '缺',
      detail: '本次无警策。',
      source: DIMENSION_SOURCES['警策当机'],
    }
  }
  const timely = o.timelyWarnings
  const ratio = (timely / o.warnings) * 100
  const state                 = ratio >= 80 ? '安' : ratio >= 50 ? '略' : '乱'
  return {
    key: '警策当机',
    label: '警策当机',
    state,
    detail: `警策 ${o.warnings} 次，其中 ${timely} 次在静坐之中（${ratio.toFixed(0)}%）。`,
    source: DIMENSION_SOURCES['警策当机'],
  }
}

/**
 * 不断（完成度）。
 *
 * 观测：完成单元数 vs 计划单元数。
 */
function judgeContinuity(o              )                      {
  const ratio = o.planned > 0 ? o.done / o.planned : 0
  const state                 =
    ratio >= 0.95 ? '安' : ratio >= 0.7 ? '略' : ratio > 0 ? '缺' : '缺'

  return {
    key: '不断',
    label: '不断',
    state,
    detail: `计划 ${o.planned} 单元，完成 ${o.done}，略过 ${o.skipped}。`,
    source: DIMENSION_SOURCES['不断'],
  }
}

// ─────────────────────────────────────────────────────────────
// 指标与等第
// ─────────────────────────────────────────────────────────────

export function computeMetrics(o              )                    {
  const completion = o.planned > 0 ? o.done / o.planned : 0
  const punctuality =
    o.done > 0 ? Math.max(0, 1 - Math.abs(o.timeDrift) / (o.done * 60 * 1000)) : 0
  const interruptions = o.interruptions

  /**
   * 综合指数：仅用于趋势曲线，不表示好坏。
   * 组成：完成率 40% + 准点 20% + 静定（无警策/无中断）40%
   */
  const stillness =
    o.sitMinutes > 0
      ? Math.max(0, 1 - o.warnings / (o.sitMinutes / 10) / 2) * 0.6 +
        Math.max(0, 1 - interruptions / 3) * 0.4
      : 0
  const index = Math.round(
    (completion * 0.4 + punctuality * 0.2 + stillness * 0.4) * 100,
  )

  return {
    completion: round2(completion),
    sitMinutes: o.sitMinutes,
    walkMinutes: o.walkMinutes,
    warnings: o.warnings,
    demotions: o.demotions,
    interruptions,
    punctuality: round2(punctuality),
    index,
  }
}

function round2(n        )         {
  return Math.round(n * 100) / 100
}

/**
 * 综合等第。
 *
 * 依「安 / 略 / 昏 / 缺 / 乱」五态折算：
 *   安 = 2 分，略 = 1 分，其余 = 0 分
 *   六维平均 >= 1.6 -> 上；>= 0.9 -> 中；否则 下
 * 未有两项以上完成 -> 未（尚不足论）
 */
export function computeGrade(dims                       )        {
  const scored = dims.filter((d) => d.state !== '缺')
  if (scored.length < 4) return '未'

  const weight                                 = {
    安: 2, 略: 1, 昏: 0, 缺: 0, 乱: 0,
  }
  const avg = scored.reduce((s, d) => s + weight[d.state], 0) / scored.length
  if (avg >= 1.6) return '上'
  if (avg >= 0.9) return '中'
  return '下'
}

// ─────────────────────────────────────────────────────────────
// 主入口
// ─────────────────────────────────────────────────────────────

/**
 * 对一次会话做评估。
 *
 * 静默：调用方负责把结果写入历史，不得推送。
 */
export function assess(
  plan             ,
  session         ,
  at         = Date.now(),
)             {
  const o = observe(plan, session)
  const dimensions                        = [
    judgeDrowsiness(o),
    judgeRestlessness(o),
    judgeBalance(o),
    judgePunctuality(o),
    judgeTiming(o),
    judgeContinuity(o),
  ]
  return {
    sessionId: session.id,
    at,
    grade: computeGrade(dimensions),
    dimensions,
    metrics: computeMetrics(o),
  }
}

/** 评估的纯文本摘要（供档案页展示） */
export function summaryOf(a            )         {
  const lines = a.dimensions.map((d) => `${d.label}·${d.state}　${d.detail}`)
  return lines.join('\n')
}
