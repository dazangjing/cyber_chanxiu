import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  ALL_UNITS, LIBRARY_VERSION, getUnit, requireUnit,
  unitsByCategory, searchUnits, resolveVariant, validateLibrary,
} from '../src/units/index.ts'
import { CATEGORY_NAMES } from '../src/types.ts'

describe('单元库', () => {
  test('共 120 个单元', () => {
    assert.equal(ALL_UNITS.length, 120)
  })

  test('六大类数量与设计文档一致', () => {
    const expected = { CLK: 18, BRD: 22, RSE: 26, RIT: 24, COL: 16, LIF: 14 }
    for (const [cat, n] of Object.entries(expected)) {
      assert.equal(
        unitsByCategory(cat as never).length,
        n,
        `${CATEGORY_NAMES[cat as never]} 应为 ${n} 个`,
      )
    }
  })

  test('库自检通过', () => {
    const problems = validateLibrary()
    assert.deepEqual(problems, [], problems.join('\n'))
  })

  test('id 唯一', () => {
    const ids = new Set(ALL_UNITS.map((u) => u.id))
    assert.equal(ids.size, ALL_UNITS.length)
  })

  test('id 遵循 类别.名称 规范', () => {
    for (const u of ALL_UNITS) {
      assert.match(u.id, /^(CLK|BRD|RSE|RIT|COL|LIF)\.[A-Z_]+$/, u.id)
    }
  })

  test('可按 id 查得', () => {
    assert.equal(getUnit('CLK.WOODFISH_TWO')?.name, '木鱼二下')
    assert.equal(getUnit('NOT.EXIST'), undefined)
    assert.throws(() => requireUnit('NOT.EXIST'))
  })

  test('搜索命中名称与标签', () => {
    assert.ok(searchUnits('木鱼').length >= 2)
    assert.ok(searchUnits('香板').length >= 10)
    assert.ok(searchUnits('').length === 120)
  })

  test('每个单元都有角色与时长', () => {
    for (const u of ALL_UNITS) {
      assert.ok(u.roles.length > 0, `${u.id} 无角色`)
      assert.ok(u.duration.nominal >= 0, `${u.id} 负时长`)
    }
  })

  test('变体解析生效', () => {
    const u = requireUnit('CLK.WOODFISH_TWO')
    const monastic = resolveVariant(u, 'monastic')
    const lay = resolveVariant(u, 'lay')
    assert.equal(monastic.duration.nominal, 12)
    assert.equal(lay.duration.nominal, 8)
    assert.equal(lay.signals.start.audio, 'woodfish')
  })

  test('未定义的变体回落到本体', () => {
    const u = requireUnit('LIF.SIT_ZAZEN')
    const r = resolveVariant(u, 'monastic')
    assert.equal(r.duration.nominal, u.duration.nominal)
    assert.equal(r.roles.length, u.roles.length)
  })

  test('每个可压缩单元都有 min 下限', () => {
    for (const u of ALL_UNITS) {
      if (u.compressible) {
        assert.ok(u.duration.min > 0, `${u.id} 可压缩但无 min`)
        assert.ok(u.duration.min <= u.duration.nominal)
      }
    }
  })

  test('起止类单元中，有明确口令或法器信号者不可压缩', () => {
    for (const u of unitsByCategory('RSE')) {
      const hasCue =
        u.signals.start.audio ||
        u.signals.start.utterance ||
        u.signals.end.audio ||
        u.signals.end.utterance ||
        u.roles.some((r) => r.utterance)
      if (hasCue) {
        assert.equal(u.compressible, false, `${u.id} 有明确信号，不应可压缩`)
      }
    }
  })

  test('库版本号存在', () => {
    assert.match(LIBRARY_VERSION, /^\d{4}\.\d{2}$/)
  })
})
