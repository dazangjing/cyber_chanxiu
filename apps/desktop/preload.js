/**
 * 桌面壳预加载脚本
 *
 * 不注入任何能力桥——页面自带 Web 平台能力层
 * （MediaRecorder / IndexedDB / Web Audio 在 Chromium 中均可用）。
 * 仅暴露一个只读的版本标记，供冒烟断言。
 */
window.__CHANXIU_DESKTOP__ = '0.1.1'
