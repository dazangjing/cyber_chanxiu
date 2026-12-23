/**
 * 原生外观桥（Web 端）
 *
 * 页面通过 window.chanxiuNative 与原生壳通信，形状与 chanxiuAlarm 同构：
 *   - Android：`addJavascriptInterface` → 直接调方法
 *   - iOS/鸿蒙：`postMessage` → 消息
 *
 * 只做两件**设备呈现层**的事（ADR-005 补充）：
 *   1. 状态栏/导航栏的明暗与底色——页面换了主题，原生条要跟着换，
 *      否则浅色页面上压着深色状态栏 + 浅色图标，看不见；
 *      底色也要给对：六套主题各有各的底，不能一律用墨黑或一律用晨光。
 *   2. 触感反馈——iOS 从来不支持 navigator.vibrate，
 *      只能由原生给 UIImpactFeedbackGenerator。
 *
 * 浏览器里没有这个对象：全部静默降级（不影响任何功能）。
 */

/** 触感的强度 */
                                                                             

/** 原生桥的统一接口 */
                                         
                                       
                                  
                                  
                                 
             
                                
 

                         
                                 
 

/** 取原生桥（没有则 null） */
export function nativeAppearanceBridge()                                {
  const g = globalThis       
  // 三种注入形态都要认（与 native-alarm.ts 同）：
  //   Android / 鸿蒙 —— window.chanxiuNative（对象上有方法）
  //   iOS              —— window.webkit.messageHandlers.chanxiuNative
  const raw = g.chanxiuNative ?? g.webkit?.messageHandlers?.chanxiuNative
  if (!raw) return null

  // Android 形态：对象上直接有方法
  if (typeof raw.setBarStyle === 'function' || typeof raw.haptic === 'function') {
    const android = raw       
    return {
      setBarStyle: (dark) => {
        if (typeof android.setBarStyle === 'function') android.setBarStyle(dark)
      },
      setBarColor: (hex) => {
        if (typeof android.setBarColor === 'function') android.setBarColor(hex)
      },
      haptic: (kind) => {
        if (typeof android.haptic === 'function') android.haptic(kind)
      },
    }
  }

  // iOS / 鸿蒙形态：postMessage
  if (typeof raw.postMessage === 'function') {
    return makeMessageBridge(raw                 )
  }

  return null
}

function makeMessageBridge(msg               )                         {
  const send = (action        , payload                         )       => {
    try {
      // 这类调用不需要返回值，不等回复
      msg.postMessage({ action, ...payload })
    } catch {
      /* 忽略 */
    }
  }
  return {
    setBarStyle: (dark) => send('setBarStyle', { dark }),
    setBarColor: (hex) => send('setBarColor', { hex }),
    haptic: (kind) => send('haptic', { kind }),
  }
}

/**
 * 同步状态栏明暗。
 *
 * @param dark true = 浅色页面，状态栏要用深色图标
 */
export function syncBarStyle(dark         )       {
  const b = nativeAppearanceBridge()
  if (!b) return
  try {
    b.setBarStyle(dark)
  } catch {
    /* 忽略 */
  }
}

/**
 * 同步状态栏底色。
 *
 * 六套主题各有各的底（墨夜 #15130F、黄檗 #F5EFE1……），
 * 原生壳不能一律用墨黑或一律用晨光——那样换到第三套主题时，
 * 页面是黄的、系统条是蓝的，看着像两套东西。
 *
 * @param hex #RRGGBB
 */
export function syncBarColor(hex        )       {
  const b = nativeAppearanceBridge()
  if (!b || !b.setBarColor) return
  try {
    b.setBarColor(hex)
  } catch {
    /* 忽略 */
  }
}

/** 触感反馈（不支持则静默） */
export function nativeHaptic(kind            )       {
  const b = nativeAppearanceBridge()
  if (b) {
    try {
      b.haptic(kind)
      return
    } catch {
      /* 落到下面的 Web 降级 */
    }
  }
  // Web 降级：Android WebView / 桌面 Chrome 支持 navigator.vibrate
  try {
    const nav = (globalThis       ).navigator
    if (typeof nav?.vibrate !== 'function') return
    if (kind === 'light') nav.vibrate(10)
    else if (kind === 'heavy') nav.vibrate([60, 40, 60])
    else if (kind === 'success') nav.vibrate([12, 60, 18])
    else if (kind === 'warning') nav.vibrate([30, 60, 30])
    else nav.vibrate(18)
  } catch {
    /* 忽略 */
  }
}
