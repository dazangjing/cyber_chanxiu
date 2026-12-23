/**
 * 平台能力契约
 *
 * ADR-007：逻辑在 core，能力在 platform。
 *
 * 本目录只定义「各端要实现什么」，不含实现。
 * 四端（web / android / ios / desktop）行为必须一致：
 *
 *   录音开始 → 停止得到 Blob 与时长
 *   转写开始 → 停止得到文本（失败则 ok=false，不抛错）
 *   音频按 id 存取
 *
 * 降级规则（core 统一处理，各端只需如实上报 supported）：
 *   - recorder.supported === false  → 只显示文字输入
 *   - transcriber.supported === false → 录音仍可保存，转写留空
 *   - 转写运行时失败 → transcriptStatus = 'failed'，不打扰用户
 */

             
                                                                            
             
                             

             
                                                    
                             

/**
 * 平台能力集合。
 *
 * App 启动时构造一次，注入到 core 的逻辑里。
 */
                                       
                         
                          
                       
                        
                        
 

/** 能力不可用时的空实现（保证 core 无需判空） */
export function nullRecorder()                {
  return {
    supported: false,
    async start() {
      throw new Error('不支持录音')
    },
    async stop() {
      throw new Error('不支持录音')
    },
    cancel() {},
  }
}

export function nullTranscriber()              {
  return {
    supported: false,
    realtime: false,
    async start() {
      throw new Error('不支持转写')
    },
    async stop() {
      return { text: '', ok: false, reason: '不支持转写' }
    },
    cancel() {},
  }
}

/** 无音频存储时的空实现（内存暂存） */
export function memoryBlobStore()            {
  const mem = new Map              ()
  return {
    async put(id, blob) {
      mem.set(id, blob)
    },
    async get(id) {
      return mem.get(id) ?? null
    },
    async remove(id) {
      mem.delete(id)
    },
    async list() {
      return [...mem.keys()]
    },
    async usage() {
      let n = 0
      for (const b of mem.values()) n += b.size
      return n
    },
  }
}

/** 无精确闹钟能力时的空实现（页面内定时器兜底） */
export function nullExactAlarm()             {
  return {
    async schedule() {
      /* 不支持：交给页面内定时器 */
    },
    async cancel() {},
    async cancelAll() {},
  }
}
