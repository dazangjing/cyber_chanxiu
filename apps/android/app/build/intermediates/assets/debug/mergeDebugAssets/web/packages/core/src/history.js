/**
 * 禅修历史
 *
 * 对应 ADR-006：静默记录，只写档案页，不推送、不比较。
 *
 * 存储是抽象的（`StorageAdapter`），core 不碰 localStorage。
 */
             
                                                                    
                   
import { assess } from './assessment.js'
                                                

export const HISTORY_KEY = 'chanxiu.history'

/** 保留的最大条数（超出后丢弃最旧的） */
export const HISTORY_LIMIT = 500

                               
                        
                                             
               
                                    
                                            
 

/** 由会话与计划生成一条历史条目 */
export function entryFrom(
  plan             ,
  session         ,
  assessment             ,
)               {
  const a = assessment ?? assess(plan, session, session.endedAt ?? Date.now())
  const end = session.endedAt ?? session.startedAt
  const scents = new Set(plan.events.map((e) => e.scent)).size
  return {
    id: session.id,
    startedAt: session.startedAt,
    endedAt: end,
    minutes: Math.max(0, Math.round((end - session.startedAt) / 60000)),
    scents,
    unitsDone: session.completedUnits.length,
    unitsSkipped: session.skippedUnits.length,
    assessment: a,
  }
}

/** 基于 StorageAdapter 的实现 */
export function createHistoryStore(storage                )               {
  const read = async ()                          => {
    const raw = await storage.get                (HISTORY_KEY)
    if (!raw || !Array.isArray(raw)) return []
    return raw.filter((e) => e && e.id && e.assessment)
  }

  const write = async (list                )                => {
    const trimmed = list.slice(-HISTORY_LIMIT)
    await storage.set(HISTORY_KEY, trimmed)
  }

  return {
    async list() {
      const l = await read()
      // 按开始时间倒序（最近在前）
      return [...l].sort((a, b) => b.startedAt - a.startedAt)
    },

    async append(entry) {
      const l = await read()
      // 同 id 覆盖（重开一次会话不应产生两条）
      const filtered = l.filter((e) => e.id !== entry.id)
      filtered.push(entry)
      await write(filtered)
      return filtered
    },

    async clear() {
      await storage.remove(HISTORY_KEY)
    },

    async hasNewer(latestSessionId) {
      const l = await read()
      return l.some((e) => e.id !== latestSessionId && e.startedAt > 0)
    },
  }
}

// ─────────────────────────────────────────────────────────────
// 趋势
// ─────────────────────────────────────────────────────────────

                             
                     
               
                
            
                       
              
                  
              
             
                
            
                    
             
                    
             
                     
             
                  
             
                       
           
               
 

/**
 * 生成趋势序列。
 *
 * 只看自己，不与他人比较。少于 3 次时不构成趋势。
 */
export function buildTrend(entries                )               {
  // 按时间正序（早 -> 晚）
  const sorted = [...entries].sort((a, b) => a.startedAt - b.startedAt)
  return sorted.map((e, i) => {
    const d = new Date(e.startedAt)
    const m = e.assessment.metrics
    return {
      index: i,
      id: e.id,
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      index_: m.index,
      completion: m.completion,
      sitMinutes: m.sitMinutes,
      walkMinutes: m.walkMinutes,
      warnings: m.warnings,
      interruptions: m.interruptions,
      grade: e.assessment.grade,
    }
  })
}

/** 构成趋势所需的最少记录数 */
export const TREND_MIN = 3

export function hasTrend(points              )          {
  return points.length >= TREND_MIN
}

/** 趋势的统计摘要（只陈述现象，不评价） */
                               
            
               
              
                  
                  
              
                  
              
                  
             
                       
             
                            
 

export function summarizeTrend(points              )               {
  if (points.length === 0) {
    return {
      count: 0, indexMin: 0, indexMax: 0, indexAvg: 0,
      sitTotal: 0, warningsTotal: 0, interruptionsTotal: 0,
    }
  }
  const idx = points.map((p) => p.index_)
  return {
    count: points.length,
    indexMin: Math.min(...idx),
    indexMax: Math.max(...idx),
    indexAvg: Math.round(idx.reduce((a, b) => a + b, 0) / idx.length),
    sitTotal: points.reduce((s, p) => s + p.sitMinutes, 0),
    warningsTotal: points.reduce((s, p) => s + p.warnings, 0),
    interruptionsTotal: points.reduce((s, p) => s + p.interruptions, 0),
  }
}

function pad(n        )         {
  return String(n).padStart(2, '0')
}

/** 取出某次禅修的评估明细 */
export function assessmentOf(
  entries                ,
  id        ,
)                         {
  return entries.find((e) => e.id === id)?.assessment
}

/** 指标序列（用于画单一曲线） */
export function metricSeries(
  points              ,
  key                                                                                                               ,
)           {
  return points.map((p) => p[key]          )
}

                                 
