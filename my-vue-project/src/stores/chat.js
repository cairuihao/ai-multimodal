import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getSessionList,
  getSessionDetail,
  createSession,
  updateSessionName,
  deleteSession
} from '@/api/session'
import { streamChat, collectChats, cancelCollect, getCollections } from '@/api/chat'
import {
  buildMessages,
  loadLocalMessages,
  saveLocalMessages,
  clearLocalMessages,
  isClearedLocally,
  resetClearedFlag,
  dropLocalMessages
} from '@/utils/chatHistory'

// 当前选中会话 ID 的本地缓存键：刷新页面后据此恢复选中状态
const ACTIVE_SESSION_KEY = 'ai_multimodal_active_session_id'
// 对话模式缓存键：quick 快速对话 / deep 深度思考
const CHAT_MODE_KEY = 'ai_multimodal_chat_mode'

// 列表项：把后端 Session 结构转成页面使用的会话对象
const toConversation = (session) => ({
  id: session.session_id,
  title: session.name,
  type: session.type,
  model: session.model,
  messageCount: session.message_count ?? 0,
  noteCount: session.note_count ?? 0,
  updatedAt: session.create_time,
  messages: [],
  // 后端分页状态：desc 排序下 page 1 = 最新一页
  paging: { page: 0, totalPages: 0, total: 0, hasMore: false }
})

// 每页聊天记录数（1 条记录 = 用户提问 + AI 回复）
const PAGE_SIZE = 10

// 聊天记录：一条记录拆成「用户提问 + AI 回复」两条消息
// responseId 是收藏接口的入参（chat_data.response_id），recordId 用于和收藏列表对齐
const toMessages = (records = []) => {
  const list = []
  records.forEach((record) => {
    if (record.request_text) {
      list.push({
        id: `${record.id}-q`,
        recordId: record.id,
        role: 'user',
        content: record.request_text,
        time: record.create_time,
        favorite: false
      })
    }
    if (record.response_text) {
      list.push({
        id: `${record.id}-a`,
        recordId: record.id,
        responseId: record.response_id || '',
        role: 'ai',
        content: record.response_text,
        thinking: record.think_text || '',
        mode: record.think_text ? 'deep' : 'quick',
        time: record.create_time,
        favorite: Boolean(record.is_collect)
      })
    }
  })
  return list
}

export const useChatStore = defineStore('chat', () => {
  const conversations = ref([])
  const activeId = ref('')
  const listLoaded = ref(false)
  // 对话模式与流式状态
  const mode = ref(localStorage.getItem(CHAT_MODE_KEY) === 'deep' ? 'deep' : 'quick')
  const streaming = ref(false)
  // 会话消息加载状态（用于首屏占位提示）
  const messagesLoading = ref(false)
  // 向上加载更早消息的加载状态
  const loadingMore = ref(false)
  // 收藏列表（问答弹窗数据源）
  const collections = ref([])
  const collectionsLoading = ref(false)
  let controller = null

  const activeConversation = computed(
    () => conversations.value.find((item) => item.id === activeId.value) || null
  )
  const activeMessages = computed(() => activeConversation.value?.messages || [])
  // 是否还有更早的历史消息可加载
  const hasMoreMessages = computed(() => Boolean(activeConversation.value?.paging?.hasMore))

  // 加载会话消息：从后端取「最新一页」（desc），反转成时间正序展示
  const loadMessages = async (id) => {
    const target = conversations.value.find((item) => item.id === id)
    if (target) {
      target.paging = { page: 0, totalPages: 0, total: 0, hasMore: false }
    }

    // 已清空：不回填服务端历史
    if (isClearedLocally(id)) {
      if (target) target.messages = []
      return []
    }

    try {
      const data = await getSessionDetail(id, { page: 1, limit: PAGE_SIZE, order: 'desc' })
      const records = [...(data.chat_records || [])].reverse()
      const list = toMessages(records)
      if (target) {
        target.messages = list
        if (data.session?.name) target.title = data.session.name
        target.paging = {
          page: 1,
          totalPages: data.pagination?.total_pages ?? 0,
          total: data.pagination?.total ?? records.length,
          hasMore: Boolean(data.pagination?.has_next)
        }
      }
      // 本地只保留最近 20 条，作为多轮对话的上下文缓存
      saveLocalMessages(id, list)
      return list
    } catch (error) {
      // 接口异常时退回本地缓存，避免白屏
      const cached = loadLocalMessages(id)
      if (target && cached) target.messages = cached
      throw error
    }
  }

  // 向上滚动加载更早的一页（desc 分页的下一页）
  const loadOlderMessages = async () => {
    const conversation = activeConversation.value
    if (!conversation || loadingMore.value || messagesLoading.value) return
    const paging = conversation.paging
    if (!paging?.hasMore) return

    loadingMore.value = true
    try {
      const nextPage = paging.page + 1
      const data = await getSessionDetail(conversation.id, {
        page: nextPage,
        limit: PAGE_SIZE,
        order: 'desc'
      })
      const records = [...(data.chat_records || [])].reverse()
      const older = toMessages(records)
      // 按消息 id 去重后前置，避免与已加载内容重复
      const existing = new Set(conversation.messages.map((item) => item.id))
      const fresh = older.filter((item) => !existing.has(item.id))
      conversation.messages.unshift(...fresh)
      conversation.paging = {
        page: nextPage,
        totalPages: data.pagination?.total_pages ?? paging.totalPages,
        total: data.pagination?.total ?? paging.total,
        hasMore: Boolean(data.pagination?.has_next)
      }
      // 上下文缓存仍只保留最近 20 条
      saveLocalMessages(conversation.id, conversation.messages)
    } finally {
      loadingMore.value = false
    }
  }

  // 选中会话：记录到本地缓存，并加载该会话的聊天记录
  const selectConversation = async (id) => {
    if (!id) return
    activeId.value = id
    localStorage.setItem(ACTIVE_SESSION_KEY, id)
    messagesLoading.value = true
    try {
      await loadMessages(id)
    } catch {
      // 会话可能已被删除或无权访问，保持列表可用即可
    } finally {
      messagesLoading.value = false
    }
  }

  // 页面初始化：加载会话列表，并按本地缓存恢复选中（无缓存则选中首个）
  const loadConversations = async () => {
    const data = await getSessionList({ page: 1, limit: 100 })
    conversations.value = (data.sessions || []).map(toConversation)
    listLoaded.value = true

    const savedId = localStorage.getItem(ACTIVE_SESSION_KEY)
    const targetId = conversations.value.some((item) => item.id === savedId)
      ? savedId
      : conversations.value[0]?.id || ''

    if (targetId) await selectConversation(targetId)
    else activeId.value = ''
  }

  // 新建会话：创建成功后插入列表顶部并默认选中
  const createConversation = async () => {
    const session = await createSession({ type: 'CHAT', name: '新会话' })
    const conversation = toConversation(session)
    conversations.value.unshift(conversation)
    activeId.value = conversation.id
    localStorage.setItem(ACTIVE_SESSION_KEY, conversation.id)
    return conversation
  }

  // 重命名会话主题
  const renameConversation = async (id, title) => {
    const next = (title || '').trim()
    if (!next) return false
    const session = await updateSessionName(id, next)
    const target = conversations.value.find((item) => item.id === id)
    if (target) target.title = session.name
    return true
  }

  // 删除会话：若删除的是当前会话，则默认选中首个会话
  const removeConversation = async (id) => {
    await deleteSession(id)
    dropLocalMessages(id)
    conversations.value = conversations.value.filter((item) => item.id !== id)

    if (activeId.value !== id) return

    const nextId = conversations.value[0]?.id || ''
    activeId.value = nextId
    if (nextId) {
      localStorage.setItem(ACTIVE_SESSION_KEY, nextId)
      await selectConversation(nextId)
    } else {
      localStorage.removeItem(ACTIVE_SESSION_KEY)
    }
  }

  // 导出前获取消息：已加载则复用，否则实时拉取详情
  const fetchMessagesForExport = async (id) => {
    const target = conversations.value.find((item) => item.id === id)
    if (target && target.messages.length) return target.messages
    const data = await getSessionDetail(id, { page: 1, limit: 100 })
    return toMessages(data.chat_records)
  }

  // ---------- 收藏 ----------

  // 按 response_id 同步所有已加载会话里的收藏图标状态
  const applyFavoriteByResponseIds = (responseIds, favorite) => {
    const target = new Set(responseIds.filter(Boolean))
    if (!target.size) return
    conversations.value.forEach((conversation) => {
      conversation.messages.forEach((message) => {
        if (message.responseId && target.has(message.responseId)) {
          message.favorite = favorite
        }
      })
    })
  }

  // 加载收藏列表（问答弹窗）
  const loadCollections = async ({ page = 1, limit = 100 } = {}) => {
    collectionsLoading.value = true
    try {
      const data = await getCollections({ page, limit })
      collections.value = data.collections || []
      return collections.value
    } finally {
      collectionsLoading.value = false
    }
  }

  // 批量收藏选中的回答：成功后立即把对应消息标记为已收藏
  const collectMessages = async (messageIds = []) => {
    const targets = activeMessages.value.filter(
      (message) => messageIds.includes(message.id) && message.responseId
    )
    const skipped = messageIds.length - targets.length
    if (!targets.length) {
      ElMessage.warning('所选回答暂不支持收藏，请刷新会话后重试')
      return { collected: 0, skipped }
    }
    const responseIds = targets.map((message) => message.responseId)
    const data = await collectChats(responseIds)
    applyFavoriteByResponseIds(responseIds, true)
    return { collected: data.collected_count ?? targets.length, skipped }
  }

  // 批量取消收藏选中的回答（也用于单条「已收藏 → 取消收藏」）
  const cancelMessages = async (messageIds = []) => {
    const targets = activeMessages.value.filter(
      (message) => messageIds.includes(message.id) && message.responseId
    )
    if (!targets.length) return { cancelled: 0 }
    const responseIds = targets.map((message) => message.responseId)
    const data = await cancelCollect(responseIds)
    applyFavoriteByResponseIds(responseIds, false)
    collections.value = collections.value.filter(
      (item) => !responseIds.includes(item.response_id)
    )
    return { cancelled: data.cancelled_count ?? responseIds.length }
  }

  // 按收藏批次取消（问答弹窗分组卡片上的取消收藏）
  const cancelCollectionBatch = async (batchId) => {
    const items = collections.value.filter(
      (item) => (item.collect_batch_id || `single-${item.id}`) === batchId
    )
    const responseIds = items.map((item) => item.response_id).filter(Boolean)
    if (!responseIds.length) return 0
    const data = await cancelCollect(responseIds)
    applyFavoriteByResponseIds(responseIds, false)
    collections.value = collections.value.filter(
      (item) => !responseIds.includes(item.response_id)
    )
    return data.cancelled_count ?? responseIds.length
  }

  // 流式回答落库后回填 response_id，保证新回答也能立即收藏
  const syncResponseId = async (sessionId, message) => {
    try {
      const data = await getSessionDetail(sessionId, { page: 1, limit: 1, order: 'desc' })
      const record = data.chat_records?.[0]
      if (record?.response_id) {
        message.responseId = record.response_id
        message.recordId = record.id
      }
    } catch {
      // 回填失败不影响对话，收藏时再提示
    }
  }

  // 发送消息：调用后端 SSE 接口，逐帧写入 AI 消息（打字机效果）
  const sendMessage = async (content) => {
    const text = content.trim()
    const conversation = activeConversation.value
    if (!text || streaming.value) return
    if (!conversation) {
      ElMessage.warning('请先新建一个对话')
      return
    }

    const now = Date.now()
    conversation.messages.push({
      id: `m-${now}`,
      role: 'user',
      content: text,
      time: now,
      favorite: false
    })
    resetClearedFlag(conversation.id)

    // 多轮上下文：包含当前提问在内，取最近 20 条消息作为 messages
    const payloadMessages = buildMessages(conversation.messages)

    // 占位 AI 消息：thinking / content 随流式帧逐步累加
    // 必须用 reactive 包装，否则后续直接改原始对象不会触发视图更新
    const ai = reactive({
      id: `m-${now}-ai`,
      role: 'ai',
      content: '',
      thinking: '',
      mode: mode.value,
      streaming: true,
      time: now,
      favorite: false
    })
    conversation.messages.push(ai)
    conversation.updatedAt = now

    // 首条消息且仍是默认名时，用问题内容自动命名会话
    const shouldAutoRename =
      conversation.title === '新会话' &&
      conversation.messages.filter((item) => item.role === 'user').length === 1

    streaming.value = true
    controller = new AbortController()

    try {
      await streamChat(
        {
          sessionId: conversation.id,
          messages: payloadMessages,
          mode: mode.value,
          signal: controller.signal
        },
        {
          onThinking: (chunk) => {
            ai.thinking += chunk
          },
          onAnswer: (chunk) => {
            ai.content += chunk
          },
          onError: (msg) => {
            ai.error = msg
            ElMessage.error(msg)
          }
        }
      )
    } catch (err) {
      // 用户主动停止时不提示错误
      if (err.name !== 'AbortError') {
        ai.error = err.message || '发送失败，请稍后重试'
        ElMessage.error(ai.error)
      }
    } finally {
      ai.streaming = false
      streaming.value = false
      controller = null
      conversation.updatedAt = Date.now()

      // 本地仅保留最近 20 条作为多轮上下文缓存，界面展示不裁剪
      saveLocalMessages(conversation.id, conversation.messages)

      // 后端落库完成后回填 response_id，保证刚生成的回答也能直接收藏
      if (ai.content) await syncResponseId(conversation.id, ai)

      if (shouldAutoRename && ai.content) {
        renameConversation(conversation.id, text.slice(0, 16)).catch(() => {})
      }
    }
  }

  // 清空当前会话的本地聊天记录，并设置清空标记
  const clearMessages = () => {
    const conversation = activeConversation.value
    if (!conversation || streaming.value) return
    conversation.messages.splice(0, conversation.messages.length)
    clearLocalMessages(conversation.id)
    ElMessage.success('已清空本地聊天记录')
  }

  // 中止当前流式响应
  const stopStreaming = () => {
    controller?.abort()
  }

  // 切换对话模式并持久化
  const setMode = (value) => {
    if (value !== 'quick' && value !== 'deep') return
    mode.value = value
    localStorage.setItem(CHAT_MODE_KEY, value)
  }

  return {
    conversations,
    activeId,
    listLoaded,
    mode,
    streaming,
    messagesLoading,
    loadingMore,
    collections,
    collectionsLoading,
    activeConversation,
    activeMessages,
    hasMoreMessages,
    loadConversations,
    selectConversation,
    loadOlderMessages,
    createConversation,
    renameConversation,
    removeConversation,
    fetchMessagesForExport,
    loadCollections,
    collectMessages,
    cancelMessages,
    cancelCollectionBatch,
    sendMessage,
    stopStreaming,
    setMode,
    clearMessages
  }
})
