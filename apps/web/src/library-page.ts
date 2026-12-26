/**
 * 仪轨库页（Web 端）
 *
 * 检索、分类筛选、单元详情与动作细节的展开。
 * 独立成模块：它是一页完整的交互（搜索框须保住光标与选区），
 * 混进 main.ts 会把编排与呈现搅在一起。
 */

/** 仪轨库页的状态 */
export interface LibraryState {
  /** 检索词 */
  libQuery: string
  /** 分类筛选（空 = 全部） */
  libCategory: string
  /** 展开了详情的单元 id */
  openUnitId: string | null
  /** 展开了全部动作细节的单元 id */
  expandedUnitId: string | null
}

/** 仪轨库页的上下文 */
export interface LibraryContext {
  /** 页面容器 */
  view: HTMLElement
  /** 取元素 */
  $: (id: string) => HTMLElement | null
  /** 读状态 */
  get: () => LibraryState
  /** 写状态（只改传入的键） */
  set: (patch: Partial<LibraryState>) => void
  /** 重绘 */
  render: () => void
}

/** 仪轨库页之事件绑定 */
export function bindLibrary(ctx: LibraryContext): void {
  const q = ctx.$('lib-q') as HTMLInputElement | null
  if (q) {
    q.addEventListener('input', () => {
      ctx.set({ libQuery: q.value })
      // 重绘后光标会丢：记住位置，重绘完再放回去
      const pos = q.selectionStart
      ctx.render()
      const nq = ctx.$('lib-q') as HTMLInputElement | null
      if (nq) {
        nq.focus()
        nq.setSelectionRange(pos, pos)
      }
    })
  }
  ctx.view.querySelectorAll('.cat').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.set({ libCategory: (el as HTMLElement).dataset.cat ?? '' })
      ctx.render()
    })
  })
  // 展开某个仪轨的详情（再点一次收起）
  ctx.view.querySelectorAll('[data-unit]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = (el as HTMLElement).dataset.unit!
      ctx.set({ openUnitId: ctx.get().openUnitId === id ? null : id })
      ctx.render()
    })
  })
  // 「更多」：展开全部动作细节
  ctx.view.querySelectorAll('[data-more]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.set({ expandedUnitId: (el as HTMLElement).dataset.more! })
      ctx.render()
    })
  })
  // 「收起」：回到两行
  ctx.view.querySelectorAll('[data-less]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.set({ expandedUnitId: null })
      ctx.render()
    })
  })
}
