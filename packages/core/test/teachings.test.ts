import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  TEACHINGS, teachingOf, teachingsByAuthor, teachingsByKind,
} from '../src/teachings.ts'

const SRC = join(import.meta.dirname, '..', '..', '..', 'chantangyigui.md')
const flat = readFileSync(SRC, 'utf8').replace(/\s+/g, '')

describe('开示 · 索引', () => {
  test('有内容', () => {
    assert.ok(TEACHINGS.length >= 20, `只有 ${TEACHINGS.length} 条`)
  })

  test('每条都有出处与首句', () => {
    for (const t of TEACHINGS) {
      assert.ok(t.title.length > 0, `${t.id} 缺篇名`)
      assert.ok(t.source.length > 0, `${t.id} 缺出处`)
      assert.ok(t.excerpt.length > 4, `${t.id} 首句过短`)
      assert.ok(['sutra', 'quote', 'realm', 'rite'].includes(t.kind), `${t.id} 类别不对`)
    }
  })

  test('首句逐字出自原书（防止编造引文）', () => {
    for (const t of TEACHINGS) {
      const e = t.excerpt.replace(/\s+/g, '')
      assert.ok(flat.includes(e), `${t.title} 的摘句不在原书中：${t.excerpt}`)
    }
  })

  test('只索引不全文转载', () => {
    for (const t of TEACHINGS) {
      const e = t.excerpt.replace(/\s+/g, '')
      assert.ok(e.length < 60, `${t.title} 摘句过长，可能整段转载`)
    }
  })

  test('id 唯一', () => {
    const ids = new Set(TEACHINGS.map((t) => t.id))
    assert.equal(ids.size, TEACHINGS.length)
  })

  test('按作者分组（语录）：虚云与一诚都在', () => {
    const groups = teachingsByAuthor()
    const authors = new Set(groups.map((g) => g.author))
    assert.ok(authors.has('虚云'))
    assert.ok(authors.has('一诚'))
    const total = groups.reduce((s, g) => s + g.items.length, 0)
    assert.equal(total, TEACHINGS.filter((t) => t.kind === 'quote').length, '分组不应漏条')
  })

  test('按类别分组：经文、语录、境界都在', () => {
    const kinds = teachingsByKind()
    const names = kinds.map((k) => k.title)
    assert.ok(names.includes('经文'))
    assert.ok(names.includes('语录'))
    assert.ok(names.includes('境界'))
    // 每条都落在某个类别里
    const grouped = kinds.flatMap((k) => k.groups.flatMap((g) => g.items.map((i) => i.id)))
    assert.equal(grouped.length, TEACHINGS.length, '分类不应漏条')
    assert.equal(new Set(grouped).size, TEACHINGS.length, '分类不应重复')
  })

  test('虚云的禅七开示有十四节（初七七 + 次七七）', () => {
    const sessions = TEACHINGS.filter((t) => t.id.startsWith('xuyun-session'))
    assert.equal(sessions.length, 14)
  })

  test('参禅要旨六篇', () => {
    const essays = TEACHINGS.filter((t) => t.id.startsWith('xuyun-essay'))
    assert.equal(essays.length, 6)
  })

  test('一诚法语五篇', () => {
    const essays = TEACHINGS.filter((t) => t.id.startsWith('yicheng'))
    assert.equal(essays.length, 5)
  })

  test('按 id 取一条', () => {
    const t = TEACHINGS[0]
    assert.equal(teachingOf(t.id)?.id, t.id)
    assert.equal(teachingOf('不存在'), undefined)
  })

  test('摘句是原文，故不套用「劝导词」检查', () => {
    // 摘句逐字来自原书，其中可能本就有「最好」「必须」等词（如「克期取证最好一法」）。
    // 这不是我们的措辞，因此不检查摘句里的用词——
    // 要检查的是「我们写的话」不含劝导，即界面文案与本模块的注释。
    // （注释里提到这些词是为了说明「不这样说」，故剔除注释再查）
    const ours = readFileSync(join(import.meta.dirname, '..', 'src', 'teachings.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
    for (const word of ['你应该', '推荐', '务必']) {
      assert.ok(!ours.includes(word), `模块自身文案含劝导词「${word}」`)
    }
  })
})
