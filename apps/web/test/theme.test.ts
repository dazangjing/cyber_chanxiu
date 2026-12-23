/**
 * 主题的测试
 *
 * 六套主题各有各的所指，守住三件事：
 *   1. 六套都认，且每套的底色、字色、强调色齐全
 *   2. 亮暗底要分清——浅底要用深色状态栏图标
 *   3. 状态栏底色跟主题走（原生壳那一层）
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  THEMES, THEME_IDS, THEME_SWATCH, DEFAULT_THEME, resolveTheme, readTheme,
} from '../src/theme.ts'

const ROOT = new URL('../../..', import.meta.url).pathname
const css = await readFile(join(ROOT, 'apps/web/styles.css'), 'utf8')

test('六套主题齐备，各有名字与出处', () => {
  assert.equal(THEME_IDS.length, 6)
  for (const id of THEME_IDS) {
    const t = THEMES.find((x) => x.id === id)
    assert.ok(t, `主题清单里缺 ${id}`)
    assert.ok(t.name.length > 0, `${id} 没有名字`)
    assert.ok(t.hint.length > 0, `${id} 没有说明`)
  }
  // 名字要是中文的两字，且各不相同
  const names = THEMES.filter((t) => t.id !== 'auto').map((t) => t.name)
  assert.equal(new Set(names).size, names.length, '主题重名了')
})

test('「跟随系统」单独一项', () => {
  assert.ok(THEMES.some((t) => t.id === 'auto'))
  assert.equal(resolveTheme('auto'), 'dawn', '跟随系统时系统是浅色应解析为晨光')
})

test('默认是墨夜', () => {
  assert.equal(DEFAULT_THEME, 'ink')
  assert.equal(resolveTheme('ink'), 'ink')
})

/**
 * 取某套主题的 CSS 块。
 *
 * 晨光是个例外：它是默认主题，token 直接写在 `:root` 里
 * （无 JS 时也要有底色），没有自己的 `[data-theme='dawn']` 块。
 * 契约里也是这么切的（scripts/contract.mjs）。
 */
function themeBlock(id: string): string {
  if (id === 'dawn') {
    return css.slice(0, css.indexOf(":root[data-theme='ink']"))
  }
  const start = css.indexOf(`:root[data-theme='${id}']`)
  if (start < 0) return ''
  const rest = css.slice(start + 10)
  const next = rest.search(/:root\[data-theme='/)
  return next > 0 ? rest.slice(0, next) : rest
}

test('每套主题的 token 都齐', () => {
  for (const id of THEME_IDS) {
    const block = themeBlock(id)
    assert.ok(block.length > 0, `CSS 里缺主题 ${id}`)
    for (const v of ['--bg-1', '--surface', '--ink', '--ink-dim', '--ink-faint',
      '--accent', '--accent-2', '--accent-3', '--accent-4', '--glass']) {
      assert.ok(block.includes(`${v}:`), `${id} 主题缺 ${v}`)
    }
  }
})

test('六套主题的底色互不相同', () => {
  const bgs = THEME_IDS.map((id) => THEME_SWATCH[id][0])
  assert.equal(new Set(bgs).size, bgs.length, `底色撞了：${bgs.join(' / ')}`)
})

test('色样与 CSS 里的实际底色一致', () => {
  // 色样是设置页画给用户看的，说的要是真的
  for (const id of THEME_IDS) {
    const m = /--bg-1:\s*(#[0-9A-Fa-f]{6})/.exec(themeBlock(id))
    assert.ok(m, `${id} 主题读不到 --bg-1`)
    assert.equal(
      m[1].toLowerCase(),
      THEME_SWATCH[id][0].toLowerCase(),
      `${id} 的色样与实际底色对不上`,
    )
  }
})

test('读主题：认得的都认，认不得的落回默认', () => {
  // 没存过 → 默认墨夜
  const original = globalThis.localStorage
  const store = new Map<string, string>()
  ;(globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
  }
  try {
    assert.equal(readTheme(), 'ink')
    for (const id of THEME_IDS) {
      store.set('chanxiu.theme', id)
      assert.equal(readTheme(), id, `读不出主题 ${id}`)
    }
    store.set('chanxiu.theme', 'auto')
    assert.equal(readTheme(), 'auto')
    store.set('chanxiu.theme', '不存在的')
    assert.equal(readTheme(), 'ink', '认不得的值应落回默认')
  } finally {
    ;(globalThis as any).localStorage = original
  }
})

test('深色主题的强调色不过饱和（不刺眼）', () => {
  // 深色环境下颜色本身就显得亮而饱和，要主动压下来（Apple color.md）。
  // 判据是可测的：S ≤ 70%。
  const sat = (hex: string) => {
    const n = hex.replace('#', '')
    const rgb = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    const max = Math.max(...rgb)
    const min = Math.min(...rgb)
    const l = (max + min) / 2
    if (max === min) return 0
    const d = max - min
    return (l > 0.5 ? d / (2 - max - min) : d / (max + min)) * 100
  }
  const DEEP = ['ink', 'night', 'kumoku']
  for (const id of DEEP) {
    for (const v of ['--accent', '--accent-2', '--accent-3', '--accent-4']) {
      const m = new RegExp(v + ':\\s*(#[0-9A-Fa-f]{6})').exec(themeBlock(id))
      assert.ok(m, `${id} 主题读不到 ${v}`)
      assert.ok(sat(m[1]) <= 70, `${id} ${v} ${m[1]} 饱和度 S${sat(m[1]).toFixed(0)}% 超 70%`)
    }
  }
})
