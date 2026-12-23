/**
 * 历史页：列表、趋势、详情入口与录音存储（Web 端）
 *
 * 与 notes-domain 协作：手记面板与录音清理的逻辑在那边，
 * 这里只负责呈现与接线。
 */
import { MAX_AUDIO_COUNT } from '../../../packages/core/src/index.js'
import {
  historyDetail, historyRows, sparkline, trendView,
} from '../../../packages/ui/src/history.js'
import { storageView } from '../../../packages/ui/src/notes.js'
import { archiveView } from '../../../packages/ui/src/screens.js'
                                                                                
import { renderDetail } from './detail-view.js'
import {
  bindReview, currentTarget, getReview, openReview,
  practiceSummaryView, reviewPanelHtml, toggleCarryNow,
} from './review-domain.js'

                                 
             
                         
                      
                         
                  
                                  
                      
                                
                 
                        
                                     
                       
                
                            
 

export function renderArchivePage(ctx                )         {
  const entries = ctx.history
  const trend = trendView(entries)
  const rows = historyRows(entries)

  // 详情：选中的那一次
  const selected = ctx.selectedHistoryId
    ? entries.find((e) => e.id === ctx.selectedHistoryId)
    : undefined
  const detail = historyDetail(selected)

  const trendBlock = trend.available
    ? `<div class="trend">
        ${trend.series
          .map((s) => {
            const line = sparkline(s.values)
            return `<div class="trend-row">
              <span class="trend-label">${ctx.esc(s.label)}</span>
              <svg class="spark" viewBox="0 0 ${line.width} ${line.height}" preserveAspectRatio="none">
                <path d="${line.d}" fill="none" stroke="currentColor" stroke-width="1.2" />
              </svg>
              <span class="trend-range">${s.min}${s.unit} – ${s.max}${s.unit}</span>
            </div>`
          })
          .join('')}
        <div class="trend-sum">
          ${trend.summary.map((s) => `<span><i>${ctx.esc(s.label)}</i>${ctx.esc(s.value)}</span>`).join('')}
        </div>
        <div class="setup-note">${trend.labels.map((l) => ctx.esc(l)).join('  ')}</div>
      </div>`
    : `<div class="empty small">${ctx.esc(trend.hint)}</div>`

  const listBlock = rows.length
    ? rows
        .map(
          (r) => `<div class="hrow ${r.id === selected ? 'sel' : ''}" data-hid="${r.id}">
            <span class="hd">${ctx.esc(r.date)}</span>
            <span class="ht">${ctx.esc(r.time)}</span>
            <span class="hm">${r.minutes} 分</span>
            <span class="hs">${ctx.esc(r.units)} 单元</span>
            <span class="hg">${ctx.esc(r.grade)}</span>
          </div>`,
        )
        .join('')
    : '<div class="empty small">尚无记录</div>'

  const detailBlock = detail
    ? renderDetail(
        { notes: ctx.notes         , esc: ctx.esc },
        selected ,
        detail,
      )
    : ''

  const notePanel = ctx.notePanelHtml

  // 录音存储：只在超出上限时提示，平时不打扰
  const storage = storageView(ctx.notes         , MAX_AUDIO_COUNT)
  const storageBlock = storage.overLimit
    ? `<div class="sec-sub">录音存储</div>
      <div class="notecap">${ctx.esc(storage.notice ?? '')}</div>
      <div class="storage-list">
        ${storage.removable
          .map(
            (r) => `<div class="storage-row">
              <span class="sr-label">${ctx.esc(r.label)}</span>
              <button class="ghost" data-rm-audio="${ctx.esc(r.audioId)}">删除</button>
            </div>`,
          )
          .join('')}
      </div>`
    : ''

  // 「记一笔」入口：列表态记本次；详情态补记这一回
  const noteEntry = `<div class="note-entry">
      <button class="ghost" id="btn-note-open">${detail ? '记这一笔' : '记一笔'}</button>
      <span class="note-entry-hint">感受　困惑　问题　体验　自评</span>
    </div>`

  // 「请师傅点评」入口：有心得才评得出来
  const tid = currentTarget()
  const hasNote = Boolean(tid && ctx.notes[tid])
  const reviewed = tid ? getReview(tid) : undefined
  const reviewEntry = hasNote
    ? `<div class="note-entry">
        <button class="ghost" id="btn-review-open">${reviewed ? '重请点评' : '请师傅点评'}</button>
        <span class="note-entry-hint">阿藏按你的记录选一位最对口的人物</span>
      </div>`
    : ''

  // 功夫账：日积月累，只记自己的事
  const pv = practiceSummaryView()
  const practiceBlock = pv.reviews === '0 篇'
    ? ''
    : `<div class="sec-sub">功夫账</div>
      <div class="archive-grid">
        <div class="stat"><div class="n">${pv.reviews}</div><div class="l">点评</div></div>
        <div class="stat"><div class="n">${pv.days}</div><div class="l">天数</div></div>
        <div class="stat"><div class="n">${pv.streak}</div><div class="l">连续</div></div>
      </div>
      ${pv.topTopics.length
        ? `<div class="notecap">常出现的题目：${pv.topTopics.map((t) => `${t.topic}（${t.count}）`).join('　')}</div>`
        : ''}
      ${pv.pending.length
        ? `<div class="sec-sub">上次留下</div>
          ${pv.pending
            .map(
              (t) => `<div class="storage-row">
                <span class="sr-label">${ctx.esc(t.text)}</span>
                <button class="ghost" data-carry="${ctx.esc(t.id)}">勾掉</button>
              </div>`,
            )
            .join('')}`
        : ''}
      <div class="setup-note">${ctx.esc(pv.note)}</div>`

  const thisSession = ctx.session
    ? (() => {
        const v = archiveView(ctx.session)
        return `<div class="archive-grid">
          <div class="stat"><div class="n">${v.minutes}</div><div class="l">分钟</div></div>
          <div class="stat"><div class="n">${v.sitMinutes}</div><div class="l">静坐</div></div>
          <div class="stat"><div class="n">${v.walkMinutes}</div><div class="l">行香</div></div>
          <div class="stat"><div class="n">${v.bells}</div><div class="l">磬钟</div></div>
        </div>`
      })()
    : ''

  return `
    <div class="sec-title">禅修历史</div>
    ${detailBlock}
    ${detail ? `${noteEntry}${reviewEntry}${notePanel}${reviewPanelHtml()}` : ''}
    ${detail ? '' : `<div class="sec-sub">本次</div>
    ${thisSession}
    ${noteEntry}
    ${reviewEntry}
    ${notePanel}
    ${reviewPanelHtml()}`}
    <div class="sec-sub">历次</div>
    ${listBlock}
    <div class="sec-sub">趋势</div>
    ${trendBlock}
    ${practiceBlock}
    <div class="setup-note">这些记录只存在你的设备上。评估依《止观》诸部所立标准，静默记录，不作比较。</div>
    ${storageBlock}
    <button class="ghost danger-text" id="btn-clear">清除本地数据</button>`
}

/** 历史页的事件绑定 */
                                     
                   
                                       
              
                              
             
                         
               
                      
                       
                      
               
                                        
                 
                      
 

export function bindArchivePage(ctx                    )       {
  ctx.view.querySelectorAll('[data-hid]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.select((el               ).dataset.hid ?? '')
    })
  })
  ctx.$('btn-close-detail')?.addEventListener('click', () => ctx.closeDetail())
  ctx.$('btn-note-open')?.addEventListener('click', () => ctx.openNote())
  ctx.$('btn-review-open')?.addEventListener('click', () => openReview())
  ctx.bindNote()
  bindReview()
  ctx.view.querySelectorAll('[data-carry]').forEach((el) => {
    el.addEventListener('click', () => {
      toggleCarryNow((el               ).dataset.carry ?? '')
    })
  })
  ctx.view.querySelectorAll('[data-rm-audio]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.removeAudio((el               ).dataset.rmAudio ?? '')
    })
  })
  ctx.$('btn-clear')?.addEventListener('click', () => ctx.clearAll())
}
