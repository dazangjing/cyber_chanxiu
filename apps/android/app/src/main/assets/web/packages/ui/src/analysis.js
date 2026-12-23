/**
 * 分析视图：对历史与手记的纯汇总。
 * 只陈述计数与均值，不下评价、不作比较（同 ADR-006 的静默原则）。
 */
             
                                                           
                                
import { RATING_LABELS, isNoteEmpty } from '../../core/src/notes.js'

const DIM_STATES                   = ['安', '略', '昏', '缺', '乱']
const GRADES          = ['上', '中', '下', '未']

/** 维度状态列（渲染表头用） */
export const ANALYSIS_DIM_STATES = DIM_STATES

                                       
               
               
 

                                     
              
               
 

                                      
                    
               
               
 

                                         
             
               
                                                 
 

                               
                             
                    
              
                                  
                              
                                
                                      
                 
                    
 

export function analysisView(
  entries                ,
  notes                         ,
)               {
  const list = [...entries].sort((a, b) => a.startedAt - b.startedAt)
  const available = list.length >= 3

  const totalMinutes = list.reduce((s, e) => s + e.minutes, 0)
  const avgMinutes = list.length
    ? Math.round(totalMinutes / list.length)
    : 0
  const avgCompletion = list.length
    ? Math.round(
        (list.reduce((s, e) => s + e.assessment.metrics.completion, 0) / list.length) * 100,
      )
    : 0

  const overview                         = [
    { label: '回次', value: `${list.length} 回` },
    { label: '累计', value: `${totalMinutes} 分` },
    { label: '单次平均', value: `${avgMinutes} 分` },
    { label: '平均完成率', value: `${avgCompletion}%` },
  ]

  const grades                       = GRADES.map((g) => ({
    grade: g,
    count: list.filter((e) => e.assessment.grade === g).length,
  }))

  const noteList = Object.values(notes).filter((n) => !isNoteEmpty(n))
  const ratings                        = ([1, 2, 3, 4, 5]                ).map((r) => ({
    rating: r,
    label: RATING_LABELS[r].replace(/^\s*[一二三四五]\s*/, ''),
    count: noteList.filter((n) => n.selfRating === r).length,
  }))

  // 维度按首次出现顺序聚合各状态计数
  const dimOrder                                        = []
  const dimCounts = new Map                                                 ()
  for (const e of list) {
    for (const d of e.assessment.dimensions) {
      if (!dimCounts.has(d.key)) {
        dimOrder.push({ key: d.key, label: d.label })
        dimCounts.set(d.key, {})
      }
      const c = dimCounts.get(d.key) 
      c[d.state] = (c[d.state] ?? 0) + 1
    }
  }
  const dimensions                           = dimOrder.map((d) => ({
    key: d.key,
    label: d.label,
    counts: dimCounts.get(d.key) ?? {},
  }))

  return {
    available,
    hint: available ? '' : '至少需三次记录方见全貌',
    overview,
    grades,
    ratings,
    dimensions,
    notesCount: noteList.length,
  }
}
