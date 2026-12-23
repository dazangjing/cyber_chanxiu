/**
 * 静音策略
 *
 * 对应设计文档 §9。核心承诺：**启动即静音，除法器音外不发任何信息**。
 *
 * 这份代码是策略的可审计实现：所有允许/禁止的通道都写在数据里，
 * 便于测试与评审逐条核对。
 */
                                                            

/** 唯一允许的信息出口：单元闹钟 */
export const ALLOWED_CHANNELS                  = [
  {
    id: 'chan_unit',
    kind: 'alarm',
    allowed: true,
    sound: 'ritual',
    escalate: false,
  },
]

/** 明令禁止的通道 */
export const FORBIDDEN_CHANNELS                = [
  'marketing',
  'achievement',
  'streak',
  'social',
  'recommendation',
  'onboarding_nudge',
  'daily_reminder',
  'update_notice',
  'crash_remote',
  'analytics',
]

/** 是否允许该通道发声 */
export function isChannelAllowed(kind             )          {
  if (FORBIDDEN_CHANNELS.includes(kind)) return false
  return ALLOWED_CHANNELS.some((c) => c.kind === kind && c.allowed)
}

/**
 * 审计：检查一个通道表是否符合静音策略。
 * 返回违规列表，空表示合规。
 */
export function auditChannels(policies                 )           {
  const problems           = []
  for (const p of policies) {
    if (FORBIDDEN_CHANNELS.includes(p.kind)) {
      problems.push(`禁止通道被启用：${p.kind}`)
    }
    if (p.escalate && p.kind === 'alarm') {
      problems.push('闹钟通道不得升级为重要通知（会弹出横幅）')
    }
  }
  return problems
}

/** 音频会话配置 */
                                     
                                                  
                                                 
                 
                     
                       
                        
 

/**
 * 启动即静音的音频会话配置。
 * 用 playback 而非 ambient：不与其它 App 混音，音量键可调。
 * duckOthers = false：不压低其它 App 的声音——静音是单向的，我们不打扰别人。
 */
export function silentSessionConfig()                     {
  return {
    category: 'playback',
    mode: 'default',
    silent: true,
    duckOthers: false,
    mixWithOthers: false,
  }
}

/** 允许的应用内提示音（仅这些） */
export const ALLOWED_TONES = [
  'woodfish', 'woodfish_2', 'board', 'board_soft', 'hardwood',
  'fish', 'bell', 'bell_far', 'qing', 'qing_soft', 'bang',
  'door', 'curtain', 'water', 'footstep', 'burn',
]         

                                                        

export function isToneAllowed(tone        )                      {
  return (ALLOWED_TONES                     ).includes(tone)
}

/**
 * 界面约束：每个场景下禁止出现的元素。
 * 供 UI 层在渲染前自查。
 */
                                   
                
                     
 

export const SCREEN_CONSTRAINTS                     = [
  {
    screen: 'now',
    forbidden: ['倒计时数字', '横幅', 'Toast', '评分弹窗', '分享', '成就'],
  },
  {
    screen: 'alarm',
    forbidden: ['横幅', 'Toast', '通知', '营销内容'],
  },
  {
    screen: 'completion',
    forbidden: ['成就解锁', '分享邀请', '连续天数', '推送'],
  },
  {
    screen: 'idle',
    forbidden: ['推送卡片', '今日建议', '签到', '回来提醒'],
  },
]
