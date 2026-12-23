/**
 * 禅宗典籍清单
 *
 * 只收录与禅修实践直接相关、且本工程已有出处的典籍。
 * 每条给出篇名、卷次与一句话提要——提要是「说什么」，
 * 不是「你应该怎么做」，不构成指导。
 */

                            
            
           
               
              
                 
              
              
                   
                
 

export const SCRIPTURES              = [
  {
    id: 'zhanxiu-yigui',
    title: '禅七仪规',
    chapter: '一　禅堂规约',
    gist: '禅堂中共同遵守的规矩：钟板、请假、行走、坐香、止静开静。',
    source: 'chantangyigui.md　一',
  },
  {
    id: 'zhanxiu-yigui-2',
    title: '禅七仪规',
    chapter: '二　众职事仪规',
    gist: '班首、维那、监香、悦众各司其职：敲板、报钟、巡寮、监香。',
    source: 'chantangyigui.md　二',
  },
  {
    id: 'zhanxiu-yigui-3',
    title: '禅七仪规',
    chapter: '三　起七前事项',
    gist: '起七前的准备：结界、悬牌、结界、法事、寮规宣布。',
    source: 'chantangyigui.md　三',
  },
  {
    id: 'zhanxiu-yigui-4',
    title: '禅七仪规',
    chapter: '四　起七仪规',
    gist: '起七那日的次第：结 kiss 界、起香、请香、燃香、挂搭。',
    source: 'chantangyigui.md　四',
  },
  {
    id: 'zhanxiu-yigui-5',
    title: '禅七仪规',
    chapter: '五　禅七廿四支香',
    gist: '廿四支香的完整排次与每支香内的次第。',
    source: 'chantangyigui.md　五',
  },
  {
    id: 'zhanxiu-yigui-6',
    title: '禅七仪规',
    chapter: '六　解七仪规',
    gist: '解七的次第：解制、说戒、斋僧、回向。',
    source: 'chantangyigui.md　六',
  },
  {
    id: 'zhanxiu-yigui-7',
    title: '禅七仪规',
    chapter: '七　坐香时间表',
    gist: '坐香的时刻与支数对照：何时起香，何时止静。',
    source: 'chantangyigui.md　七',
  },
  {
    id: 'xuyun-fayu',
    title: '虚云老和尚法语',
    chapter: '法语',
    gist: '虚云禅师的开示短句：关于静坐、行住、参究与放下的因缘。',
    source: 'chantangyigui.md　八',
  },
  {
    id: 'yicheng-fayu',
    title: '一诚长老法语',
    chapter: '法语',
    gist: '一诚长老的开示短句：关于精进、护法与日常用心的开示。',
    source: 'chantangyigui.md　九',
  },
  {
    id: 'zhimeng-zhiguan',
    title: '童蒙止观',
    chapter: '修习止观坐禅法要',
    gist: '天台智顗述：坐禅调身调息调心，「不落昏沉，不落掉举」。',
    source: 'packages/core/src/assessment.ts　DIMENSION_SOURCES',
  },
  {
    id: 'mohe-zhiguan',
    title: '摩诃止观',
    chapter: '观阴晴天',
    gist: '智者大师述：若太松则妄想易起，妄想一起则掉举难伏。',
    source: 'packages/core/src/assessment.ts　DIMENSION_SOURCES',
  },
]

/** 按书名分组（首页用） */
export function scripturesByTitle()                                               {
  const map = new Map                     ()
  for (const s of SCRIPTURES) {
    if (!map.has(s.title)) map.set(s.title, [])
    map.get(s.title) .push(s)
  }
  return [...map.entries()].map(([title, items]) => ({ title, items }))
}
