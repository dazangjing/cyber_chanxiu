import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  capabilityNotice, noteFields, ratingOptions, recorderView,
  noteDetail, canSave, saveHint, storageView, recordingConsent, RECORDING_NOTICE,
} from '../src/notes.ts'
import { emptyNote, emptyTexts } from '../../core/src/notes.ts'
import type { ZenNote } from '../../core/src/types.ts'

function note(over: Partial<ZenNote> = {}): ZenNote {
  return { ...emptyNote('s1', 1000), ...over }
}

describe('手记界面 · 能力提示', () => {
  test('都能做时不提示', () => {
    assert.equal(capabilityNotice(true, true).message, null)
  })

  test('不能录音时说明可改用文字', () => {
    const n = capabilityNotice(false, true)
    assert.ok(n.message)
    assert.ok(n.message.includes('文字'))
  })

  test('能录不能转写时说明录音照常保存', () => {
    const n = capabilityNotice(true, false)
    assert.ok(n.message)
    assert.ok(n.message.includes('录音'))
  })

  test('提示不含技术术语', () => {
    for (const [r, t] of [[false, false], [false, true], [true, false]] as const) {
      const m = capabilityNotice(r, t).message ?? ''
      assert.ok(!/MediaRecorder|SpeechRecognition|API|Error/i.test(m), m)
    }
  })
})

describe('手记界面 · 字段', () => {
  test('四个字段各带标签与占位', () => {
    const fs = noteFields(note())
    assert.equal(fs.length, 4)
    for (const f of fs) {
      assert.ok(f.label.length > 0)
      assert.ok(f.placeholder.length > 0)
    }
  })

  test('回填已有内容', () => {
    const fs = noteFields(note({ texts: { ...emptyTexts(), feeling: '略安' } }))
    assert.equal(fs.find((f) => f.key === 'feeling')?.value, '略安')
  })

  test('带字数', () => {
    const fs = noteFields(note({ texts: { ...emptyTexts(), feeling: 'abc' } }))
    assert.equal(fs.find((f) => f.key === 'feeling')?.length, 3)
  })
})

describe('手记界面 · 自评分', () => {
  test('五个选项', () => {
    const opts = ratingOptions(null)
    assert.equal(opts.length, 5)
    assert.deepEqual(opts.map((o) => o.value), [1, 2, 3, 4, 5])
  })

  test('标出当前选中项', () => {
    const opts = ratingOptions(3)
    assert.equal(opts.filter((o) => o.selected).length, 1)
    assert.equal(opts.find((o) => o.selected)?.value, 3)
  })
})

describe('手记界面 · 录音状态', () => {
  test('空闲态', () => {
    const v = recorderView('idle', 0, '', null)
    assert.equal(v.state, 'idle')
    assert.equal(v.audio, null)
    assert.equal(v.transcriptNote, null)
  })

  test('录音中显示时长', () => {
    const v = recorderView('recording', 65000, '', null)
    assert.equal(v.elapsedLabel, '1 分 5 秒')
  })

  test('显示实时转写', () => {
    const v = recorderView('transcribing', 1000, '正在说', null)
    assert.equal(v.partial, '正在说')
  })

  test('转写失败时标注未转写', () => {
    const v = recorderView('done', 1000, '', {
      id: 'a', durationMs: 1000, mime: 'audio/webm', createdAt: 1,
      transcript: '', transcriptStatus: 'failed', bytes: 10,
    })
    assert.equal(v.transcriptNote, '未转写')
  })

  test('转写成功不提示', () => {
    const v = recorderView('done', 1000, '', {
      id: 'a', durationMs: 1000, mime: 'audio/webm', createdAt: 1,
      transcript: '你好', transcriptStatus: 'done', bytes: 10,
    })
    assert.equal(v.transcriptNote, null)
  })
})

describe('手记界面 · 自述与观测并列', () => {
  const dims = [{ label: '不落昏沉', state: '安', detail: '静坐 30 分钟' }]

  test('无手记时只给系统观测', () => {
    const d = noteDetail(undefined, '上', '六相多安', dims)
    assert.equal(d.self, null)
    assert.equal(d.system.grade, '上')
    assert.equal(d.system.dimensions.length, 1)
  })

  test('有手记时两者并列', () => {
    const n = note({ texts: { ...emptyTexts(), feeling: '今日颇安' }, selfRating: 4 })
    const d = noteDetail(n, '上', '六相多安', dims)
    assert.ok(d.self)
    assert.equal(d.self!.title, '自己的话')
    assert.equal(d.system.title, '系统观测')
  })

  test('两节性质说明不同', () => {
    const n = note({ texts: { ...emptyTexts(), feeling: 'A' } })
    const d = noteDetail(n, '上', 'x', dims)
    assert.notEqual(d.self!.note, d.system.note)
    assert.ok(d.self!.note.includes('记录'))
    assert.ok(d.system.note.includes('仪轨数据'))
  })

  test('不合成总分', () => {
    const n = note({ texts: { ...emptyTexts(), feeling: 'A' }, selfRating: 5 })
    const d = noteDetail(n, '下', 'x', dims)
    // 两节各自独立，没有第三个数
    assert.equal(Object.keys(d).length, 2)
    assert.ok(!('total' in d.self!))
  })

  test('空字段不显示', () => {
    const n = note({ texts: { ...emptyTexts(), feeling: 'A' } })
    const d = noteDetail(n, '上', 'x', dims)
    assert.equal(d.self!.fields.length, 1)
    assert.equal(d.self!.fields[0].label, '感受')
  })

  test('自评分与录音都进自述节', () => {
    const n = note({
      texts: { ...emptyTexts(), feeling: 'A' },
      selfRating: 3,
      audio: { id: 'a', durationMs: 3000, mime: 'audio/webm', createdAt: 1, transcript: '说的话', transcriptStatus: 'done', bytes: 10 },
    })
    const d = noteDetail(n, '上', 'x', dims)
    assert.ok(d.self!.rating)
    assert.equal(d.self!.rating!.value, 3)
    assert.ok(d.self!.audio)
    assert.equal(d.self!.audio!.hasTranscript, true)
    assert.equal(d.self!.audio!.transcriptLabel, '说的话')
  })
})

describe('手记界面 · 保存条件', () => {
  test('空手记不可保存', () => {
    assert.equal(canSave(emptyNote('s1', 1)), false)
    assert.ok(saveHint(emptyNote('s1', 1)))
  })

  test('有内容可保存', () => {
    const n = note({ texts: { ...emptyTexts(), feeling: 'A' } })
    assert.equal(canSave(n), true)
    assert.equal(saveHint(n), null)
  })

  test('仅自评分也可保存', () => {
    const n = note({ selfRating: 2 })
    assert.equal(canSave(n), true)
  })
})

describe('手记界面 · 录音存储与同意', () => {
  function mk(s, createdAt) {
    return {
      ...emptyNote(s, 1),
      audio: { id: `a-${s}`, durationMs: 1000, mime: 'audio/webm', createdAt, transcript: '', transcriptStatus: 'none', bytes: 100 },
    }
  }

  test('未超上限不提示', () => {
    const v = storageView({ s1: mk('s1', 1) }, 20)
    assert.equal(v.overLimit, false)
    assert.equal(v.notice, null)
    assert.equal(v.removable.length, 0)
  })

  test('超上限列出最旧的并可清理', () => {
    const notes = { s1: mk('s1', 1000), s2: mk('s2', 2000) }
    const v = storageView(notes, 1)
    assert.equal(v.overLimit, true)
    assert.equal(v.overflow, 1)
    assert.equal(v.removable.length, 1)
    assert.equal(v.removable[0].audioId, 'a-s1', '最旧的排前')
    assert.ok(v.notice && v.notice.includes('清理'))
  })

  test('recordingConsent 首次需提示、同意后不再提示', () => {
    assert.equal(recordingConsent(false).needsNotice, true)
    assert.equal(recordingConsent(true).needsNotice, false)
    assert.ok(RECORDING_NOTICE.includes('不上传'))
  })
})
