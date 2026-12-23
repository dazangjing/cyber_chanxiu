import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyTexts, emptyNote, validateNote, normalizeNote, isNoteEmpty,
  noteText, noteLength, ratingLabel, audioMeta, durationLabel,
  attachNote, noteOf, entriesWithAudio, audioOverflow,
  removeAudio, audioUsage, bytesLabel,
  exportNotes, importNotes,
  MAX_TEXT_LENGTH, MAX_AUDIO_BYTES, MAX_AUDIO_COUNT,
} from '../src/notes.ts'
import { NOTE_FIELDS } from '../src/types.ts'
import type { ZenNote } from '../src/types.ts'

function makeNote(over: Partial<ZenNote> = {}): ZenNote {
  return {
    ...emptyNote('s1', 1000),
    ...over,
  }
}

describe('手记 · 模型', () => {
  test('空手记的四类文本皆空', () => {
    const n = emptyNote('s1', 1000)
    assert.equal(n.texts.feeling, '')
    assert.equal(n.texts.confusion, '')
    assert.equal(n.texts.question, '')
    assert.equal(n.texts.experience, '')
    assert.equal(n.selfRating, null)
    assert.equal(n.audio, null)
  })

  test('空手记判定为空', () => {
    assert.equal(isNoteEmpty(emptyNote('s1', 1000)), true)
  })

  test('有任一文字即不为空', () => {
    const n = makeNote({ texts: { ...emptyTexts(), feeling: '略安' } })
    assert.equal(isNoteEmpty(n), false)
  })

  test('仅有自评分不为空', () => {
    assert.equal(isNoteEmpty(makeNote({ selfRating: 3 })), false)
  })

  test('仅有录音不为空', () => {
    const n = makeNote({
      audio: { id: 'a1', durationMs: 1000, mime: 'audio/webm', createdAt: 1, transcript: '', transcriptStatus: 'none', bytes: 100 },
    })
    assert.equal(isNoteEmpty(n), false)
  })
})

describe('手记 · 校验', () => {
  test('正常手记通过', () => {
    assert.deepEqual(validateNote(makeNote()), [])
  })

  test('缺会话 id 报错', () => {
    const p = validateNote(makeNote({ sessionId: '' }))
    assert.ok(p.some((x) => x.includes('会话')))
  })

  test('自评分须为 1~5 整数', () => {
    for (const bad of [0, 6, 3.5, -1]) {
      const p = validateNote(makeNote({ selfRating: bad as never }))
      assert.ok(p.length > 0, `应拒绝 ${bad}`)
    }
  })

  test('自评分 1~5 均通过', () => {
    for (const ok of [1, 2, 3, 4, 5]) {
      assert.deepEqual(validateNote(makeNote({ selfRating: ok as never })), [])
    }
  })

  test('超长文本报错', () => {
    const long = 'x'.repeat(MAX_TEXT_LENGTH + 1)
    const p = validateNote(makeNote({ texts: { ...emptyTexts(), feeling: long } }))
    assert.ok(p.some((x) => x.includes('超过')))
  })

  test('录音超上限报错', () => {
    const p = validateNote(makeNote({
      audio: { id: 'a', durationMs: 1000, mime: 'audio/webm', createdAt: 1, transcript: '', transcriptStatus: 'none', bytes: MAX_AUDIO_BYTES + 1 },
    }))
    assert.ok(p.some((x) => x.includes('录音超过')))
  })

  test('标记已转写但文本为空报错', () => {
    const p = validateNote(makeNote({
      audio: { id: 'a', durationMs: 1000, mime: 'audio/webm', createdAt: 1, transcript: '', transcriptStatus: 'done', bytes: 10 },
    }))
    assert.ok(p.some((x) => x.includes('已转写')))
  })

  test('normalize 裁剪超长文本', () => {
    const long = 'x'.repeat(MAX_TEXT_LENGTH + 100)
    const n = normalizeNote(makeNote({ texts: { ...emptyTexts(), feeling: long } }))
    assert.equal(n.texts.feeling.length, MAX_TEXT_LENGTH)
  })
})

describe('手记 · 文本与长度', () => {
  test('提取四类文本', () => {
    const n = makeNote({
      texts: { feeling: 'A', confusion: '', question: 'B', experience: '' },
    })
    assert.equal(noteText(n), 'A\nB')
  })

  test('含录音转写', () => {
    const n = makeNote({
      texts: { ...emptyTexts(), feeling: 'A' },
      audio: { id: 'a', durationMs: 1000, mime: 'audio/webm', createdAt: 1, transcript: '录音文字', transcriptStatus: 'done', bytes: 10 },
    })
    assert.ok(noteText(n).includes('录音文字'))
  })

  test('长度只计文字不计转写', () => {
    const n = makeNote({
      texts: { ...emptyTexts(), feeling: 'abc' },
      audio: { id: 'a', durationMs: 1000, mime: 'audio/webm', createdAt: 1, transcript: '很长很长', transcriptStatus: 'done', bytes: 10 },
    })
    assert.equal(noteLength(n), 3)
  })
})

describe('手记 · 自评分文案', () => {
  test('五个档位都有说明', () => {
    for (const r of [1, 2, 3, 4, 5] as const) {
      assert.ok(ratingLabel(r).length > 0)
    }
  })

  test('无评分时为空串', () => {
    assert.equal(ratingLabel(null), '')
  })

  test('文案不含评价式的褒贬', () => {
    for (const r of [1, 2, 3, 4, 5] as const) {
      const t = ratingLabel(r)
      assert.ok(!/很差|优秀|垃圾|棒|烂/.test(t), t)
    }
  })
})

describe('手记 · 音频元数据', () => {
  test('构造元数据并取时长', () => {
    const blob = new Blob(['abc'], { type: 'audio/webm' })
    const m = audioMeta('a1', blob, 1500, ' 你好 ', 'done', 1000)
    assert.equal(m.id, 'a1')
    assert.equal(m.mime, 'audio/webm')
    assert.equal(m.transcript, '你好', '应去除首尾空白')
    assert.equal(m.bytes, blob.size)
  })

  test('时长表述', () => {
    assert.equal(durationLabel(5000), '5 秒')
    assert.equal(durationLabel(60000), '1 分')
    assert.equal(durationLabel(90000), '1 分 30 秒')
  })
})

describe('手记 · 与历史关联', () => {
  test('挂上手记', () => {
    const store = { notes: {} }
    const n = makeNote({ texts: { ...emptyTexts(), feeling: 'A' } })
    const next = attachNote(store, n)
    assert.equal(noteOf(next, 's1')?.texts.feeling, 'A')
  })

  test('空手记不挂载', () => {
    const store = { notes: {} }
    const next = attachNote(store, emptyNote('s1', 1000))
    assert.equal(Object.keys(next.notes).length, 0)
  })

  test('不合法手记拒绝挂载', () => {
    const store = { notes: {} }
    assert.throws(() => attachNote(store, makeNote({ selfRating: 9 as never })))
  })

  test('同一会话覆盖而非追加', () => {
    let store = { notes: {} }
    store = attachNote(store, makeNote({ texts: { ...emptyTexts(), feeling: 'A' } }))
    store = attachNote(store, makeNote({ texts: { ...emptyTexts(), feeling: 'B' } }))
    assert.equal(Object.keys(store.notes).length, 1)
    assert.equal(store.notes['s1'].texts.feeling, 'B')
  })
})

describe('手记 · 音频上限', () => {
  function withAudio(n: number) {
    const notes: Record<string, ZenNote> = {}
    for (let i = 0; i < n; i++) {
      notes[`s${i}`] = makeNote({
        sessionId: `s${i}`,
        audio: {
          id: `a${i}`, durationMs: 1000, mime: 'audio/webm',
          createdAt: 1000 + i, transcript: '', transcriptStatus: 'none', bytes: 100,
        },
      })
    }
    return notes
  }

  test('未超上限无溢出', () => {
    assert.equal(audioOverflow(withAudio(3)).length, 0)
  })

  test('超上限列出应清理的 id', () => {
    const overflow = audioOverflow(withAudio(MAX_AUDIO_COUNT + 5))
    assert.equal(overflow.length, 5)
  })

  test('保留最近的那些', () => {
    const notes = withAudio(MAX_AUDIO_COUNT + 2)
    const overflow = audioOverflow(notes)
    // 最新的应被保留
    assert.ok(!overflow.includes(`a${MAX_AUDIO_COUNT + 1}`))
  })

  test('只统计有录音的条目', () => {
    const notes: Record<string, ZenNote> = {
      s1: makeNote({ sessionId: 's1' }),
      s2: makeNote({
        sessionId: 's2',
        audio: { id: 'a', durationMs: 1, mime: 'audio/webm', createdAt: 2, transcript: '', transcriptStatus: 'none', bytes: 1 },
      }),
    }
    assert.equal(entriesWithAudio(notes).length, 1)
  })
})

describe('手记 · 导入导出', () => {
  test('导出后能原样导入', () => {
    const notes = {
      s1: makeNote({ texts: { ...emptyTexts(), feeling: 'A' }, selfRating: 3 }),
    }
    const doc = exportNotes(notes)
    assert.equal(doc.format, 'chanxiu.notes')
    const back = importNotes(JSON.parse(JSON.stringify(doc)))
    assert.equal(back['s1'].texts.feeling, 'A')
    assert.equal(back['s1'].selfRating, 3)
  })

  test('非本格式的导入被忽略', () => {
    assert.deepEqual(importNotes({ format: 'other' }), {})
    assert.deepEqual(importNotes(null), {})
    assert.deepEqual(importNotes('nonsense'), {})
  })

  test('不合法的条目被跳过但其余保留', () => {
    const doc = {
      format: 'chanxiu.notes',
      version: '1.0',
      notes: [
        { sessionId: 'ok', createdAt: 1, texts: { feeling: 'A', confusion: '', question: '', experience: '' }, selfRating: 2, audio: null },
        { sessionId: 'bad', createdAt: 1, texts: { feeling: '', confusion: '', question: '', experience: '' }, selfRating: 99, audio: null },
      ],
    }
    const back = importNotes(doc)
    assert.equal(Object.keys(back).length, 1)
    assert.ok(back['ok'])
  })

  test('导出按时间正序', () => {
    const notes = {
      s2: makeNote({ sessionId: 's2', createdAt: 200 }),
      s1: makeNote({ sessionId: 's1', createdAt: 100 }),
    }
    const doc = exportNotes(notes)
    assert.equal(doc.notes[0].sessionId, 's1')
  })
})

describe('手记 · 字段常量', () => {
  test('四类字段齐备', () => {
    assert.equal(NOTE_FIELDS.length, 4)
    assert.deepEqual([...NOTE_FIELDS], ['feeling', 'confusion', 'question', 'experience'])
  })
})

describe('手记 · 录音清理', () => {
  function mk(s, createdAt, feeling = '') {
    return {
      ...emptyNote(s, 1),
      texts: { ...emptyTexts(), feeling },
      audio: {
        id: `a-${s}`, durationMs: 1000, mime: 'audio/webm',
        createdAt, transcript: '', transcriptStatus: 'none', bytes: 100,
      },
    }
  }

  test('removeAudio 置空音频引用但保留文字', () => {
    const store = {
      s1: mk('s1', 100, '留下的话'),
      s2: mk('s2', 200),
    }
    const next = removeAudio(store, ['a-s1'])
    assert.equal(next.s1.audio, null)
    assert.equal(next.s1.texts.feeling, '留下的话')
    assert.equal(next.s2.audio?.id, 'a-s2', '其它条目的音频不动')
  })

  test('audioUsage 统计条数与字节', () => {
    const store = {
      s1: mk('s1', 100),
      s2: emptyNote('s2', 1),
    }
    const u = audioUsage(store)
    assert.equal(u.count, 1)
    assert.equal(u.bytes, 100)
    assert.equal(u.overflow, 0)
  })

  test('bytesLabel 的人话表述', () => {
    assert.equal(bytesLabel(512), '512 B')
    assert.equal(bytesLabel(2048), '2 KB')
    assert.equal(bytesLabel(5 * 1024 * 1024), '5.0 MB')
  })
})
