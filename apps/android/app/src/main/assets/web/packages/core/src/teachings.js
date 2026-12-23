/**
 * 开示内容：虚云老和尚与一诚长老的法语
 *
 * 来源：《禅七仪规》八章「虚云老和尚法语」与九章「一诚长老法语」
 * （chantangyigui.md）。
 *
 * 原则（见 README 版权说明）：
 *   - **只索引，不全文转载**。每条给出篇目与首句，供用户回到原书。
 *   - 首句为**原文摘录**（逐字取自 chantangyigui.md），不改字句。
 *   - 不作解释、不作劝导——「说什么」不是「你应该怎么做」。
 */

/**
 * 参考资料的类别
 *
 * - 经文：佛经与经论原文（止观类）
 * - 语录：祖师法语、示语
 * - 境界：禅修境界与宗要（经典所陈的修行境界）
 * - 仪轨：规矩法度（《禅七仪规》本身）
 */
                                                               

/** 类别中文名 */
export const TEACHING_KIND_NAMES                               = {
  sutra: '经文',
  quote: '语录',
  realm: '境界',
  rite: '仪轨',
}

/** 一条参考资料 */
                           
            
           
                            
           
                    
           
               
                
                
                      
                 
 

/** 虚云老和尚 · 禅七开示（初七七节 + 次七七节） */
const XUYUN_SESSIONS                          = [
  ['初七第一日开示', '这里的大和尚（苇舫法师）很慈悲，各位班首师父的办道心切'],
  ['初七第二日开示', '打七这一法是克期取证最好的一法，古来的人根器敏利，对这一法不常表现。'],
  ['初七第三日开示', '光阴快得很，才说打七，又过了三天。'],
  ['初七第四日开示', '七天的辰光已去了四天，诸位都很用功。'],
  ['初七第五日开示', '修行一法，易则容易，难则实难。'],
  ['初七第六日开示', '古人说：“日月如梭，光阴似箭。”'],
  ['初七圆满日开示', '恭喜诸位！七天功德，今日圆满。'],
  ['次七第一日开示', '虚云到常住打扰一切，蒙和尚及各位班首师父特别优待，已深为抱歉。'],
  ['次七第二日开示', '今日是两个七的第二天。'],
  ['次七第三日开示', '今天第二七的三天又过去了。'],
  ['次七第四日开示', '“无上甚深微妙法，百千万劫难遭遇。”'],
  ['次七第五日开示', '深具信心的人，在这堂中当然是努力用功的。'],
  ['次七第六日开示', '这次参加来打七的，以我看起来，初发心的男女们占多数'],
  ['次七第七日开示', '“浮生若梦，幻质非坚'],
]

/** 虚云老和尚 · 参禅要旨六篇 */
const XUYUN_ESSAYS                          = [
  ['参禅的先决条件', '参禅的目的在明心见性，就是要去掉自心的污染，实见自性的面目。'],
  ['用功的人门方法', '用功办道的方法很多。'],
  ['参禅方法', '用功的法门虽多，诸佛祖师皆以参禅为无上妙门。'],
  ['用功两种难易', '用功人有两种难易：（1）初用心的难易；（2）老用心的难易。'],
  ['参禅警语', '心即是佛，佛即是觉。'],
  ['修与不修', '讲修行讲不修行，都是一句空话。'],
]

/** 一诚长老法语五篇 */
const YICHENG_ESSAYS                          = [
  ['丛林之兴', '印度的出家人是乞食为生'],
  ['从「吃茶去」说起', '古来，赵州老人道风高峻，学人都去参拜他。'],
  ['拈花之旨', '禅宗一脉，源自昔日佛在灵山会上花示众，迦叶尊者破颜微笑而来。'],
  ['照顾话头', '祖师禅到了宋朝以后，开始流行参话头。'],
  ['一念不生全体现', '六根才动被云遮。'],
]

/**
 * 经文（止观类经典所引）
 *
 * 只录首句与出处，不转载全文——同开示的版权考量。
 */
const SUTRAS                                  = [
  ['华严经·法会唱经', '《禅七仪规》八　夜巡', '大方广佛华严经，华严海会佛菩萨'],
  ['禅七仪规·夜巡梆', '《禅七仪规》八　夜巡', '若人欲了知，三世一切佛'],
  ['大般若经·禅门', '《禅七仪规》八　初七第一日开示', '世尊说法四十余年，显说密说'],
  ['宗门外传', '《禅七仪规》八　初七第一日开示', '教外别传，不立文字，直下承当之无上法门'],
]

/**
 * 禅修境界（经典所陈的境界名与要义）
 *
 * 这是「境界怎么说」，不是「你应该到哪一层」。
 */
const REALMS                                  = [
  ['不落昏沉不落掉举', '《童蒙止观》　《禅七仪规》八', '不落昏沉，不落掉举'],
  ['照顾话头', '《禅七仪规》八　初七第一日开示', '参者参看义，故凡禅堂都贴着“照顾话头”四字'],
  ['反闻自性', '《禅七仪规》八　初七第一日开示', '以我们一向向外驰求的心回转来反照，才是叫看话头'],
  ['不怕念起只怕觉迟', '《禅七仪规》八', '不怕念起，只怕觉迟'],
  ['妄想自息', '《禅七仪规》八', '妄想来了，由它来，我总不理会它，妄想自然会息'],
  ['回互用功', '《禅七仪规》八　次七第五日开示', '要知道回互用功，要穷源彻底，要事理圆融，要静动无碍'],
  ['一念不生', '《禅七仪规》九　一诚长老法语', '屏息诸缘，一念不生'],
  ['宗门相继', '《禅七仪规》八　初七第一日开示', '此宗相继自摩诃迦叶以至如今，有六七十代了'],
  ['禅风遍天下', '《禅七仪规》八　初七第一日开示', '禅风遍天下，何等昌盛'],
]

/** 全部开示 */
export const TEACHINGS             = [
  ...SUTRAS.map(([title, source, excerpt], i) => ({
    id: `sutra-${i + 1}`,
    author: '经典'         ,
    kind: 'sutra'         ,
    title,
    source,
    excerpt,
  })),
  ...REALMS.map(([title, source, excerpt], i) => ({
    id: `realm-${i + 1}`,
    author: '经典'         ,
    kind: 'realm'         ,
    title,
    source,
    excerpt,
  })),
  ...XUYUN_SESSIONS.map(([title, excerpt], i) => ({
    id: `xuyun-session-${i + 1}`,
    author: '虚云'         ,
    kind: 'quote'         ,
    title,
    source: `《禅七仪规》八　虚云老和尚法语　${title}`,
    excerpt,
  })),
  ...XUYUN_ESSAYS.map(([title, excerpt], i) => ({
    id: `xuyun-essay-${i + 1}`,
    author: '虚云'         ,
    kind: 'quote'         ,
    title,
    source: `《禅七仪规》八　虚云老和尚法语　（二）参禅要旨　${title}`,
    excerpt,
  })),
  ...YICHENG_ESSAYS.map(([title, excerpt], i) => ({
    id: `yicheng-essay-${i + 1}`,
    author: '一诚'         ,
    kind: 'quote'         ,
    title,
    source: `《禅七仪规》九　一诚长老法语　${title}`,
    excerpt,
  })),
]

/**
 * 参考资料分组
 *
 * 按「类别 → 作者/篇集」两层：
 *   经文 / 境界 / 仪轨（经典）
 *   语录（虚云开示、虚云参禅要旨、一诚法语）
 */
export function teachingsByKind()         
                    
               
                                                                     
   {
  const kind = (k              ) => TEACHINGS.filter((t) => t.kind === k)

  return [
    {
      kind: 'sutra',
      title: TEACHING_KIND_NAMES.sutra,
      groups: [{ author: '经典', title: '经文所引', items: kind('sutra') }],
    },
    {
      kind: 'realm',
      title: TEACHING_KIND_NAMES.realm,
      groups: [{ author: '经典', title: '境界名相', items: kind('realm') }],
    },
    {
      kind: 'quote',
      title: TEACHING_KIND_NAMES.quote,
      groups: [
        {
          author: '虚云',
          title: '禅七开示',
          items: TEACHINGS.filter((t) => t.id.startsWith('xuyun-session')),
        },
        {
          author: '虚云',
          title: '参禅要旨',
          items: TEACHINGS.filter((t) => t.id.startsWith('xuyun-essay')),
        },
        {
          author: '一诚',
          title: '法语',
          items: TEACHINGS.filter((t) => t.id.startsWith('yicheng')),
        },
      ],
    },
  ].filter((k) => k.groups.some((g) => g.items.length > 0))
}

/** 按作者分组（旧接口，保留兼容） */
export function teachingsByAuthor()         
                     
               
                   
   {
  return [
    {
      author: '虚云',
      title: '禅七开示',
      items: TEACHINGS.filter((t) => t.id.startsWith('xuyun-session')),
    },
    {
      author: '虚云',
      title: '参禅要旨',
      items: TEACHINGS.filter((t) => t.id.startsWith('xuyun-essay')),
    },
    {
      author: '一诚',
      title: '法语',
      items: TEACHINGS.filter((t) => t.id.startsWith('yicheng')),
    },
  ].filter((g) => g.items.length > 0)
}

/** 按 id 取一条 */
export function teachingOf(id        )                       {
  return TEACHINGS.find((t) => t.id === id)
}
