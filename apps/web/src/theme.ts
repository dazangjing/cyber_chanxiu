/**
 * 主题：晨光 / 墨夜（默认） / 夜修 / 黄檗 / 汝窑 / 枯木
 *
 * 六套主题各有各的所指，不是同一个东西换个亮度——
 * 每一套都从禅门里取一个具体的东西来，不是随手配的色：
 *
 *   晨光 dawn    亮底，冷调灰蓝；白天用。宣纸的冷白
 *   墨夜 ink     深青墨夜，墨色浸夜如深潭；**默认**。灯下的夜修
 *   夜修 night   冷调深蓝，夜空与深水
 *   黄檗 huangbo 暖亮土黄。黄檗宗（临济正宗）的寺院墙与老柏
 *   汝窑 ruyao   冷柔天青。宋代汝窑釉色，「雨过天青云破处」
 *   枯木 kumoku  中暗近无彩。枯山水的「枯」那一半：木石的灰
 *
 * 默认选墨夜：禅修多在灯下、在夜里，且深色不刺眼；
 * 深青比纯黑更有「夜里的静」，比冷蓝更沉，不是压抑。
 *
 * 存在哪：单独的键（`chanxiu.theme`），不进 Settings——
 * 主题要在**首屏之前**生效（否则会闪一下白底），
 * 由 index.html 里的内联脚本先读一次。
 */
import { syncBarColor, syncBarStyle } from './native-appearance.ts'

const KEY_THEME = 'chanxiu.theme'

/** 具体主题（六套） */
export type ThemeId = 'dawn' | 'ink' | 'night' | 'huangbo' | 'ruyao' | 'kumoku'

/** 主题取值（外加 auto） */
export type ThemeName = ThemeId | 'auto'

/** 默认主题：墨夜 */
export const DEFAULT_THEME: ThemeName = 'ink'

/** 六套主题的清单（设置页按这个顺序显示） */
export const THEMES: Array<{ id: ThemeName; name: string; hint: string }> = [
  { id: 'ink', name: '墨夜', hint: '深青墨夜 · 灯下夜修' },
  { id: 'dawn', name: '晨光', hint: '亮底灰蓝 · 白天用' },
  { id: 'night', name: '夜修', hint: '冷调深蓝 · 夜空深水' },
  { id: 'huangbo', name: '黄檗', hint: '暖亮土黄 · 寺院老柏' },
  { id: 'ruyao', name: '汝窑', hint: '冷柔天青 · 宋瓷釉色' },
  { id: 'kumoku', name: '枯木', hint: '中暗木石 · 枯山水' },
  { id: 'auto', name: '跟随系统', hint: '按系统的深浅偏好' },
]

/** 全部具体主题 id */
export const THEME_IDS: ThemeId[] = ['ink', 'dawn', 'night', 'huangbo', 'ruyao', 'kumoku']

/** 判断是不是具体主题 */
function isThemeId(v: string): v is ThemeId {
  return (THEME_IDS as string[]).includes(v)
}

function safeGet(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function safeSet(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch {
    /* 隐私模式等场景：忽略，主题仍在本页生效 */
  }
}

/** 系统是不是深色偏好 */
function systemPrefersDark(): boolean {
  try {
    return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  } catch {
    return false
  }
}

/** 取当前设置的主题（没存过就是默认墨夜） */
export function readTheme(): ThemeName {
  const v = safeGet(KEY_THEME)
  if (v === 'auto') return 'auto'
  if (v && isThemeId(v)) return v
  return DEFAULT_THEME
}

/** 'auto' 要解析成具体的一套 */
export function resolveTheme(t: ThemeName): ThemeId {
  if (t === 'auto') return systemPrefersDark() ? 'night' : 'dawn'
  return t
}

/** 每套主题的状态栏底色（与 styles.css 的 --bg-1 同值） */
const BAR_COLOR: Record<ThemeId, string> = {
  dawn: '#EEF3F6',
  ink: '#012B36',
  night: '#0F1B28',
  huangbo: '#F5EFE1',
  ruyao: '#E2EDEA',
  kumoku: '#1A1A17',
}

/** 哪些是浅底（原生状态栏要用深色图标） */
const LIGHT_THEMES: ThemeId[] = ['dawn', 'huangbo', 'ruyao']

/**
 * 每套主题的色样：底、主色、香色。
 *
 * 设置页拿它画小色块——
 * 六套主题光看名字分辨不出（墨夜 / 枯木 / 夜修都是深底），
 * 得让人一眼看见底色与主色差在哪。
 */
export const THEME_SWATCH: Record<ThemeId, [string, string, string]> = {
  ink: ['#012B36', '#E5836F', '#D3A955'],
  dawn: ['#EEF3F6', '#E2483D', '#B0700F'],
  night: ['#0F1B28', '#E06C5C', '#C19733'],
  huangbo: ['#F5EFE1', '#C83120', '#896113'],
  ruyao: ['#E2EDEA', '#C83120', '#896113'],
  kumoku: ['#1A1A17', '#D67166', '#BE9A50'],
}

/**
 * 把主题写到 <html data-theme> 上
 */
export function applyTheme(t: ThemeName): void {
  const el = globalThis.document?.documentElement
  if (!el) return
  const resolved = resolveTheme(t)
  el.setAttribute('data-theme', resolved)
  // 原生状态栏/导航栏要跟着换明暗，否则浅色页面上压着浅色图标，看不见。
  // 没有原生桥时静默跳过（浏览器里本来也没有状态栏）。
  syncBarStyle(LIGHT_THEMES.includes(resolved))
  // 底色也要跟着换：六套主题各有各的底，
  // 原生壳若一律用墨黑或一律用晨光，换到第三套时就对不上了。
  syncBarColor(BAR_COLOR[resolved])
  syncThemeColor(resolved)
}

/**
 * 同步 <meta name="theme-color">。
 *
 * 原来这条 meta 写的是 `media="(prefers-color-scheme: …)"`——按**系统**偏好生效，
 * 与用户实际选的主题无关：系统是深色、用户选了晨光时，系统条还是深色。
 * 改成直接写值，跟着所选主题走。
 */
function syncThemeColor(resolved: ThemeId): void {
  const doc = globalThis.document
  if (!doc) return
  try {
    // 优先找没有 media 限制的那条（我们动态维护它）
    const metas = Array.from(doc.querySelectorAll('meta[name="theme-color"]'))
    let target = metas.find((m) => !m.getAttribute('media'))
    if (!target) {
      target = doc.createElement('meta')
      target.setAttribute('name', 'theme-color')
      doc.head?.appendChild(target)
    }
    target.setAttribute('content', BAR_COLOR[resolved])
    // 带 media 的那两条会让系统按偏好再覆盖一次，去掉
    for (const m of metas) {
      if (m.getAttribute('media')) m.remove()
    }
  } catch {
    /* 不支持则忽略 */
  }
}


/** 存下并立即生效 */
export function setTheme(t: ThemeName): void {
  safeSet(KEY_THEME, t)
  applyTheme(t)
}

/**
 * 启动时调用：读一次设置并套上。
 *
 * 页面已渲染完时（比如从设置页切回来），调用它会立刻换色。
 */
export function initTheme(): void {
  applyTheme(readTheme())
}

/**
 * 跟随系统时，系统改深浅要跟着变。
 * 只在用户选了「跟随系统」时才监听——别的一律不管。
 */
export function watchSystemTheme(): void {
  const mq = globalThis.matchMedia?.('(prefers-color-scheme: dark)')
  if (!mq) return
  const onChange = () => {
    if (readTheme() === 'auto') applyTheme('auto')
  }
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', onChange)
  } else if (typeof (mq as any).addListener === 'function') {
    // 旧版 Safari
    ;(mq as any).addListener(onChange)
  }
}
