/**
 * 旁白生成器
 *
 * 对应设计文档 §6。原则：
 *   1. 原文直取（80%）——维那的引号内容逐字来自仪轨
 *   2. 角色模板（15%）——用原文词汇补足，不引入新语汇
 *   3. 开示原文（5%）——虚云、一诚法语
 */
             
                                                                     
                   

// ─────────────────────────────────────────────────────────────
// 语音人格
// ─────────────────────────────────────────────────────────────

export const VOICE_PROFILES                              = {
  维那: { rate: 0.85, pitch: -2, pause: 1200, reverb: 0.15, timbre: 'wood' },
  监香: { rate: 0.8, pitch: -6, pause: 800, reverb: 0.2, timbre: 'plain' },
  当值: { rate: 0.9, pitch: -3, pause: 600, reverb: 0.1, timbre: 'stone' },
  悦众: { rate: 0.9, pitch: -3, pause: 600, reverb: 0.1, timbre: 'stone' },
  散香师: { rate: 0.9, pitch: -3, pause: 600, reverb: 0.1, timbre: 'plain' },
  护七: { rate: 0.9, pitch: -3, pause: 600, reverb: 0.1, timbre: 'plain' },
  香灯: { rate: 0.9, pitch: -3, pause: 600, reverb: 0.1, timbre: 'plain' },
  司水: { rate: 0.9, pitch: -3, pause: 600, reverb: 0.1, timbre: 'plain' },
  夜巡: { rate: 0.8, pitch: -5, pause: 900, reverb: 0.25, timbre: 'bell' },
  监值: { rate: 0.9, pitch: -3, pause: 600, reverb: 0.1, timbre: 'plain' },
  和尚: { rate: 0.8, pitch: 0, pause: 1500, reverb: 0.25, timbre: 'bell' },
  班首: { rate: 0.8, pitch: 0, pause: 1500, reverb: 0.25, timbre: 'bell' },
  众: { rate: 0.88, pitch: -2, pause: 800, reverb: 0.12, timbre: 'plain' },
}

// ─────────────────────────────────────────────────────────────
// 角色模板（用原文词汇组装）
// ─────────────────────────────────────────────────────────────

/** 维那的三种句式 */
const WEINA_TEMPLATES = {
  /** T1 报状态 + 喊口令 */
  call: (scent        , action        , utterance         ) => {
    if (!utterance) return `${scent}。${action}。`
    // action 里若已含"喊"字样，则不再重复"维那喊——"
    const lead = action.includes('喊')
      ? `${scent}。${action}——`
      : `${scent}。${action}，维那喊——`
    return `${lead}「${utterance.replace(/[。．.]$/, '')}」`
  },
  /** T2 简令 */
  terse: (scent        , _action        , utterance         ) =>
    utterance ? `${scent}。${utterance}` : `${scent}。`,
  /** T3 转场 */
  transition: (scent        , action        ) => `${scent}。${action}`,
}

/** 监香：极少开口 */
const JIANXIANG_TEMPLATES = {
  warn: () => '坐。',
  warnAgain: () => '再警策一次。',
}

/** 叙述旁白（无角色时） */
const NARRATOR_TEMPLATES = {
  default: (scent        , action        ) => `${scent}。${action}。`,
  walk: (scent        , action        ) => `${scent}。${action}。`,
  sit: (scent        ) => `${scent}。静坐。`,
  eat: (scent        ) => `${scent}。`,
}

// ─────────────────────────────────────────────────────────────
// 人称适配
// ─────────────────────────────────────────────────────────────

/**
 * 从 monastic（众）口径适配到 lay（个人）或 silent（无）。
 * 只改人称，不改措辞。
 */
export function adaptPronoun(text        , variant             )         {
  if (variant === 'silent') return ''
  if (variant === 'monastic') return text
  // lay：把"众"的口吻收成一个人
  return text
    .replace(/^众/, '')
    .replace(/众香板/gi, '香板')
    .replace(/众起/gi, '起')
    .replace(/众人/gi, '各自')
    .replace(/大众/gi, '各自')
    .replace(/，维那喊——/, '，')
    .replace(/维那喊——/, '')
    .trim()
}

// ─────────────────────────────────────────────────────────────
// 生成
// ─────────────────────────────────────────────────────────────

/**
 * 只发声的执事：他们以法器音出现，不发文字旁白。
 * 这是禅堂的真实分工——当值敲板、悦众引磬，都不说话。
 */
const SILENT_ROLES           = [
  '当值', '悦众', '散香师', '护七', '香灯', '司水', '监值', '夜巡',
]

/** 为一个单元事件生成旁白 */
export function narrate(
  event           ,
  variant              = event.variant,
  level                              = 'full',
)              {
  if (level === 'silent' || variant === 'silent') return []

  const unit = event.unit
  const roleAction                         =
    unit.roles.find((r) => r.role === event.role) ?? unit.roles[0]

  if (!roleAction) return []

  // 当值、悦众等只发声不发言的角色：不出文字旁白
  if (roleAction.narrate === 'silent') return []
  if (SILENT_ROLES.includes(event.role)) return []

  const utterance = roleAction.utterance
  const speaker = event.role

  // 维那
  if (speaker === '维那') {
    const tmpl =
      level === 'terse' || variant === 'lay'
        ? WEINA_TEMPLATES.terse
        : WEINA_TEMPLATES.call
    const raw = tmpl(event.scent, roleAction.action, utterance)
    return [makeNarration(raw, speaker, true)]
  }

  // 监香：只在警策类开口
  if (speaker === '监香') {
    if (unit.tags.includes('警策')) {
      const raw = JIANXIANG_TEMPLATES.warn()
      return [makeNarration(raw, speaker, true)]
    }
    return []
  }

  // 众：只应答，不叙述
  if (speaker === '众') {
    if (utterance) {
      return [makeNarration(utterance, speaker, true)]
    }
    return []
  }

  // 其余角色：有原话就说原话，否则用叙述模板
  if (utterance) {
    return [makeNarration(utterance, speaker, true)]
  }

  const raw = pickNarratorTemplate(unit.tags, event.scent, roleAction.action)
  return [makeNarration(raw, speaker, false)]
}

function pickNarratorTemplate(
  tags          ,
  scent        ,
  action        ,
)         {
  if (tags.includes('坐禅') || tags.includes('坐')) {
    return NARRATOR_TEMPLATES.sit(scent)
  }
  if (tags.includes('行香') || tags.includes('圈子')) {
    return NARRATOR_TEMPLATES.walk(scent, action)
  }
  if (tags.includes('斋') || tags.includes('茶') || tags.includes('点心')) {
    return NARRATOR_TEMPLATES.eat(scent)
  }
  return NARRATOR_TEMPLATES.default(scent, action)
}

function makeNarration(text        , speaker        , quoted         )            {
  return {
    text: text.trim(),
    speaker,
    voice: VOICE_PROFILES[speaker] ?? VOICE_PROFILES['众'],
    quoted,
  }
}

/**
 * 生成转场旁白：当前单元结束后，预告下一个。
 * 只预告一个，不列队列。
 */
export function narrateTransition(
  current           ,
  next                       ,
  variant              = current.variant,
)              {
  if (!next || variant === 'silent') return []
  const raw = WEINA_TEMPLATES.transition(
    next.scent,
    `次为${next.unit.name}`,
  )
  return [makeNarration(raw, '维那', false)]
}

/**
 * 恢复后的旁白：只说当前位置与下一个动作，不提"错过了什么"。
 */
export function narrateResume(
  current           ,
  variant              = current.variant,
)              {
  if (variant === 'silent') return []
  const raw = `从「${current.unit.name}」继续。${current.action}。`
  return [makeNarration(raw, '维那', false)]
}

/**
 * 监香警策旁白：只有一字。
 */
export function narrateWarning(strict = false)              {
  const raw = strict ? JIANXIANG_TEMPLATES.warnAgain() : JIANXIANG_TEMPLATES.warn()
  return [makeNarration(raw, '监香', true)]
}
