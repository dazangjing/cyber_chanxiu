#!/usr/bin/env node
/**
 * 新主题的配色求解与校验
 *
 * 三套新主题各有出处：
 *   黄檗 huangbo —— 黄檗宗（临济正宗）。土黄的寺院墙与老柏，暖而亮。
 *   汝窑 ruyao   —— 宋代汝窑天青釉。「雨过天青云破处」，冷而柔。
 *   枯木 kumoku  —— 枯山水与枯木禅。枯枝与苔石，几乎无彩，中而暗。
 *
 * 规则（同现有三套）：
 *   - 一个颜色一个意思：朱丹/靛青/藤黄/石绿的**色相不变**，
 *     只随底色深浅调明度与饱和（Apple color.md：语义色随外观变化）。
 *   - 文字对底 ≥ 4.5:1；强调色对底 ≥ 4.5:1（比现有更严，亮底要更实）。
 *   - 深色主题的强调色饱和度 ≤ 70%（墨夜那条规矩，新主题同样适用）。
 *
 * 用法：node scripts/theme-design.mjs
 */
function lum(hex) {
  const n = hex.replace('#', '')
  const c = [0, 2, 4].map((i) => {
    const v = parseInt(n.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b)
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]
  return (hi + 0.05) / (lo + 0.05)
}
function hsl(hex) {
  const n = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0))
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
  }
  return [h, s * 100, l * 100]
}
function hex2hsl(h, s, l) {
  s /= 100; l /= 100
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const to = (v) => Math.round(v * 255).toString(16).padStart(2, '0')
  return '#' + to(f(0)) + to(f(8)) + to(f(4))
}

/**
 * 在给定色相与饱和度下，搜一个明度使对比度落在 [min,max]
 *
 * `dir` 决定搜的方向：
 *   'down' 往暗处找（文字、强调色）
 *   'up'   往亮处找（亮底主题的「面」——Apple elevated 要比 base 亮）
 */
function solve(bg, h, s, min, max, dir = 'down') {
  const range = dir === 'up'
    ? [...Array(187)].map((_, i) => 4 + i * 0.5)
    : [...Array(187)].map((_, i) => 97 - i * 0.5)
  for (const l of range) {
    const hex = hex2hsl(h, s, l)
    const r = ratio(hex, bg)
    if (r >= min && r <= max) return { hex, r, l }
  }
  return null
}

/** 深色主题：给定色相饱和区间，取一个「不刺眼」的明度 */
function solveDark(bg, h, sMin, sMax, target) {
  for (let s = sMin; s <= sMax; s += 1) {
    for (let l = 30; l <= 80; l += 0.5) {
      const hex = hex2hsl(h, s, l)
      const r = ratio(hex, bg)
      if (Math.abs(r - target) < 0.12) return { hex, r, s, l }
    }
  }
  return null
}

// ── 三套新主题 ─────────────────────────────────────────

/** 黄檗：土黄底，暖而亮 */
const HUANGBO_BG = '#F5EFE1'
const huangbo = {
  name: '黄檗',
  bg: HUANGBO_BG,
  surface: solve(HUANGBO_BG, 44, 30, 1.10, 1.24, 'up')?.hex,
  ink: solve(HUANGBO_BG, 28, 30, 11, 15)?.hex,
  dim: solve(HUANGBO_BG, 30, 18, 6.5, 8.5)?.hex,
  faint: solve(HUANGBO_BG, 32, 12, 4.6, 5.6)?.hex,
  accent: solve(HUANGBO_BG, 6, 72, 4.6, 5.6)?.hex,
  accent2: solve(HUANGBO_BG, 222, 62, 4.8, 6.0)?.hex,
  accent3: solve(HUANGBO_BG, 40, 76, 4.8, 6.0)?.hex,
  accent4: solve(HUANGBO_BG, 168, 62, 4.6, 5.8)?.hex,
}

/** 汝窑：天青底，冷而柔 */
const RUYAO_BG = '#E9F0EE'
const ruyao = {
  name: '汝窑',
  bg: RUYAO_BG,
  surface: solve(RUYAO_BG, 168, 22, 1.10, 1.24, 'up')?.hex,
  ink: solve(RUYAO_BG, 195, 30, 11, 15)?.hex,
  dim: solve(RUYAO_BG, 198, 16, 6.5, 8.5)?.hex,
  faint: solve(RUYAO_BG, 200, 11, 4.6, 5.6)?.hex,
  accent: solve(RUYAO_BG, 6, 72, 4.6, 5.6)?.hex,
  accent2: solve(RUYAO_BG, 222, 62, 4.8, 6.0)?.hex,
  accent3: solve(RUYAO_BG, 40, 76, 4.8, 6.0)?.hex,
  accent4: solve(RUYAO_BG, 168, 62, 4.6, 5.8)?.hex,
}

/** 枯木：枯枝灰，中而暗 */
const KUMOKU_BG = '#1A1A17'
const kumoku = {
  name: '枯木',
  bg: KUMOKU_BG,
  surface: solve(KUMOKU_BG, 60, 8, 1.14, 1.28, 'up')?.hex,
  ink: solve(KUMOKU_BG, 50, 14, 12, 15)?.hex,
  dim: solve(KUMOKU_BG, 55, 10, 7, 9)?.hex,
  faint: solve(KUMOKU_BG, 60, 8, 4.6, 5.6)?.hex,
  accent: solveDark(KUMOKU_BG, 6, 58, 66, 5.4),
  accent2: solveDark(KUMOKU_BG, 220, 40, 48, 5.6),
  accent3: solveDark(KUMOKU_BG, 40, 46, 54, 6.6),
  accent4: solveDark(KUMOKU_BG, 150, 30, 38, 5.4),
}

for (const t of [huangbo, ruyao, kumoku]) {
  console.log(`\n=== ${t.name} ===`)
  const rows = []
  for (const k of ['surface', 'ink', 'dim', 'faint', 'accent', 'accent2', 'accent3', 'accent4']) {
    const v = t[k]
    if (!v) { console.log(`  ${k}: 无解`); continue }
    const hex = typeof v === 'string' ? v : v.hex
    const r = ratio(hex, t.bg)
    const [h, s, l] = hsl(hex)
    const satOk = s <= 70 || ['accent', 'accent2', 'accent3', 'accent4'].includes(k) === false
    rows.push(`  ${k.padEnd(9)} ${hex}  ${r.toFixed(2)}:1  H${h.toFixed(0)} S${s.toFixed(0)}% L${l.toFixed(0)}%${satOk ? '' : '  ⚠饱和度超 70%'}`)
  }
  console.log(rows.join('\n'))
}
