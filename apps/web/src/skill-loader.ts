/**
 * 内置人物 Skill 库 · 懒加载
 *
 * App 自带一份人物 Skill 库（`skills/figures.json`），由 `scripts/build-skills.mjs`
 * 从 `buddhist_figures_skill` 装配而来。
 *
 * 用法：
 *   - 离线初评不依赖它（core 里另有一份语料索引）
 *   - 配了 API endpoint 求「深评」时才加载：把阿藏的路由规则与选中人物的
 *     SKILL.md 全文随请求发给模型，由模型按人物自己的材料与口吻作答
 *
 * 加载一次就留在内存里（约 3MB），后续点评不再等网络。
 */

/** 库里的一位人物 */
export interface SkillFigure {
  id: string
  name: string
  description: string
  /** SKILL.md 全文 */
  skill: string
}

/** 整个 Skill 包 */
export interface SkillPack {
  format: string
  version: string
  generatedAt: string
  /** 路由者（阿藏） */
  router?: {
    skill: string
    references: Record<string, string>
  }
  figures: Record<string, SkillFigure>
}

let pack: SkillPack | null = null
let inflight: Promise<SkillPack | null> | null = null

/** Skill 包在站点里的位置 */
const SKILL_URL = './skills/figures.json'

/** 加载 Skill 包（已加载则直接返回） */
export async function loadSkills(): Promise<SkillPack | null> {
  if (pack) return pack
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const res = await fetch(SKILL_URL)
      if (!res.ok) return null
      const doc = (await res.json()) as SkillPack
      if (!doc || doc.format !== 'chanxiu.skills' || !doc.figures) return null
      pack = doc
      return doc
    } catch {
      // 离线或未安装：静默降级到离线初评
      return null
    } finally {
      inflight = null
    }
  })()
  return inflight
}

/** 阿藏的路由规则全文 */
export function routerSkill(): string | undefined {
  return pack?.router?.skill
}

/** 某人的人物材料（SKILL.md 全文） */
export function skillOf(id: string): string | undefined {
  return pack?.figures?.[id]?.skill
}

/** 某人的人物一句话定位 */
export function figureDescription(id: string): string {
  const f = pack?.figures?.[id]
  if (!f) return ''
  // frontmatter 的 description 太长，取第一句
  const first = f.description.split(/[。\n]/)[0]?.trim() ?? ''
  return first.length > 0 ? first : f.name
}

/** 库里是否装了这个人 */
export function hasFigure(id: string): boolean {
  return Boolean(pack?.figures?.[id])
}

/** 已装的人物数（设置页显示） */
export function figureCount(): number {
  return pack ? Object.keys(pack.figures).length : 0
}
