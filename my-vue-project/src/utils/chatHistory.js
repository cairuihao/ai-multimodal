// 聊天上下文与本地缓存：最多保留最近 20 条消息，避免上下文过长
export const MAX_CONTEXT_MESSAGES = 20

const CACHE_PREFIX = 'ai_multimodal_chat_messages_'
const CLEARED_PREFIX = 'ai_multimodal_chat_cleared_'

const cacheKey = (sessionId) => `${CACHE_PREFIX}${sessionId}`
const clearedKey = (sessionId) => `${CLEARED_PREFIX}${sessionId}`

/**
 * 构建请求用的 messages 数组
 * role 仅允许 user / assistant / system（页面内 ai 统一映射为 assistant）
 */
export const buildMessages = (messages = []) =>
  messages
    .filter(
      (item) =>
        item && item.content && !item.error && ['user', 'ai', 'assistant', 'system'].includes(item.role)
    )
    .map((item) => ({
      role: item.role === 'ai' ? 'assistant' : item.role,
      content: item.content
    }))
    .slice(-MAX_CONTEXT_MESSAGES)

// 读取本地聊天记录；无记录返回 null
export const loadLocalMessages = (sessionId) => {
  if (!sessionId) return null
  try {
    const raw = localStorage.getItem(cacheKey(sessionId))
    if (!raw) return null
    const list = JSON.parse(raw)
    return Array.isArray(list) ? list : null
  } catch {
    return null
  }
}

// 写入本地聊天记录（截取最近 20 条，剔除失败/空消息与流式状态）
export const saveLocalMessages = (sessionId, messages = []) => {
  if (!sessionId) return
  const persisted = messages
    .filter((item) => item && !item.error && (item.content || item.thinking || item.role === 'user'))
    .slice(-MAX_CONTEXT_MESSAGES)
    .map((item) => ({
      id: item.id,
      role: item.role,
      content: item.content || '',
      thinking: item.thinking || '',
      mode: item.mode || 'quick',
      time: item.time,
      favorite: Boolean(item.favorite)
    }))
  localStorage.setItem(cacheKey(sessionId), JSON.stringify(persisted))
}

// 清空本地聊天记录并打上清空标记（刷新后不再回填服务端历史）
export const clearLocalMessages = (sessionId) => {
  if (!sessionId) return
  localStorage.removeItem(cacheKey(sessionId))
  localStorage.setItem(clearedKey(sessionId), '1')
}

// 是否已被本地清空
export const isClearedLocally = (sessionId) =>
  Boolean(sessionId) && localStorage.getItem(clearedKey(sessionId)) === '1'

// 有新消息写入时复位清空标记
export const resetClearedFlag = (sessionId) => {
  if (sessionId) localStorage.removeItem(clearedKey(sessionId))
}

// 删除会话时一并清除本地缓存与标记
export const dropLocalMessages = (sessionId) => {
  if (!sessionId) return
  localStorage.removeItem(cacheKey(sessionId))
  localStorage.removeItem(clearedKey(sessionId))
}
