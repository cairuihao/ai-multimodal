// AI 写作接口封装
// ------------------------------------------------------------------
// 对接后端 SSE 端点：POST /api/v1/notes/ai-assist/stream
// 入参：operation_type?（polish / summary / translate / continue）、content（必传）
// 出参：text/event-stream，逐帧 data: { status, data:{ content, type } }
//       结束帧 data: { status:0, data:{ status:'completed' } }
//       错误帧 data: { status:1, msg }
// streamAiWrite 支持增量回调 onDelta 与 AbortSignal 中断，便于弹窗实时预览。
// ------------------------------------------------------------------

const BASE = import.meta.env.VITE_API_BASE_URL || ''

// 前端动作 → 后端 operation_type（'custom' 不传 operation_type，走自由指令）
export const ACTION_TO_OP = {
  continue: 'continue',
  polish: 'polish',
  summarize: 'summary',
  translate: 'translate'
}

/**
 * 流式调用 AI 写作接口
 * @param {object} payload
 * @param {string} [payload.operation_type] 后端操作类型
 * @param {string} payload.content 发送给模型的完整内容（已拼接指令与上下文）
 * @param {AbortSignal} [payload.signal] 中断信号
 * @param {(text:string)=>void} [payload.onDelta] 每收到一段回答增量时回调
 * @returns {Promise<string>} 生成的完整文本
 */
export const streamAiWrite = async ({ operation_type, content, signal, onDelta } = {}) => {
  const body = {}
  if (operation_type) body.operation_type = operation_type
  body.content = content || ''

  let res
  try {
    res = await fetch(`${BASE}/api/v1/notes/ai-assist/stream`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    })
  } catch (error) {
    // 用户主动中断（AbortController.abort）
    if (error?.name === 'AbortError') {
      const e = new Error('已中断生成')
      e.name = 'AbortError'
      throw e
    }
    throw error
  }

  if (!res.ok) {
    if (res.status === 401) throw new Error('登录状态已失效，请重新登录')
    throw new Error(`请求失败（HTTP ${res.status}）`)
  }
  if (!res.body) throw new Error('当前浏览器不支持流式响应')

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let fullText = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      // SSE 以空行分隔事件帧
      const frames = buffer.split('\n\n')
      buffer = frames.pop() || ''

      for (const frame of frames) {
        const line = frame.split('\n').find((item) => item.startsWith('data:'))
        if (!line) continue
        const payload = line.slice(5).trim()
        if (!payload) continue

        let json
        try {
          json = JSON.parse(payload)
        } catch {
          continue
        }

        // 错误帧：{ status: 1, msg }
        if (json.status !== 0) {
          throw new Error(json.msg || 'AI 生成失败')
        }

        const data = json.data || {}
        if (data.status === 'completed') return fullText
        if (data.type === 'answer' && typeof data.content === 'string') {
          fullText += data.content
          onDelta?.(data.content)
        }
      }
    }
  } catch (error) {
    if (error?.name === 'AbortError') {
      const e = new Error('已中断生成')
      e.name = 'AbortError'
      throw e
    }
    throw error
  }

  return fullText
}
