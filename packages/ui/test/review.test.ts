import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { reviewPanel, practiceView, factsSummary } from '../src/review.ts'
import type { ZenReview } from '../../core/src/review.ts'
import type { PracticeSummary } from '../../core/src/review.ts'

function review(over: Partial<ZenReview> = {}): ZenReview {
  return {
    sessionId: 's1',
    createdAt: 1000,
    figureId: 'hanshan',
    figureTitle: '憨山',
    figureRank: '祖师',
    figureIdentity: '明末中兴之师',
    reason: '你提到犯困，憨山的调身调息正对这一路。',
    issues: [{ fact: '静坐 45 分，警策 6 次', gist: '昏沉的痕迹在数据里', quote: '原话', source: 'T2001' }],
    remedies: [{ gist: '先正身调息', action: '坐前把呼吸调到腹式起伏', quote: '原话二', source: 'T2002' }],
    merits: [{ fact: '你写：今天坐了 40 分钟', gist: '这一条你做到了' }],
    gaps: ['你提到的「某事」，本库材料里没有对得上的语料，这里不下断语。'],
    alternates: [{ id: 'yuanwu', title: '圆悟', why: '手记提到「走神」' }],
    carryOver: '坐前把呼吸调到腹式起伏',
    topics: ['昏沉'],
    facts: ['不落昏沉·昏　警策 6 次'],
    ...over,
  }
}

describe('点评界面 · 面板派生', () => {
  test('三段次序：问题、办法、好的地方', () => {
    const v = reviewPanel(review())
    assert.deepEqual(v.sections.map((s) => s.title), ['有问题的地方', '怎么办', '做得好的地方'])
  })

  test('主答人物与路由理由带出', () => {
    const v = reviewPanel(review())
    assert.equal(v.figure.title, '憨山')
    assert.ok(v.reason.includes('犯困'))
  })

  test('一段没有条目时给交代，不留空白', () => {
    const v = reviewPanel(review({ issues: [] }))
    assert.equal(v.sections[0].points.length, 0)
    assert.ok(v.sections[0].empty.length > 0)
  })

  test('材料未及单独列出', () => {
    const v = reviewPanel(review())
    assert.equal(v.gaps.length, 1)
  })

  test('备选人物带理由', () => {
    const v = reviewPanel(review())
    assert.equal(v.alternates[0].title, '圆悟')
    assert.ok(v.alternates[0].why.length > 0)
  })

  test('下次注意带出', () => {
    const v = reviewPanel(review())
    assert.ok(v.carryOver.length > 0)
  })

  test('观测事实可合成一行摘要', () => {
    assert.ok(factsSummary(['一', '二']).includes('一'))
    assert.equal(factsSummary([]), '')
  })
})

describe('点评界面 · 修学账', () => {
  const summary: PracticeSummary = {
    reviews: 5,
    days: 4,
    streak: 3,
    topTopics: [{ topic: '昏沉', count: 3 }],
    pending: [{ id: 's1', at: 1000, text: '坐前调息', done: false }],
    settled: [{ id: 's2', at: 2000, text: '数息', done: true }],
  }

  test('篇数与天数分开陈述', () => {
    const v = practiceView(summary)
    assert.equal(v.reviews, '5 篇')
    assert.equal(v.days, '4 天')
  })

  test('连续天数有一句人话', () => {
    assert.equal(practiceView(summary).streak, '连 3 天')
  })

  test('没有记录时不吹连续', () => {
    const v = practiceView({ ...summary, streak: 0 })
    assert.equal(v.streak, '尚未开始')
  })

  test('待办与已了都带日期', () => {
    const v = practiceView(summary)
    assert.equal(v.pending.length, 1)
    assert.equal(v.settled.length, 1)
    assert.ok(v.pending[0].date.includes('月'))
  })

  test('只记自己，不与谁比', () => {
    assert.ok(practiceView(summary).note.includes('不与谁比'))
  })
})
