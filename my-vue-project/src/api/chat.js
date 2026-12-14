// 对话接口：quick-think / deep-think 均返回 SSE 流
// 使用 fetch + ReadableStream 解析，逐帧回调前端
import { get, post, del } from '@/utils/request'

const BASE = import.meta.env.VITE_API_BASE_URL || ''

const ENDPOINT = {
  quick: '/api/v1/chat/quick-think',
  deep: '/api/v1/chat/deep-think'
}

/**
 * 发起流式对话
 * @param {object} payload
 * @param {string} payload.sessionId 会话 ID（必填）
 * @param {Array<{role:string,content:string}>} payload.messages 对话消息（role: user/assistant/system）
 * @param {'quick'|'deep'} payload.mode 模式
 * @param {AbortSignal} [payload.signal] 中止信号
 * @param {object} handlers
 * @param {(text:string)=>void} [handlers.onThinking] 思维链增量
 * @param {(text:string)=>void} [handlers.onAnswer] 回答增量
 * @param {()=>void} [handlers.onDone] 结束帧
 * @param {(msg:string)=>void} [handlers.onError] 错误帧
 */
export const streamChat = async ({ sessionId, messages, mode = 'quick', signal }, handlers = {}) => {
  const res = await fetch(`${BASE}${ENDPOINT[mode] || ENDPOINT.quick}`, {
    method: 'POST',
    credentials: 'include', // 携带 httpOnly 登录 Cookie
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, messages }),
    signal
  })

  if (!res.ok) {
    if (res.status === 401) throw new Error('登录状态已失效，请重新登录')
    throw new Error(`请求失败（HTTP ${res.status}）`)
  }
  if (!res.body) throw new Error('当前浏览器不支持流式响应')

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  // SSE 以空行分隔事件帧；逐帧解析 data: {...}
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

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

      // 错误帧：{ status: 1|2|3|4, msg }
      if (json.status !== 0) {
        handlers.onError?.(json.msg || '模型服务异常')
        return
      }

      const data = json.data || {}
      if (data.status === 'completed') {
        handlers.onDone?.()
        return
      }
      if (data.type === 'thinking') handlers.onThinking?.(data.content || '')
      else if (data.type === 'answer') handlers.onAnswer?.(data.content || '')
    }
  }

  handlers.onDone?.()
}

// ---------------------------------------------------------------------------
// 聊天记录收藏
// chat_ids 传的是聊天记录的 response_id（不是数据库自增 id）
// ---------------------------------------------------------------------------

// 批量收藏：返回 { batch_id, collected_count, requested_count }
export const collectChats = (chatIds) =>
  post('/api/v1/chat/collect', { chat_ids: chatIds })

// 批量取消收藏：后端 DELETE 支持 query 逗号分隔，返回 { cancelled_count, requested_count }
export const cancelCollect = (chatIds) =>
  del('/api/v1/chat/collect', { chat_ids: chatIds.join(',') })

// 收藏列表：按 collection_time 倒序分页，返回 { collections, pagination }
export const getCollections = (params) => get('/api/v1/chat/collect', params)
