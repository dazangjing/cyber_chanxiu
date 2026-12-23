/**
 * 禅修 · Web 入口
 *
 * 职责：
 *   1. 启动即静音（接管音频会话）
 *   2. 首次进入走设置向导
 *   3. 渲染四个界面
 *   4. 驱动会话状态机与闹钟
 *   5. 熄屏全屏闹钟 + 紧急停止
 */
import {
  ALL_UNITS, CATEGORY_NAMES, HOME_DEFAULT, TEMPLE_DEFAULT,
  RitualAudio, createSession, tick, interrupt, resume, finish,
  localMidnight, narrate, schedule, standardDay,
  assess, entryFrom, createHistoryStore, buildTrend,
  emptyNote, MAX_AUDIO_COUNT,
  type RoleId, type Session, type SessionPlan, type TempleProfile,
  type HistoryEntry, type ZenNote,
} from '../../../packages/core/src/index.ts'
import {
  nowView, scheduleView, libraryView, archiveView, alarmView, scentClassOf,
} from '../../../packages/ui/src/screens.ts'
import {
  historyRows, historyDetail, trendView, sparkline,
} from '../../../packages/ui/src/history.js'
import {
  noteDetail, storageView,
} from '../../../packages/ui/src/notes.ts'
import { renderAnalysisPage } from './analysis-view.ts'
import {
  WebAudioRecorder, WebTranscriber, IndexedDbBlobStore, detectCapabilities,
} from '../../../packages/platform/web/index.ts'
import { nativeHaptic } from './native-appearance.ts'
import {
  acquireWakeLock, bindVisibility, registerNativeAlarms, releaseWakeLockNow,
} from './screen-keep.ts'
import {
  DEFAULT_SETTINGS, clearAll, loadHistory, loadNotes, loadPlan, loadProfileId,
  loadSession, loadSettings, localStorageAdapter, saveNotes, savePlan,
  saveProfileId, saveSession, saveSettings,
  type Settings,
} from './store.ts'
import {
  bindNotePanel, openNotePanel, removeAudioClip, renderNotePanel,
  type NoteContext,
} from './notes-domain.ts'
import {
  emergencyResume, emergencyStop, heartbeat, pauseSession,
  type SessionDriverContext,
} from './session-driver.ts'
import {
  bindArchivePage, renderArchivePage,
  type ArchiveBindContext, type ArchiveContext,
} from './archive-view.ts'
import { bindHome as bindHomePage, renderHome, type HomeBindContext } from './home-view.ts'
import { renderLibraryPage } from './library-view.ts'
import { initReviews } from './review-domain.ts'
import { renderSettingsPage } from './settings-view.ts'
import { bindSettings, initSettings, settingsCtx } from './settings-domain.ts'
import { initTheme } from './theme.ts'

import {
  bindTeachings, renderTeachings, type TeachingBindContext,
} from './teaching-view.ts'
import { renderPlan as renderPlanPage } from './plan-view.ts'
import {
  type PlanPreset, type PlanSkeleton,
} from '../../../packages/ui/src/plan.ts'
import {
  bindPlan as bindPlanPage, ensurePlanInitialized as ensurePlanInit,
  type PlanDomainContext,
} from './plan-domain.ts'

// ─────────────────────────────────────────────────────────────
// 状态
// ─────────────────────────────────────────────────────────────

type Tab = 'now' | 'schedule' | 'library' | 'archive' | 'analysis' | 'plan' | 'teaching' | 'settings'

/** 计划页状态（单独成一个对象，便于整体替换） */
const planState = {
  /** 计划骨架（进入计划页时按设置的天数铺一份预设） */
  skeleton: { days: 1, slots: [] } as PlanSkeleton,
  /** 当前模式 */
  preset: 'convenient' as PlanPreset,
  /** 需求输入 */
  request: '',
  /** 自动编排的说明 */
  requestNote: '',
  /** 正在挑原子活动的时段 */
  editingSlotId: null as string | null,
  /** 活动选择器当前分类 */
  pickerCategory: 'RIT',
}

/**
 * 手记状态单独成一个对象，与 notes-domain 共享同一份引用。
 *
 * （若把它摊平进 state 再拷贝给模块，模块的写入会丢失——
 *  「模块改状态、app 读状态」必须指向同一个对象。）
 */
const noteState = {
  /** 手记（按会话 id 索引） */
  notes: loadNotes(),
  /** 手记面板是否展开 */
  notePanelOpen: false,
  /** 正在编辑的手记 */
  draftNote: emptyNote('', Date.now()),
  /** 录音状态 */
  recordState: 'idle' as 'idle' | 'recording' | 'transcribing' | 'done',
  /** 已录时长 */
  recordElapsed: 0,
  /** 实时转写文本 */
  recordPartial: '',
  /** 是否已读过录音说明 */
  recordingConsented: false,
}

const state = {
  tab: 'now' as Tab,
  settings: loadSettings(),
  profile: TEMPLE_DEFAULT,
  plan: loadPlan(),
  session: loadSession(),
  dayIndex: 1,
  libQuery: '',
  libCategory: '' as string,
  /** 正在播放全屏闹钟 */
  alarmEventId: null as string | null,
  /** 紧急停止 */
  stopped: false,
  /** 上一次心跳时的单元索引；用于识别真正的"单元切换" */
  lastUnitIndex: -1,
  /** 禅修历史 */
  history: loadHistory(),
  /** 历史页当前展开的历史条目 */
  selectedHistoryId: null as string | null,
  /** 手记状态（与 notes-domain 共享引用） */
  note: noteState,
  /** 正在展开的开示 */
  openTeaching: null as string | null,
  /** 正在展开详情的仪轨 id */
  openUnitId: null as string | null,
  /** 参考资料当前类别 */
  refKind: '' as '' | 'sutra' | 'quote' | 'realm',
  /** 已展开全部动作细节的仪轨 id */
  expandedUnitId: null as string | null,
}

const audio = new RitualAudio()
const historyStore = createHistoryStore(localStorageAdapter)

// ── 平台能力（ADR-007：逻辑在 core，能力在 platform） ──
const caps = detectCapabilities()
const recorder = new WebAudioRecorder()
const transcriber = new WebTranscriber('zh-CN')
const audioStore = new IndexedDbBlobStore()


// ─────────────────────────────────────────────────────────────
// DOM
// ─────────────────────────────────────────────────────────────

const $ = (id: string) => document.getElementById(id)!
const view = $('view')
const alarmLayer = $('alarm-layer')
const stopLayer = $('stop-layer')
/** 导航栏：未完成设置时藏起来（否则点了没反应） */
let tabsEl: HTMLElement | null = null
/** 底栏：模块顶层不查询 DOM（此时可能尚未就绪），改在 boot() 中取 */
let footbar: HTMLElement | null = null

// ─────────────────────────────────────────────────────────────
// 启动：静音 + 加载
// ─────────────────────────────────────────────────────────────

/**
 * 注册 Service Worker（离线可用）。
 *
 * 只缓存应用外壳；SW 不推送任何消息（ADR-005 的静默原则）。
 * 注册失败静默——离线是加分项，不该因此挡住界面。
 */
function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return
  // 仅在 http(s) 下有意义：Electron 的 app:// 与 file:// 不支持 SW
  const proto = location.protocol
  if (proto !== 'http:' && proto !== 'https:') return
  // sw.js 由构建脚本放在 dist 根目录，作用域覆盖整个应用
  navigator.serviceWorker.register('./sw.js').catch(() => {
    /* 注册失败：静默继续，功能不依赖离线 */
  })
}

async function boot(): Promise<void> {
  // DOM 此时已就绪
  initTheme()
  footbar = document.querySelector('.footbar')
  tabsEl = document.getElementById('tabs')
  noteState.recordingConsented = state.settings.recordingConsented

  // 离线可用：注册 Service Worker（只缓存应用外壳，不推送任何消息）
  // 失败静默：离线能力是加分项，不是必需项，不该因此挡住界面
  registerServiceWorker()

  // 屏幕保活：禅修期间不让屏幕熄灭（移动端关键）
  bindVisibility(() => Boolean(state.session) && !state.stopped)

  // 静音：接管音频会话，初始静音
  // unlock 里的 ctx.resume() 在无用户手势的环境（无头、后台页）可能永不 resolve，
  // 界面渲染绝不能被它阻塞——改为不等待，首次用户交互后音频自然可用
  try {
    audio.unlock().catch(() => {})
    audio.setBusGain('voice', 0)
    audio.setBusGain('ambience', 0)
  } catch {
    /* 无音频环境时静默继续 */
  }

  // 恢复堂规
  const pid = loadProfileId()
  state.profile = pid === HOME_DEFAULT.id ? HOME_DEFAULT : TEMPLE_DEFAULT

  // 首次启动：按当前设置编排一份日程，让首页能显示「当前进行中的日程」，
  // 但**不建会话**——会话代表「正在坐」，得等用户点「开始」才成立。
  // （早前这里顺手建了会话，于是首次打开计时器已经在跑。）
  if (!state.plan) {
    state.plan = buildPlan(state.settings, state.profile)
    savePlan(state.plan)
  }

  // 禅修进行中：屏幕常亮（移动端熄屏后闹钟才看得见）
  if (state.session && !state.stopped) {
    void acquireWakeLock()
  }

  bindEvents()
  // 点评：读盘一次，并注入宿主（手记与历史会被整体替换，故用 getter）
  initReviews({ render: () => render(), notes: () => noteState.notes, history: () => state.history, target: () => noteTargetSessionId(), settings: () => state.settings })
  initSettings({ settings: () => state.settings, save: (s) => { state.settings = s; saveSettings(s) }, render: () => render() })
  render()

  // 会话心跳
  setInterval(() => heartbeat(driverCtx()), 1000)
}

function buildPlan(settings: Settings, profile: TempleProfile): SessionPlan {
  const days = Math.max(1, Math.min(30, settings.days))
  const dayPlans = []
  for (let d = 1; d <= days; d++) {
    dayPlans.push(
      standardDay(d, [
        {
          name: '早课香',
          start: 5 * 3600,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'RSE.STOP_SILENCE' },
          ],
        },
        {
          name: '午板香',
          start: 11 * 3600 + 30 * 60,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'RSE.STOP_SILENCE' },
          ],
        },
        {
          name: '晚四支香',
          start: 21 * 3600,
          segments: [
            { unitId: 'RSE.CALL_START' },
            { unitId: 'RIT.WALK_CIRCLE' },
            { unitId: 'LIF.SIT_ZAZEN' },
            { unitId: 'RSE.STOP_SILENCE' },
          ],
        },
      ]),
    )
  }

  const compression =
    settings.mode === 'lay' ? 0.45 : settings.mode === 'fragment' ? 0.7 : 0

  return schedule({
    days,
    dayPlans,
    profile,
    compression,
    mergePolicy: settings.mode === 'lay' ? 'family' : 'none',
    epoch: localMidnight(new Date()),
  })
}

// ─────────────────────────────────────────────────────────────
// 事件绑定
// ─────────────────────────────────────────────────────────────

function bindEvents(): void {
  $('tabs').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('.tab') as HTMLElement | null
    if (!btn) return
    state.tab = btn.dataset.tab as Tab
    nativeHaptic('light')
    render()
  })

  $('btn-pause').addEventListener('click', () => {
    pauseSession(driverCtx())
    if (state.session) saveSession(state.session)
  })

  bindLongPress($('btn-stop'), () => emergencyStop(driverCtx()))
  bindLongPress(stopLayer, () => emergencyResume(driverCtx()))

  // 任何位置长按 3 秒 = 紧急停止
  bindLongPress(document.body, () => {
    nativeHaptic('heavy')
    emergencyStop(driverCtx())
  }, 3000)
}

function bindLongPress(
  el: HTMLElement,
  fn: () => void,
  ms = 1500,
): void {
  let timer: number | undefined
  const start = () => {
    timer = window.setTimeout(fn, ms)
  }
  const cancel = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }
  el.addEventListener('pointerdown', start)
  el.addEventListener('pointerup', cancel)
  el.addEventListener('pointerleave', cancel)
  el.addEventListener('pointercancel', cancel)
  el.addEventListener('contextmenu', (e) => e.preventDefault())
}

// ─────────────────────────────────────────────────────────────
// 会话驱动的上下文适配器
// ─────────────────────────────────────────────────────────────

/**
 * 会话驱动的上下文适配器。
 *
 * main.ts 持有状态与 DOM；session-driver 只管推进会话，
 * 两者靠这个对象解耦（依赖倒置，app 层组装）。
 */
function driverCtx(): SessionDriverContext {
  return {
    plan: state.plan,
    session: state.session,
    lastUnitIndex: state.lastUnitIndex,
    stopped: state.stopped,
    settings: {
      sound: state.settings.sound,
      narration: state.settings.narration,
    },
    setSession: (s) => {
      state.session = s
      saveSession(s)
    },
    setLastUnitIndex: (i) => { state.lastUnitIndex = i },
    setStopped: (v) => { state.stopped = v },
    playAudio: (id) => {
      try {
        audio.play(id as never, 'normal')
      } catch {
        /* 音频不可用时静默 */
      }
    },
    speak,
    showAlarm,
    hideAlarm: () => {
      alarmLayer.hidden = true
      state.alarmEventId = null
    },
    showStopLayer: () => { stopLayer.hidden = false },
    hideStopLayer: () => { stopLayer.hidden = true },
    hardMute: () => audio.hardMute(),
    unmute: () => audio.unmute(),
    recordHistory: () => { void recordHistory() },
    releaseWakeLock: () => { void releaseWakeLockNow() },
    render,
  }
}

/** 旁白播报（TTS 不可用时降级为纯法器音） */
function speak(text: string): void {
  const synth = (globalThis as any).speechSynthesis
  if (!synth || !text) return
  try {
    const u = new SpeechSynthesisUtterance(text)
    u.rate = 0.85
    u.pitch = -2
    u.lang = 'zh-CN'
    synth.speak(u)
  } catch {
    /* TTS 不可用时降级为纯法器音 */
  }
}

/** 全屏闹钟：熄屏时的大字提示 */
function showAlarm(
  ev: NonNullable<typeof state.plan>['events'][number],
  now: number,
): void {
  if (state.stopped) return
  const v = alarmView(ev, now)
  $('alarm-clock').textContent = v.clock
  $('alarm-unit').textContent = v.unitName
  $('alarm-my-role').textContent = v.myRole
  $('alarm-my-action').textContent = v.myAction
  $('alarm-signal').textContent = v.signal
  alarmLayer.hidden = false
  state.alarmEventId = ev.id
  // 触屏设备没有「提示音」，给一下轻震作为到点反馈
  nativeHaptic('light')

  // 用户点按即收起
  const dismiss = () => {
    alarmLayer.hidden = true
    state.alarmEventId = null
    alarmLayer.removeEventListener('pointerdown', dismiss)
  }
  alarmLayer.addEventListener('pointerdown', dismiss)
}

// ─────────────────────────────────────────────────────────────
// 渲染
// ─────────────────────────────────────────────────────────────

/**
 * 手记的目标会话。
 *
 * 优先挂在用户正在查看的那一次（可补记往次）；
 * 没有选中时，挂在当前会话。
 */
function noteTargetSessionId(): string | null {
  if (state.selectedHistoryId) return state.selectedHistoryId
  return state.session?.id ?? null
}

/**
 * 手记模块的上下文适配器。
 *
 * main.ts 持有状态与渲染权；notes-domain 只做事，不直接依赖 main.ts，
 * 两者靠这个对象解耦（依赖倒置，app 层组装）。
 */
function noteCtx(): NoteContext {
  return {
    state: noteState,
    selectedHistoryId: state.selectedHistoryId,
    historyEntry: (id) => state.history.find((e) => e.id === id),
    targetSessionId: noteTargetSessionId(),
    caps,
    recorder,
    transcriber,
    audioStore,
    view,
    $: (id) => document.getElementById(id),
    esc,
    render,
    saveNotes: (notes) => saveNotes(notes),
    saveSettings: () => saveSettings(state.settings),
    ensureHistoryEntry: (sessionId) => ensureHistoryEntry(sessionId),
  }
}

/**
 * 入座：没有日程就按当前设置编排一份，然后开始这一回。
 *
 * 首次打开直接能坐禅——不必先答三道题（Apple HIG：launch instantly）。
 */
function beginSession(): void {
  if (!state.plan) {
    state.plan = buildPlan(state.settings, state.profile)
    savePlan(state.plan)
  }
  state.session = createSession(state.plan, Date.now())
  saveSession(state.session)
  // 重新入座：清掉紧急停止的标记（否则页面以为还是停着的）
  state.stopped = false
  // 重建日程后重新对齐，不把「跳到当前时刻」当作单元切换
  state.lastUnitIndex = -1
  // 从此刻起是禅修：申请屏幕常亮
  void acquireWakeLock()
  render()
}

/**
 * 确保目标会话在历史里。
 *
 * 手记先于历史写入、或历史已被清理时，补一条历史条目，
 * 避免手记成为孤岛（见 ADR-007）。
 */
function ensureHistoryEntry(sessionId: string): void {
  if (state.history.some((e) => e.id === sessionId)) return
  if (!state.plan || !state.session) return
  const entry = entryFrom(state.plan, state.session)
  void historyStore.append(entry).then(async () => {
    state.history = await historyStore.list()
    render()
  })
}

function render(): void {
  // 没有会话就没有可暂停的东西——底栏收起来，
  // 免得「暂停」按钮点了没反应（那正是「点击没反应」的老毛病）。
  if (state.session) footbar?.removeAttribute('hidden')
  else footbar?.setAttribute('hidden', '')
  tabsEl?.removeAttribute('hidden')
  // 同步导航的激活态（否则用户不知道自己在哪一页）
  tabsEl?.querySelectorAll('.tab').forEach((el) => {
    el.classList.toggle('active', (el as HTMLElement).dataset.tab === state.tab)
  })
  switch (state.tab) {
    case 'now': view.innerHTML = renderNow(); bindHomePage(homeCtx()); break
    case 'schedule': view.innerHTML = renderSchedule(); bindSchedule(); break
    case 'library': view.innerHTML = renderLibrary(); bindLibrary(); break
    case 'archive': view.innerHTML = renderArchive(); bindArchivePage(archiveBindCtx()); break
    case 'analysis': view.innerHTML = renderAnalysis(); break
    case 'plan':
      ensurePlanInit(planCtx())
      view.innerHTML = renderPlan()
      bindPlanPage(planCtx())
      break
    case 'teaching': view.innerHTML = renderTeachings({ openId: state.openTeaching, kind: state.refKind }, esc); bindTeachings(teachingCtx()); break
    case 'settings': view.innerHTML = renderSettingsPage(settingsCtx()); bindSettings(); break
  }
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)
}

function renderArchive(): string {
  return renderArchivePage(archiveCtx())
}

function renderAnalysis(): string {
  return renderAnalysisPage({ history: state.history, notes: noteState.notes, esc })
}

function renderNow(): string {
  return renderHome({
    plan: state.plan,
    session: state.session,
    history: state.history,
    // 手记在 noteState 里（与 notes-domain 共享同一份引用）
    notes: noteState.notes,
    stopped: state.stopped,
    units: ALL_UNITS,
    dayIndex: state.dayIndex,
    categoryNames: CATEGORY_NAMES,
  }, esc)
}

/** 仪轨库 */
function renderLibrary(): string {
  return renderLibraryPage({
    query: state.libQuery,
    category: state.libCategory,
    openUnitId: state.openUnitId,
    expandedUnitId: state.expandedUnitId,
  }, esc)
}

function bindLibrary(): void {
  const q = $('lib-q') as HTMLInputElement | null
  if (q) {
    q.addEventListener('input', () => {
      state.libQuery = q.value
      const pos = q.selectionStart
      render()
      const nq = $('lib-q') as HTMLInputElement | null
      if (nq) {
        nq.focus()
        nq.setSelectionRange(pos, pos)
      }
    })
  }
  view.querySelectorAll('.cat').forEach((el) => {
    el.addEventListener('click', () => {
      state.libCategory = (el as HTMLElement).dataset.cat ?? ''
      render()
    })
  })
  // 展开某个仪轨的详情
  view.querySelectorAll('[data-unit]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = (el as HTMLElement).dataset.unit!
      state.openUnitId = state.openUnitId === id ? null : id
      render()
    })
  })
  // 「更多」：展开全部动作细节
  view.querySelectorAll('[data-more]').forEach((el) => {
    el.addEventListener('click', () => {
      state.expandedUnitId = (el as HTMLElement).dataset.more!
      render()
    })
  })
  // 「收起」：回到两行
  view.querySelectorAll('[data-less]').forEach((el) => {
    el.addEventListener('click', () => {
      state.expandedUnitId = null
      render()
    })
  })
}

/** 历史页的上下文适配器 */
function archiveCtx(): ArchiveContext {
  return {
    history: state.history,
    session: state.session,
    selectedHistoryId: state.selectedHistoryId,
    notes: noteState.notes,
    notePanelOpen: noteState.notePanelOpen,
    notePanelHtml: noteState.notePanelOpen ? renderNotePanel(noteCtx()) : '',
    esc,
  }
}

/** 历史页的事件绑定 */
function archiveBindCtx(): ArchiveBindContext {
  return {
    view,
    $: (id) => document.getElementById(id),
    select: (id) => {
      state.selectedHistoryId = id
      render()
    },
    closeDetail: () => {
      state.selectedHistoryId = null
      noteState.notePanelOpen = false
      render()
    },
    openNote: () => openNotePanel(noteCtx()),
    bindNote: () => {
      if (noteState.notePanelOpen) bindNotePanel(noteCtx())
    },
    removeAudio: (audioId) => {
      void removeAudioClip(noteCtx(), audioId)
    },
    clearAll: () => {
      clearAll()
      location.reload()
    },
  }
}

/** 开示页的上下文适配器 */
function teachingCtx(): TeachingBindContext {
  return {
    view,
    toggle: (id) => {
      state.openTeaching = state.openTeaching === id ? null : id
      render()
    },
    setKind: (k) => {
      state.refKind = k
      state.openTeaching = null
      render()
    },
  }
}

/** 首页的上下文适配器 */
function homeCtx(): HomeBindContext {
  return {
    view,
    $: (id) => document.getElementById(id),
    goTab: (t) => {
      state.tab = t as typeof state.tab
      render()
    },
    openHistory: (id) => {
      state.selectedHistoryId = id
      state.tab = 'archive'
      render()
    },
    openPlan: () => {
      state.tab = 'plan'
      ensurePlanInit(planCtx())
      render()
    },
    begin: beginSession,
  }
}

/** 计划页的上下文适配器 */
function planCtx(): PlanDomainContext {
  return {
    state: planState,
    settings: {
      days: state.settings.days,
      mode: state.settings.mode,
    },
    profile: state.profile,
    view,
    $: (id) => document.getElementById(id),
    render,
    setPlan: (p) => {
      state.plan = p
      savePlan(p)
    },
    setSession: () => {
      const p = state.plan
      if (!p) return
      state.session = createSession(p, Date.now())
      saveSession(state.session)
      // 重建日程后重新对齐，不把「跳到当前时刻」当作单元切换
      state.lastUnitIndex = -1
    },
    registerAlarms: (plan) => registerNativeAlarms(plan),
    goHome: () => {
      state.tab = 'now'
    },
  }
}

/** 计划页 */
function renderPlan(): string {
  return renderPlanPage({
    skeleton: planState.skeleton,
    preset: planState.preset,
    request: planState.request,
    requestNote: planState.requestNote,
    editingSlotId: planState.editingSlotId,
    pickerCategory: planState.pickerCategory,
  }, esc)
}

function renderSchedule(): string {
  if (!state.plan || !state.session) return '<div class="empty">尚未编排</div>'
  const v = scheduleView(state.plan, state.session, state.dayIndex)
  return `
    <div class="sched-title">${esc(v.title)}</div>
    <div class="daychips">
      ${v.days.map((d) => `<button class="daychip ${d === v.currentDay ? 'active' : ''}" data-day="${d}">第${d}日</button>`).join('')}
    </div>
    ${v.rows.map((r) => `
      <div class="row ${r.current ? 'current' : ''} ${r.compressed ? 'compressed' : ''}">
        <span class="clock">${esc(r.clock)}</span>
        <span class="body">
          <div class="nm">${esc(r.unitName)}</div>
          <div class="sub"><span class="scent-tag ${scentClassOf(r.scent)}">${esc(r.scent)}</span> · ${esc(r.role)}</div>
        </span>
      </div>`).join('')}
    <button class="ghost" id="btn-plan-open">调整禅修计划</button>`
}

function bindSchedule(): void {
  $('btn-plan-open')?.addEventListener('click', () => {
    state.tab = 'plan'
    ensurePlanInit(planCtx())
    render()
  })
  view.querySelectorAll('.daychip').forEach((el) => {
    el.addEventListener('click', () => {
      state.dayIndex = Number((el as HTMLElement).dataset.day)
      render()
    })
  })
}

// ─────────────────────────────────────────────────────────────
// 详情：自述与系统观测并列
// ─────────────────────────────────────────────────────────────


// ─────────────────────────────────────────────────────────────
// 首次设置
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────

void boot()
