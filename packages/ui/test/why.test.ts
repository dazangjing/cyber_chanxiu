/**
 * 仪轨释义的测试
 *
 * 守三件事：
 *   1. 每个仪轨单元都有「为何如此」
 *   2. 依据等级合法，且标为「原书自陈」的必带引文
 *   3. 步骤释义的索引对得上 steps.ts 的顺序（错位是最容易出的错）
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALL_UNITS } from '../../../packages/core/src/index.ts'
import { UNIT_STEPS } from '../../../packages/core/src/units/steps.ts'
import { STEP_WHY } from '../../../packages/core/src/units/steps-why.ts'
import { UNIT_WHY } from '../../../packages/core/src/units/why.ts'

test('每个仪轨单元都有「为何如此」', () => {
  const missing = ALL_UNITS.filter((u) => !u.why || !u.why.why.trim() || !u.why.effect.trim())
  assert.deepEqual(
    missing.map((u) => u.id),
    [],
    '这些单元没有释义：漏一个就是一个动作没讲清',
  )
})

test('单元的 why 已挂到 unit.why 上', () => {
  const u = ALL_UNITS.find((x) => x.id === 'RIT.WALK_CIRCLE')
  assert.ok(u)
  assert.ok(u.why, '走圈子没有释义')
  assert.equal(u.why.basis, 'text')
  assert.ok(u.why.why.length > 0)
  assert.ok(u.why.effect.length > 0)
})

test('依据等级合法，且「原书自陈」必带引文', () => {
  for (const u of ALL_UNITS) {
    const b = u.why?.basis
    assert.ok(b === 'text' || b === 'tradition' || b === 'app', `${u.id} 的 basis 非法：${b}`)
    if (b === 'text') {
      assert.ok(u.why?.quote?.trim(), `${u.id} 标为「原书自陈」却没有引文`)
    } else {
      assert.equal(u.why?.quote, undefined, `${u.id} 不是「原书自陈」却带了引文`)
    }
  }
})

test('三类依据都有——不能全是自己说的话', () => {
  const kinds = new Set(ALL_UNITS.map((u) => u.why?.basis))
  assert.ok(kinds.has('text'), '没有一条「原书自陈」')
  assert.ok(kinds.has('tradition'), '没有一条「禅门通说」')
  assert.ok(kinds.has('app'), '没有一条「今用解读」')
})

test('UNIT_WHY 覆盖全部单元，没有多余的条目', () => {
  const ids = new Set(ALL_UNITS.map((u) => u.id))
  for (const id of Object.keys(UNIT_WHY)) {
    assert.ok(ids.has(id), `${id} 不在单元表里`)
  }
  assert.equal(Object.keys(UNIT_WHY).length, ALL_UNITS.length)
})

test('步骤释义的条数与 steps.ts 一致', () => {
  for (const [id, whys] of Object.entries(STEP_WHY)) {
    const steps = UNIT_STEPS[id]
    assert.ok(steps, `steps.ts 里没有 ${id}`)
    assert.equal(
      whys.length,
      steps.length,
      `${id}：步骤 ${steps.length} 条，释义 ${whys.length} 条——索引对不上`,
    )
  }
})

test('每条有 steps 的单元，步骤都挂了释义', () => {
  const withSteps = ALL_UNITS.filter((u) => u.steps && u.steps.length)
  for (const u of withSteps) {
    assert.ok(u.steps!.every((s) => s.why), `${u.id} 有步骤没挂释义`)
  }
})
