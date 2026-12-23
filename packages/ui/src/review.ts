/**
 * 点评面板的界面派生
 *
 * 纯函数：把一份点评派生成界面上该显示什么。
 * 与手记面板同一套写法（见 notes.ts），跨端表现一致。
 */
import type {
  CarryOver,
  PracticeSummary,
  ReviewPoint,
  ZenReview,
} from '../../core/src/review.ts'

// ─────────────────────────────────────────────────────────────
// 点评面板
// ─────────────────────────────────────────────────────────────

/** 一段点评在界面上的样子 */
export interface ReviewSectionView {
  /** 段标题 */
  title: string
  /** 这一段的性质说明 */
  note: string
  /** 条目 */
  points: ReviewPoint[]
  /** 一条也没有时的交代 */
  empty: string
}

/** 主答人物 */
export interface ReviewFigureView {
  title: string
  rank: string
  identity: string
}

/** 备选人物 */
export interface ReviewAlternateView {
  id: string
  title: string
  why: string
}

export interface ReviewPanelView {
  /** 主答人物 */
  figure: ReviewFigureView
  /** 路由理由 */
  reason: string
  /** 三段：问题 / 办法 / 好的地方 */
  sections: ReviewSectionView[]
  /** 材料未及 */
  gaps: string[]
  /** 备选人物 */
  alternates: ReviewAlternateView[]
  /** 下次注意 */
  carryOver: string
  /** 命中的主题 */
  topics: string[]
  /** 观测事实 */
  facts: string[]
  /** 导出给阿藏深评的按钮说明 */
  delegationHint: string
}

/**
 * 点评面板的派生。
 *
 * 三段的次序固定：**先说问题，再说办法，再说做得好在哪里**——
 * 问题在前，是因为用户已经知道自己做得好的地方，缺的是诊断。
 */
export function reviewPanel(review: ZenReview): ReviewPanelView {
  return {
    figure: {
      title: review.figureTitle,
      rank: review.figureRank,
      identity: review.figureIdentity,
    },
    reason: review.reason,
    sections: [
      {
        title: '有问题的地方',
        note: '照材料所指，落在这次的实际情形上',
        points: review.issues,
        empty: '这次没有指出问题——材料与记录里都没找到可说的破绽。',
      },
      {
        title: '怎么办',
        note: '能带走的一条在最后',
        points: review.remedies,
        empty: '材料里没有对应的下手处，不硬凑。',
      },
      {
        title: '做得好的地方',
        note: '只认你确实做过的事',
        points: review.merits,
        empty: '这一条没认出来——记录里还没有落到具体动作的善处。',
      },
    ],
    gaps: review.gaps,
    alternates: review.alternates,
    carryOver: review.carryOver,
    topics: review.topics,
    facts: review.facts,
    delegationHint:
      '想听人物亲自开口、追问、圆桌，可把这一条交给装有阿藏的 AI 深评。',
  }
}

/** 观测事实的一行摘要 */
export function factsSummary(facts: string[]): string {
  if (facts.length === 0) return ''
  return facts.join('｜')
}

// ─────────────────────────────────────────────────────────────
// 修学账
// ─────────────────────────────────────────────────────────────

export interface CarryOverView {
  id: string
  /** 哪一天留下的 */
  date: string
  /** 内容 */
  text: string
  /** 是否已了 */
  done: boolean
}

export interface PracticeView {
  /** 写了几篇 */
  reviews: string
  /** 记过几天 */
  days: string
  /** 连续天数 */
  streak: string
  /** 常见主题 */
  topTopics: Array<{ topic: string; count: number }>
  /** 待办 */
  pending: CarryOverView[]
  /** 已了 */
  settled: CarryOverView[]
  /** 一句说明 */
  note: string
}

/**
 * 修学账的派生。
 *
 * 只数自己的事：几篇、几天、连续几天、哪些题目反复出现、还剩什么。
 * 不打分、不排名、不跟谁比。
 */
export function practiceView(summary: PracticeSummary): PracticeView {
  return {
    reviews: `${summary.reviews} 篇`,
    days: `${summary.days} 天`,
    streak: summary.streak > 0 ? `连 ${summary.streak} 天` : '尚未开始',
    topTopics: summary.topTopics,
    pending: summary.pending.map(carryView),
    settled: summary.settled.map(carryView),
    note: '日积月累，功夫渐长——这里只记你自己的事，不与谁比。',
  }
}

function carryView(c: CarryOver): CarryOverView {
  const d = new Date(c.at)
  return {
    id: c.id,
    date: `${d.getMonth() + 1} 月 ${d.getDate()} 日`,
    text: c.text,
    done: c.done,
  }
}
