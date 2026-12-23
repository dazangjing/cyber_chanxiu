import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildReview, routeFigures, detectTopics, factsFrom,
  buildDelegation, practiceSummary,
  buildReviewMessages, parseModelReview, applyModelReview,
  attachReview, reviewOf, exportReviews, importReviews,
  REVIEW_FIGURES,
} from '../src/review.ts'
import { emptyNote, emptyTexts } from '../src/notes.ts'
import type { ZenNote } from '../src/types.ts'
import type { Assessment } from '../src/types.ts'

function note(over: Partial<ZenNote> = {}): ZenNote {
  return { ...emptyNote('s1', 1000), ...over }
}

function assessment(state: string = '昏'): Assessment {
  return {
    sessionId: 's1',
    at: 1000,
    grade: '中',
    dimensions: [
      {
        key: '不落昏沉',
        label: '不落昏沉',
        state: state as Assessment['dimensions'][number]['state'],
        detail: '警策 6 次，下位 2 次，警策后不移位 1 次。',
        source: '《童蒙止观》',
      },
    ],
    metrics: {
      completion: 1, sitMinutes: 45, walkMinutes: 10,
      warnings: 6, demotions: 2, interruptions: 0, punctuality: 1, index: 70,
    },
  }
}

describe('点评 · 主题识别', () => {
  test('口语能对到术语主题', () => {
    const n = note({ texts: { ...emptyTexts(), confusion: '今天坐的时候老犯困' } })
    const t = detectTopics(n)
    assert.ok(t.has('昏沉'))
  })

  test('心乱静不下来对到掉举', () => {
    const n = note({ texts: { ...emptyTexts(), feeling: '心很乱，静不下来' } })
    const t = detectTopics(n)
    assert.ok(t.has('掉举'))
  })

  test('困惑与问题的权重高于感受', () => {
    const a = detectTopics(note({ texts: { ...emptyTexts(), feeling: '有点犯困' } }))
    const b = detectTopics(note({ texts: { ...emptyTexts(), question: '有点犯困' } }))
    const wa = a.get('昏沉') ?? 0
    const wb = b.get('昏沉') ?? 0
    assert.ok(wb > wa, `问题字段权重应更高：${wb} > ${wa}`)
  })

  test('空白记不命中任何主题', () => {
    assert.equal(detectTopics(note()).size, 0)
  })
})

describe('点评 · 选人', () => {
  test('语料非空', () => {
    assert.ok(REVIEW_FIGURES.length > 0)
  })

  test('有记录时能选出人来', () => {
    const c = routeFigures(note({ texts: { ...emptyTexts(), confusion: '总犯困，坐不住' } }))
    assert.ok(c.length > 0)
  })

  test('候选按分数降序', () => {
    const c = routeFigures(note({ texts: { ...emptyTexts(), confusion: '心乱，走神' } }))
    for (let i = 1; i < c.length; i++) {
      assert.ok(c[i - 1].score >= c[i].score)
    }
  })

  test('每条候选都给出理由', () => {
    const c = routeFigures(note({ texts: { ...emptyTexts(), confusion: '腿麻，姿势不对' } }))
    for (const x of c) assert.ok(x.hits.length > 0)
  })

  test('观测到昏沉时，昏沉相关的语料被拉进来', () => {
    const c = routeFigures(
      note({ texts: { ...emptyTexts(), experience: '坐着坐着就走神' } }),
      assessment('昏'),
    )
    assert.ok(c.length > 0)
  })
})

describe('点评 · 合成', () => {
  test('产出三段：问题、办法、好的地方', () => {
    const r = buildReview(
      note({ texts: { ...emptyTexts(), confusion: '总犯困，走神', feeling: '今天坐了 40 分钟' } }),
      assessment('昏'),
      2000,
    )
    assert.ok(Array.isArray(r.issues))
    assert.ok(Array.isArray(r.remedies))
    assert.ok(Array.isArray(r.merits))
  })

  test('有主答人物与路由理由', () => {
    const r = buildReview(note({ texts: { ...emptyTexts(), question: '静不下来怎么办' } }), undefined, 2000)
    assert.ok(r.figureId.length > 0)
    assert.ok(r.figureTitle.length > 0)
    assert.ok(r.reason.length > 0)
  })

  test('办法条目带可执行动作时，carryOver 取其中一条', () => {
    const r = buildReview(note({ texts: { ...emptyTexts(), confusion: '犯困，走神' } }), undefined, 2000)
    if (r.remedies.some((x) => x.action)) {
      assert.ok(r.carryOver.length > 0)
    }
  })

  test('观测事实随点评一并带出', () => {
    const r = buildReview(note({ texts: { ...emptyTexts(), confusion: '犯困' } }), assessment('昏'), 2000)
    assert.ok(r.facts.length > 0)
    assert.ok(factsFrom(assessment('昏')).length > 0)
  })

  test('材料没覆盖的说法记在「未及」里', () => {
    const r = buildReview(
      note({ texts: { ...emptyTexts(), experience: '办公室工位腰椎间盘突出很严重' } }),
      undefined,
      2000,
    )
    assert.ok(r.gaps.length > 0)
    assert.ok(r.gaps[0].includes('未'))
  })

  test('同一份记录点评两次，结果稳定', () => {
    const n = note({ texts: { ...emptyTexts(), confusion: '困，走神' } })
    const a = buildReview(n, assessment('昏'), 2000)
    const b = buildReview(n, assessment('昏'), 2000)
    assert.equal(a.figureId, b.figureId)
    assert.deepEqual(a.topics, b.topics)
  })
})

describe('点评 · 委托书', () => {
  test('含记录、观测与初选人物', () => {
    const n = note({ texts: { ...emptyTexts(), confusion: '犯困', question: '怎么办' } })
    const r = buildReview(n, assessment('昏'), 2000)
    const d = buildDelegation(n, r, assessment('昏'))
    assert.ok(d.includes('犯困'))
    assert.ok(d.includes('怎么办'))
    assert.ok(d.includes(r.figureTitle))
    assert.ok(d.includes('警策'))
  })
})

describe('点评 · 修学账', () => {
  const r1: import('../src/review.ts').ZenReview = {
    sessionId: 's1', createdAt: Date.parse('2026-12-01T09:00:00'),
    figureId: 'x', figureTitle: '甲', figureRank: '祖师', figureIdentity: '',
    reason: '', issues: [], remedies: [], merits: [], gaps: [],
    alternates: [], carryOver: '坐前先正身', topics: ['昏沉'], facts: [],
  }
  const r2: import('../src/review.ts').ZenReview = {
    ...r1, sessionId: 's2', createdAt: Date.parse('2026-12-02T09:00:00'),
    carryOver: '走神就数息', topics: ['掉举'],
  }
  const r3: import('../src/review.ts').ZenReview = {
    ...r1, sessionId: 's3', createdAt: Date.parse('2026-12-04T09:00:00'),
    carryOver: '', topics: ['昏沉'],
  }

  test('数篇数与天数', () => {
    const s = practiceSummary([r1, r2, r3])
    assert.equal(s.reviews, 3)
    assert.equal(s.days, 3)
  })

  test('连续天数按最近一次往回数', () => {
    const s = practiceSummary([r1, r2, r3])
    assert.equal(s.streak, 1)
  })

  test('连续两天算两天', () => {
    const s = practiceSummary([r1, r2])
    assert.equal(s.streak, 2)
  })

  test('反复出现的主题排在前面', () => {
    const s = practiceSummary([r1, r2, r3])
    assert.equal(s.topTopics[0].topic, '昏沉')
    assert.equal(s.topTopics[0].count, 2)
  })

  test('待办与已了分开', () => {
    const s = practiceSummary([r1, r2, r3], { s1: true })
    assert.equal(s.settled.length, 1)
    assert.equal(s.pending.length, 1)
    assert.equal(s.pending[0].text, '走神就数息')
  })
})

describe('点评 · 存取', () => {
  test('挂载与取出', () => {
    const r = buildReview(note({ texts: { ...emptyTexts(), confusion: '犯困' } }), undefined, 2000)
    const store = attachReview({}, r)
    assert.equal(reviewOf(store, 's1')?.figureId, r.figureId)
  })

  test('导出再导入，条目不丢', () => {
    const r = buildReview(note({ texts: { ...emptyTexts(), confusion: '犯困' } }), undefined, 2000)
    const store = attachReview({}, r)
    const back = importReviews(JSON.parse(JSON.stringify(exportReviews(store))))
    assert.equal(back.s1?.figureId, r.figureId)
  })

  test('导入非法数据不炸', () => {
    assert.deepEqual(importReviews(null), {})
    assert.deepEqual(importReviews({ format: 'x' }), {})
  })
})

describe('点评 · 大模型往返', () => {
  const llmNote = note({
    texts: {
      feeling: '今天坐得住', confusion: '老犯困，也走神',
      question: '腿麻怎么办', experience: '',
    },
  })
  const draft = buildReview(llmNote, undefined, 2000)

  test('请求里带规约、手记与初选人物', () => {
    const msgs = buildReviewMessages({
      note: llmNote,
      draft,
      router: '阿藏的路由规则',
      materials: [{ title: '憨山德清', content: '人物材料全文' }],
    })
    assert.equal(msgs.length, 2)
    assert.equal(msgs[0].role, 'system')
    assert.ok(msgs[0].content.includes('有问题的地方'))
    const user = msgs[1].content
    assert.ok(user.includes('犯困'), '应带上手记')
    assert.ok(user.includes('阿藏的路由规则'), '应带上路由规则')
    assert.ok(user.includes('人物材料全文'), '应带上人物材料')
    assert.ok(user.includes(draft.figureTitle), '应带上初选人物')
  })

  test('不发送手记以外的个人数据', () => {
    const msgs = buildReviewMessages({ note: llmNote, draft })
    const all = msgs.map((m) => m.content).join('')
    assert.ok(!all.includes('apiKey'))
    assert.ok(!all.includes('Bearer'))
  })

  test('模型的回复解析成三段', () => {
    const parsed = parseModelReview([
      '【有问题的地方】',
      '1. 「恐有歇盖之病」　此是药忌，急须撒手（T0475）',
      '2. 第二条毛病',
      '【怎么办】',
      '1. 先调身，次调息',
      '【做得好的地方】',
      '1. 今日能坐满一炷香',
      '【材料未及】',
      '你提到的「某事」，他的材料里没有对应语料',
    ].join('\n'))
    assert.equal(parsed.issues.length, 2)
    assert.equal(parsed.remedies.length, 1)
    assert.equal(parsed.merits.length, 1)
    assert.equal(parsed.gaps.length, 1)
    assert.equal(parsed.issues[0].source, 'T0475')
    assert.equal(parsed.issues[0].quote, '恐有歇盖之病')
  })

  test('「无」不算一条', () => {
    const parsed = parseModelReview('【有问题的地方】\n无\n【怎么办】\n无')
    assert.equal(parsed.issues.length, 0)
    assert.equal(parsed.remedies.length, 0)
  })

  test('解析不出来也不丢内容', () => {
    const parsed = parseModelReview('模型自说自话，没有分段')
    assert.equal(parsed.issues.length, 1)
    assert.ok(parsed.issues[0].gist.includes('自说自话'))
  })

  test('模型的结果替换三段，路由信息保留', () => {
    const parsed = parseModelReview('【有问题的地方】\n模型说的问题\n【怎么办】\n模型说的办法')
    const merged = applyModelReview(draft, parsed, 3000)
    assert.equal(merged.issues[0].gist, '模型说的问题')
    assert.equal(merged.remedies[0].gist, '模型说的办法')
    assert.equal(merged.figureId, draft.figureId)
    assert.equal(merged.reason, draft.reason)
    assert.equal(merged.createdAt, 3000)
  })
})

describe('语料（人物原话索引）', () => {
  test('每位人物三种语气齐全——点评三段不能有整段空掉', () => {
    const thin: string[] = []
    for (const f of REVIEW_FIGURES) {
      const c = { critique: 0, remedy: 0, affirm: 0 }
      for (const s of f.sayings) c[s.tone] = (c[s.tone] ?? 0) + 1
      if (c.critique < 2 || c.remedy < 2 || c.affirm < 2) {
        thin.push(`${f.title}(问${c.critique} 办${c.remedy} 夸${c.affirm})`)
      }
    }
    assert.deepEqual(thin, [], `语料偏薄：${thin.join('、')}`)
  })

  test('每条引文都带标准主题与出处', () => {
    for (const f of REVIEW_FIGURES) {
      for (const s of f.sayings) {
        assert.ok(s.topics && s.topics.length > 0, `${f.title}／${s.topic} 缺标准主题`)
        assert.ok(s.source && s.source.length > 0, `${f.title}／${s.topic} 缺出处`)
        // 禅门「喝」本来就短（「谁缚汝」「我不会佛法」）——短不等于残缺
        assert.ok(s.quote.length >= 3, `${f.title}／${s.topic} 引文过短`)
      }
    }
  })

  test('引文不重复（面板里同一句原话不出现两遍）', () => {
    for (const f of REVIEW_FIGURES) {
      const quotes = f.sayings.map((s) => s.quote)
      const dup = quotes.filter((q, i) => quotes.indexOf(q) !== i)
      assert.deepEqual(dup, [], `${f.title} 有重复引文`)
    }
  })

  test('三位语气：issues / remedies / merits 都非空', () => {
    const r = buildReview(
      note({
        texts: {
          ...emptyTexts(),
          confusion: '最近坐禅老是走神，脑子停不下来，坐着坐着就困了',
          question: '该怎么调？',
          experience: '还是坚持坐了二十分钟',
        },
      }),
      undefined,
      2000,
    )
    assert.ok(r.issues.length > 0, '「有问题的地方」空了')
    assert.ok(r.remedies.length > 0, '「怎么办」空了')
    assert.ok(r.merits.length > 0, '「做得好的地方」空了')
    // 同一段里不出现两条互相包含的引文
    for (const p of r.remedies) {
      for (const q of r.remedies) {
        if (p === q) continue
        assert.ok(!(p.quote ?? '').includes(q.quote ?? '') || p.quote === q.quote, '办法段有重复引文')
      }
    }
  })
})
