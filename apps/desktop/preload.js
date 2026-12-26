/**
 * 桌面壳预加载脚本
 *
 * 暴露两样东西：
 *   1. `window.__CHANXIU_DESKTOP__` —— 只读的版本标记，供冒烟断言；
 *   2. `window.chanxiuTts` —— 原生语音桥（与安卓／iOS／鸿蒙同一签名）。
 *
 * 语音桥为何要在桌面也做一份：Chromium 的 `speechSynthesis` 虽可用，
 * 但**念不出「唱诵节奏」**（慢一线、低半度、句读留白）——
 * 那不是语速滑块的事，是文本与音高的事。故桌面用系统 `say` 命令
 * 逐句念，句间自行留白，与另三端同一套规则。
 *
 * 页面侧的其它能力（MediaRecorder 录音／IndexedDB 存储／Web Audio）
 * 在 Chromium 中皆可用，无需桥。
 */
const { contextBridge, ipcRenderer } = require('electron')

/** 念诵时语速再乘的系数（与安卓、iOS、鸿蒙同一值） */
const CHANT_RATE = 0.85

/** 唱诵节奏：句读处拉开留白，语尾稍拖（与另三端同一套规则） */
function chantText(text) {
  return '　' + text
    .replace(/，/g, '，，')
    .replace(/。/g, '。　')
    .replace(/！/g, '！　')
    .replace(/？/g, '？　')
}

/**
 * 语音桥：把请求转给主进程（主进程才有 child_process，能调系统 `say`）。
 */
const tts = {
  speak(text, rate, chant) {
    ipcRenderer.send('chanxiu-tts-speak', String(text ?? ''), Number(rate) || 1, Boolean(chant))
  },
  stop() {
    ipcRenderer.send('chanxiu-tts-stop')
  },
}

contextBridge.exposeInMainWorld('__CHANXIU_DESKTOP__', '0.1.1')
contextBridge.exposeInMainWorld('chanxiuTts', tts)
