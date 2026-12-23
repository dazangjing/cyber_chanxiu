/**
 * 仪轨详情与一日作息的界面派生（纯函数）
 */
                                                                                
import {
  ZEN7_DAY, dailyItems,                    
} from '../../core/src/daily.js'
import { UNIT_FIGURES } from '../../core/src/units/figures.js'

// ─────────────────────────────────────────────────────────────
// 仪轨详情
// ─────────────────────────────────────────────────────────────

                                   
            
              
                  
                 
              
              
             
                
               
                  
                 
                     
                
                       
               
                  
             
                
           
                 
              
                                                                    
                           
                 
 

/** 动作细节默认显示几条 */
export const PREVIEW_STEPS = 2

export function ritualDetailView(
  unit            ,
  categoryNames                        ,
  expanded         ,
)                   {
  const steps = unit.steps ?? []
  const fig = UNIT_FIGURES[unit.id]
  return {
    id: unit.id,
    name: unit.name,
    category: categoryNames[unit.category] ?? unit.category,
    chapter: unit.chapter,
    gist: unit.gist ?? '',
    source: unit.source.book + (unit.source.quote ? `「${unit.source.quote}」` : ''),
    duration: durationLabel(unit.duration.nominal),
    steps,
    preview: expanded ? steps : steps.slice(0, PREVIEW_STEPS),
    hasMore: steps.length > PREVIEW_STEPS,
    figure: fig?.figure ?? '',
    caption: fig?.caption ?? '',
    roles: unit.roles.map((r) => ({
      role: r.role,
      action: r.action,
      utterance: r.utterance,
    })),
    why: unit.why,
  }
}

/** 秒 → 「1 小时 30 分」 */
export function durationLabel(sec        )         {
  const h = Math.floor(sec / 3600)
  const m = Math.round((sec % 3600) / 60)
  if (h === 0) return `${m} 分`
  if (m === 0) return `${h} 小时`
  return `${h} 小时 ${m} 分`
}

// ─────────────────────────────────────────────────────────────
// 一日作息
// ─────────────────────────────────────────────────────────────

                           
            
              
                                                                     
            
                  
             
              
             
                  
           
              
                   
                
 

                            
              
                
                  
              
               
            
                    
 

/** 一日作息的界面派生 */
export function dailyView(day                = ZEN7_DAY)            {
  const rows             = dailyItems(day).map((i) => {
    const scent = day.scents.find((s) => s.id === i.id)
    const task = day.tasks.find((t) => t.id === i.id)
    return {
      id: i.id,
      name: i.name,
      kind: i.kind                    ,
      isScent: Boolean(scent),
      time: `${clock(i.start)} – ${clock(i.start + i.duration)}`,
      duration: durationLabel(i.duration),
      note: i.note,
      detail: scent ? `${scent.circles} 圈 · ${scent.chants} 起字` : (task?.note ?? ''),
    }
  })
  const total = rows.reduce((s, r) => {
    const it = dailyItems(day).find((x) => x.id === r.id) 
    return s + it.duration
  }, 0)
  return {
    name: day.name,
    source: day.source,
    rows,
    total: durationLabel(total),
    scentCount: day.scents.length,
  }
}

/** 秒 → HH:MM */
export function clock(sec        )         {
  const h = Math.floor(sec / 3600) % 24
  const m = Math.floor((sec % 3600) / 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
