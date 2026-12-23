/**
 * 仪轨标准图（线描 SVG）
 *
 * 依《禅七仪规》所载图示的要点，用线描表达姿态要领——
 * 头、手、足、器的相对位置。不是原书图片的复制品，
 * 只把「怎么站、怎么坐、手在哪、脚在哪」画出来。
 */

export type FigurePose = 'walk' | 'sit' | 'stand' | 'bow' | 'lie' | 'board'

export interface FigureSpec {
  pose: FigurePose
  /** 要点（画在图旁） */
  points: string[]
}

/** 图 id → 姿态与要点 */
export const FIGURES: Record<string, FigureSpec> = {
  'RIT.WALK_CIRCLE': {
    pose: 'walk',
    points: ['头靠衣领', '左手外摆三分', '右手前后甩七分', '相距三块砖'],
  },
  'RIT.WALK_CIRCLE_TWO': {
    pose: 'walk',
    points: ['步随前行', '目不回顾', '两手垂直'],
  },
  'LIF.SIT_ZAZEN': {
    pose: 'sit',
    points: ['盘腿', '两脚齐砖缝', '手垂膝上', '腰不挺不塌'],
  },
  'BRD.JING_CE': {
    pose: 'board',
    points: ['香板左手靠左', '柄朝下垂下', '打过即走'],
  },
  'LIF.REST_YANGXI': {
    pose: 'lie',
    points: ['鞋尖向佛凳', '被单摆枕头', '不拟声响'],
  },
  'LIF.SLEEP': {
    pose: 'lie',
    points: ['卧如弓', '右手枕头', '左手搭膝', '两腿相叠'],
  },
  'RIT.STAND': {
    pose: 'stand',
    points: ['两脚微分', '双手垂放', '目不斜视'],
  },
}

/**
 * 画一幅标准图。
 *
 * 线条用 currentColor，随主题变化；120×160 的竖幅。
 */
export function figureSvg(id: string, cls = ''): string {
  const spec = FIGURES[id]
  if (!spec) return ''
  const body = FIGURE_BODIES[spec.pose]
  return `<svg class="fig ${cls}" viewBox="0 0 120 160" role="img" aria-label="姿态示意">
${body}
</svg>`
}

const FIGURE_BODIES: Record<FigurePose, string> = {
  // 行香：侧身前行，一手在前一手在后
  walk: `    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="52" cy="30" r="8"/>
      <path d="M52 38 L52 74"/>
      <path d="M52 46 L38 58"/>
      <path d="M52 46 L68 52"/>
      <path d="M52 74 L42 104 L40 134"/>
      <path d="M52 74 L62 104 L66 134"/>
      <path d="M40 134 L34 134"/>
      <path d="M66 134 L72 134"/>
    </g>`,
  // 坐香：正面盘坐
  sit: `    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="60" cy="42" r="9"/>
      <path d="M60 51 L60 92"/>
      <path d="M60 60 L42 78"/>
      <path d="M60 60 L78 78"/>
      <path d="M60 92 C42 96 34 108 34 116 L86 116 C86 108 78 96 60 92 Z"/>
      <path d="M42 116 L44 126"/>
      <path d="M78 116 L76 126"/>
      <path d="M34 116 L28 122"/>
      <path d="M86 116 L92 122"/>
    </g>`,
  // 住立：正面站立
  stand: `    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="60" cy="30" r="9"/>
      <path d="M60 39 L60 96"/>
      <path d="M60 52 L48 78"/>
      <path d="M60 52 L72 78"/>
      <path d="M60 96 L50 138"/>
      <path d="M60 96 L70 138"/>
      <path d="M48 78 L46 96"/>
      <path d="M72 78 L74 96"/>
    </g>`,
  // 合掌：住立而双手合于胸前
  bow: `    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="60" cy="30" r="9"/>
      <path d="M60 39 L60 96"/>
      <path d="M60 50 L54 66"/>
      <path d="M60 50 L66 66"/>
      <path d="M54 66 L66 66"/>
      <path d="M60 96 L50 138"/>
      <path d="M60 96 L70 138"/>
    </g>`,
  // 卧：侧卧（吉祥卧）
  lie: `    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="30" cy="58" r="8"/>
      <path d="M38 60 L92 60"/>
      <path d="M40 60 C46 76 66 78 88 72"/>
      <path d="M92 60 C96 74 88 84 74 84"/>
      <path d="M20 66 L36 66"/>
      <path d="M24 72 L36 70"/>
      <path d="M30 50 L42 52"/>
    </g>`,
  // 警策：手持香板
  board: `    <g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="54" cy="30" r="8"/>
      <path d="M54 38 L54 76"/>
      <path d="M54 48 L40 62"/>
      <path d="M54 48 L64 56"/>
      <path d="M64 56 L70 70"/>
      <path d="M70 70 L74 74"/>
      <path d="M54 76 L44 106 L42 134"/>
      <path d="M54 76 L64 106 L68 134"/>
    </g>`,
}

/** 图注要点（画在图旁） */
export function figurePoints(id: string): string[] {
  return FIGURES[id]?.points ?? []
}
