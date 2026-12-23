#!/usr/bin/env node
/**
 * 假的大模型服务（OpenAI 兼容）——仅供本地演示与截图验证
 *
 * 用途：
 *   - 没装本地模型时，先看看「请他深评」这条路走不走得通
 *   - 截图脚本用它演示完整链路（设置 → 点评 → 深评）
 *
 * 它不是真模型：回复是按格式拼的，但**会读请求里的用户记录**，
 * 把「困惑」原样带回来，方便核对链路是否把内容送到了。
 *
 * 用法：node scripts/fake-llm.mjs [端口]
 */
import { createServer } from 'node:http'

const PORT = Number(process.argv[2] ?? 4174)

/** 从请求里把用户写的那一条捞出来（用于回话） */
function pickConfusion(text) {
  const m = /(困惑|问题)：([^\n]+)/.exec(text)
  return m ? m[2].trim() : ''
}

function replyFor(text) {
  // 连通性测试
  if (text.includes('只回一个字')) return '好'

  const confusion = pickConfusion(text)
  const topic = confusion || '这一场的心念'

  return `【有问题的地方】
1. 你写「${topic}」——这一条是本场最实在的病根，先认它，不绕。
2. 昏沉与走神常常是一件事：心一松，念头就散。散了就拉回来，不必自责（T0099《杂阿含经》）。

【怎么办】
1. 下次先调身再调息：坐前把呼吸压到腹式起伏，肩松、舌抵上腭。
2. 走神时不追它，只在心里说一句「这是念头，不是我」，然后回到呼吸（T2076《景德传灯录》洞山章）。

【做得好的地方】
1. 你把心里的话写下来了——肯写下来的人，功夫长得快。

【材料未及】
1. 你提到的「${topic}」这一路，所选人物的材料里没有对得上的语料，这里不下断语。`
}

const server = createServer((req, res) => {
  // 浏览器是跨源调用（页面在 4173，服务在别的端口），须放行并应答预检
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    let body = {}
    try { body = JSON.parse(raw) } catch { /* 留空 */ }
    const msgs = Array.isArray(body.messages) ? body.messages : []
    const text = msgs.map((m) => m.content ?? '').join('\n')
    const content = replyFor(text)
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({
      id: 'fake-llm',
      model: body.model ?? 'fake',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      usage: { prompt_tokens: text.length, completion_tokens: content.length, total_tokens: text.length + content.length },
    }))
  })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`假模型服务已启动：http://127.0.0.1:${PORT}/v1`)
})
