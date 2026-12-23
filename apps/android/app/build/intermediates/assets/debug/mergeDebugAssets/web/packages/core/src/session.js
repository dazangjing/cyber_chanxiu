/**
 * 会话状态机
 *
 * 对应设计文档 §10。核心原则：**恢复不补播**。
 * 中断、恢复、跳过都只保留位置，不产生"您错过了 N 个提醒"。
 */
             
                                                                     
                          
                   

export function emptyStats()               {
  return {
    totalPlanned: 0,
    totalDone: 0,
    totalSkipped: 0,
    sitMinutes: 0,
    walkMinutes: 0,
    bellCount: 0,
    warnings: 0,
    demotions: 0,
    resistedWarnings: 0,
    timeDrift: 0,
  }
}

export function createSession(
  plan             ,
  now        ,
  id = `s-${now}`,
)          {
  return {
    id,
    profileId: plan.profileId,
    libraryVersion: plan.libraryVersion,
    startedAt: now,
    status: 'running',
    cursor: {
      unitIndex: 0,
      phase: 'idle',
      enteredAt: now,
      elapsedInUnit: 0,
    },
    completedUnits: [],
    skippedUnits: [],
    actualEnds: {},
    interruptions: [],
    stats: { ...emptyStats(), totalPlanned: plan.events.length },
  }
}

/** 找到某时刻应处的单元索引 */
export function indexAt(plan             , now        )         {
  const { events } = plan
  if (events.length === 0) return 0
  for (let i = 0; i < events.length; i++) {
    if (now < events[i].end) return i
  }
  return events.length - 1
}

/** 当前单元 */
export function currentEvent(
  plan             ,
  session         ,
)                        {
  return plan.events[session.cursor.unitIndex]
}

/** 下一个单元 */
export function nextEvent(
  plan             ,
  session         ,
)                        {
  return plan.events[session.cursor.unitIndex + 1]
}

/**
 * 推进到指定时刻应有的状态。
 * 幂等：同一时刻反复调用结果一致。
 */
export function tick(
  plan             ,
  session         ,
  now        ,
)          {
  if (session.status === 'completed') return session

  const idx = indexAt(plan, now)
  const ev = plan.events[idx]

  if (!ev) {
    return { ...session, status: 'completed', endedAt: now }
  }

  // 阶段推导
  let phase              
  if (now < ev.start) {
    phase = 'armed'
  } else if (now < ev.end) {
    phase = 'active'
  } else {
    phase = 'settling'
  }

  // 跨过了多个单元：静默处理，不提示
  //
  // 判定规则：单元的结束时刻已过且**没有被打断过** -> 记为完成（计入统计）；
  // 若该单元处于被中断的时段内 -> 记为略过（用户主动离开，不算完成）。
  let next = session

  // 从第一个未结算的单元开始
  const firstUnsettled = plan.events.findIndex(
    (e) =>
      !session.completedUnits.includes(e.id) && !session.skippedUnits.includes(e.id),
  )
  const scanFrom = firstUnsettled >= 0 ? firstUnsettled : session.cursor.unitIndex

  // 结算所有「结束时刻已过」的单元（不只是当前单元）。
  // 一次 tick 可能跨过很多单元，它们都需要被结算，
  // 否则完成数、静坐时长等统计会漏记。
  const settleUpTo = plan.events.findIndex((e) => e.end > now)
  const limit = settleUpTo === -1 ? plan.events.length : settleUpTo

  for (let i = scanFrom; i < limit; i++) {
    const e = plan.events[i]
    if (!e) break
    if (session.completedUnits.includes(e.id) || session.skippedUnits.includes(e.id)) {
      continue
    }
    const wasInterrupted = session.interruptions.some(
      (it) => it.at >= e.start && it.at <= e.end,
    )
    // 单元已过结束时刻 -> 完成（用户多半做了）
    // 单元尚未开始就被跳过 -> 略过（用户没做）
    const ended = now >= e.end
    if (wasInterrupted || !ended) {
      next = {
        ...next,
        skippedUnits: [...next.skippedUnits, e.id],
      }
    } else {
      // 记录实际结束时刻：单元自然流转时取其标称结束，
      // 批量跳过时取 now（只知道下界，不虚记）
      const actualEnd = e.end <= now && limit - scanFrom === 1 ? now : e.end
      next = {
        ...next,
        actualEnds: { ...next.actualEnds, [e.id]: actualEnd },
      }
      next = markDone(next, e, actualEnd)
    }
  }

  const completedUnits = next.completedUnits
  const skippedUnits = next.skippedUnits

  const elapsedInUnit = Math.max(0, Math.round((now - ev.start) / 1000))

  // 全部单元都已结算 -> 会话完成
  const allSettled =
    completedUnits.length + skippedUnits.length >= plan.events.length
  const isLast = idx === plan.events.length - 1

  return {
    ...next,
    status: allSettled && isLast ? 'completed' : 'running',
    endedAt: allSettled && isLast ? now : next.endedAt,
    completedUnits,
    skippedUnits,
    cursor: {
      unitIndex: idx,
      phase: allSettled && isLast ? 'completed' : phase,
      enteredAt: ev.start,
      elapsedInUnit,
    },
    stats: {
      ...next.stats,
      totalDone: completedUnits.length,
      totalSkipped: skippedUnits.length,
    },
  }
}

/** 标记一个单元完成 */
/**
 * 标记一个单元完成。
 * 只负责完成列表与统计；cursor 由调用方决定（避免与 tick 冲突）。
 */
export function markDone(
  session         ,
  ev           ,
  now        ,
)          {
  const completedUnits = session.completedUnits.includes(ev.id)
    ? session.completedUnits
    : [...session.completedUnits, ev.id]

  const stats = { ...session.stats }
  stats.totalDone = completedUnits.length
  // 只有正式坐禅计入静坐时长（"收蒲团坐"是动作，不算静坐）
  if (ev.unit.tags.includes('坐禅')) {
    stats.sitMinutes += Math.round(ev.duration / 60)
  }
  if (ev.unit.tags.includes('行香') || ev.unit.tags.includes('圈子')) {
    stats.walkMinutes += Math.round(ev.duration / 60)
  }
  if (ev.endSignal.audio === 'qing' || ev.endSignal.audio === 'bell') {
    stats.bellCount += 1
  }
  // 警策与下位：昏沉的直接痕迹（《止观》「不落昏沉」的观测依据）
  if (ev.unit.tags.includes('警策')) {
    stats.warnings += 1
  }
  if (ev.unit.tags.includes('下位')) {
    stats.demotions += 1
  }
  // 警策后仍不移位：挨后警策单元即是被警策后仍须下位者
  if (ev.unit.id === 'BRD.JING_CE_FOLLOW') {
    stats.resistedWarnings += 1
  }
  // 准点偏差：实际耗时与标称耗时之差（毫秒，正数为超时）
  if (now > ev.start) {
    stats.timeDrift += now - ev.start - ev.duration * 1000
  }

  return {
    ...session,
    completedUnits,
    stats,
  }
}

/**
 * 中断。
 * L1 用户暂停 / L2 系统打断 / L3 紧急停止。
 * 三者都保留 cursor，都不产生通知。
 */
export function interrupt(
  session         ,
  kind                  ,
  reason        ,
  now        ,
)          {
  const entry               = { at: now, kind, reason }
  return {
    ...session,
    status: kind === 'L3' ? 'stopped' : 'paused',
    interruptions: [...session.interruptions, entry],
    cursor: { ...session.cursor, phase: kind === 'L3' ? 'emergency' : 'paused' },
  }
}

/**
 * 恢复。
 * 不补播、不提示遗漏，直接从当前应处位置继续。
 */
export function resume(
  plan             ,
  session         ,
  now        ,
)          {
  const idx = indexAt(plan, now)
  const ev = plan.events[idx]

  const interruptions = session.interruptions.slice()
  const last = interruptions[interruptions.length - 1]
  if (last && last.resumedAt === undefined) {
    interruptions[interruptions.length - 1] = { ...last, resumedAt: now }
  }

  const resumed          = {
    ...session,
    status: 'running',
    interruptions,
    cursor: {
      unitIndex: idx,
      phase: ev && now < ev.start ? 'armed' : 'active',
      enteredAt: ev?.start ?? now,
      elapsedInUnit: ev ? Math.max(0, Math.round((now - ev.start) / 1000)) : 0,
    },
  }

  // 再走一次 tick，把跨过的单元标为略过
  return tick(plan, resumed, now)
}

/** 结束会话 */
export function finish(session         , now        )          {
  return {
    ...session,
    status: 'completed',
    endedAt: now,
    cursor: { ...session.cursor, phase: 'completed' },
  }
}

/** 静默结算：只算数字，不生成任何话 */
export function summarize(session         )   
                 
              
                 
                    
                     
  {
  const end = session.endedAt ?? Date.now()
  const minutes = Math.max(0, Math.round((end - session.startedAt) / 60000))
  return {
    minutes,
    done: session.completedUnits.length,
    skipped: session.skippedUnits.length,
    sitMinutes: session.stats.sitMinutes,
    walkMinutes: session.stats.walkMinutes,
  }
}
