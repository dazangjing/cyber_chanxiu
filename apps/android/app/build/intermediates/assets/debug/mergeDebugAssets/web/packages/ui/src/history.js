/**
 * 历史与趋势的界面派生
 *
 * 纯函数：从历史数据算出界面上该显示什么。
 * 原则（见 ADR-006）：
 *   - 只看自己，不与他人比较
 *   - 只陈述现象，不下评价
 *   - 少于 3 次不画趋势（样本不足，趋势无意义）
 */
             
                                    
                                
import {
  buildTrend, hasTrend, summarizeTrend,
} from '../../core/src/history.js'
                                                           

// ─────────────────────────────────────────────────────────────
// 历史列表
// ─────────────────────────────────────────────────────────────

                             
            
                      
              
                      
              
               
                 
            
                
                
               
           
               
             
                    
             
                  
 

export function historyRows(entries                )               {
  return entries.map((e) => {
    const d = new Date(e.startedAt)
    return {
      id: e.id,
      date: `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      minutes: e.minutes,
      scents: e.scents,
      units: `${e.unitsDone}/${e.unitsDone + e.unitsSkipped}`,
      grade: e.assessment.grade,
      sitMinutes: e.assessment.metrics.sitMinutes,
      warnings: e.assessment.metrics.warnings,
    }
  })
}

// ─────────────────────────────────────────────────────────────
// 单次详情
// ─────────────────────────────────────────────────────────────

                                  
               
               
                
                
 

                                
               
             
                                        
            
                               
             
               
                      
                   
 

const GRADE_NOTE                         = {
  上: '六相多安，仅略示现。',
  中: '行住坐卧已备，昏沉时作，或有差池。',
  下: '昏沉掉举时多，行住坐卧未尽调摄。',
  未: '所行未足，尚不足论。',
}

export function historyDetail(
  entry                          ,
)                       {
  if (!entry) return null
  const m = entry.assessment.metrics
  const d = new Date(entry.startedAt)
  return {
    title: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
    stats: [
      { n: String(entry.minutes), l: '分钟' },
      { n: String(entry.scents), l: '支香' },
      { n: String(entry.unitsDone), l: '单元' },
      { n: String(m.sitMinutes), l: '静坐' },
      { n: String(m.walkMinutes), l: '行香' },
      { n: String(m.warnings), l: '警策' },
    ],
    dimensions: entry.assessment.dimensions.map((dim                     ) => ({
      label: dim.label,
      state: dim.state,
      detail: dim.detail,
      source: dim.source,
    })),
    grade: entry.assessment.grade,
    gradeNote: GRADE_NOTE[entry.assessment.grade] ?? '',
  }
}

// ─────────────────────────────────────────────────────────────
// 趋势视图
// ─────────────────────────────────────────────────────────────

                         
            
                
                
                 
              
                   

                              
                  
               
             
                  
             
             
             
           
              
 

                            
               
                    
                 
              
               
                       
                  
                                                  
                 
                  
 

const METRIC_META                                                       = {
  index_: { label: '综合指数', unit: '' },
  completion: { label: '完成率', unit: '%' },
  sitMinutes: { label: '静坐', unit: '分' },
  walkMinutes: { label: '行香', unit: '分' },
  warnings: { label: '警策', unit: '次' },
  interruptions: { label: '中断', unit: '次' },
}

export function trendView(entries                )            {
  const points               = buildTrend(entries)
  const available = hasTrend(points)

  const keys                = [
    'index_', 'completion', 'sitMinutes', 'warnings', 'interruptions',
  ]

  const series                = keys.map((k) => {
    const values = points.map((p) => p[k]          )
    // 完成率转为百分比
    const scaled = k === 'completion' ? values.map((v) => v * 100) : values
    const meta = METRIC_META[k]
    return {
      key: k,
      label: meta.label,
      values: scaled,
      min: scaled.length ? Math.min(...scaled) : 0,
      max: scaled.length ? Math.max(...scaled) : 0,
      unit: k === 'completion' ? '%' : meta.unit,
    }
  })

  const sum = summarizeTrend(points)
  const summary = [
    { label: '记录', value: `${sum.count} 次` },
    { label: '指数区间', value: `${sum.indexMin} – ${sum.indexMax}` },
    { label: '指数均值', value: String(sum.indexAvg) },
    { label: '静坐累计', value: `${sum.sitTotal} 分` },
    { label: '警策累计', value: `${sum.warningsTotal} 次` },
    { label: '中断累计', value: `${sum.interruptionsTotal} 次` },
  ]

  return {
    available,
    hint: available ? '' : '至少需三次记录方见趋势',
    series,
    summary,
    labels: points.map((p) => p.date.slice(5)),
  }
}

// ─────────────────────────────────────────────────────────────
// 迷你走势图（SVG 路径）
// ─────────────────────────────────────────────────────────────

                            
                        
           
                               
              
                   
              
                   
               
                
 

/**
 * 生成迷你走势图。
 *
 * 只有一条线，只看自己。不画基准线、不画平均值——那会诱导比较。
 */
export function sparkline(
  values          ,
  width = 260,
  height = 48,
  pad = 4,
)            {
  if (values.length === 0) {
    return { d: '', xs: [], ys: [], width, height }
  }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const innerW = width - pad * 2
  const innerH = height - pad * 2

  const xs           = []
  const ys           = []
  for (let i = 0; i < values.length; i++) {
    const x = pad + (values.length === 1 ? innerW / 2 : (i * innerW) / (values.length - 1))
    const y = pad + innerH - ((values[i] - min) / span) * innerH
    xs.push(Math.round(x * 10) / 10)
    ys.push(Math.round(y * 10) / 10)
  }

  const d = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x},${ys[i]}`).join(' ')
  return { d, xs, ys, width, height }
}

// ─────────────────────────────────────────────────────────────

function pad(n        )         {
  return String(n).padStart(2, '0')
}
