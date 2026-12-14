import { defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import { useChatStore } from '@/stores/chat'
import { useAuthStore } from '@/stores/auth'
import { createSession, getSessionList, updateSessionName, deleteSession } from '@/api/session'
import { createNote, deleteNote } from '@/api/notes'

// 左侧栏三个内容模块：路由、会话类型和展示配置集中管理
export const WORKSPACE_MODULES = {
  chat: {
    path: '/chat',
    type: 'CHAT',
    label: '对话',
    recentLabel: '最近对话',
    createText: '新建对话',
    creatingText: '创建中...',
    defaultTitle: '新会话'
  },
  notebook: {
    path: '/notebook',
    type: 'NOTE',
    label: '笔记',
    recentLabel: '最近笔记',
    createText: '新建笔记',
    creatingText: '创建中...',
    defaultTitle: '未命名笔记'
  },
  aiStudio: {
    path: '/aiStudio',
    type: 'IMAGE',
    label: '绘画',
    recentLabel: '最近绘画',
    createText: '新建绘画',
    creatingText: '创建中...',
    defaultTitle: '新绘画'
  }
}

const toWorkspaceItem = (session) => ({
  id: session.session_id,
  title: session.name,
  type: session.type,
  model: session.model,
  updatedAt: session.create_time,
  content: '',
  loaded: false,
  saving: false
})

const activeStorageKey = (moduleKey) => `ai_workspace_${moduleKey}_active_id`

export const useWorkspaceStore = defineStore('workspace', () => {
  const chatStore = useChatStore()
  const authStore = useAuthStore()

  const currentModule = ref('chat')
  // 每个模块独立缓存列表和选中 ID，切换路由时不会互相覆盖
  const moduleCache = reactive({
    chat: { items: [], activeId: '' },
    notebook: { items: [], activeId: '' },
    aiStudio: { items: [], activeId: '' }
  })
  const loaded = reactive({ chat: false, notebook: false, aiStudio: false })
  const loading = reactive({ chat: false, notebook: false, aiStudio: false })
  const loadingPromises = { chat: null, notebook: null, aiStudio: null }

  const currentItems = computed(() => moduleCache[currentModule.value]?.items || [])
  const currentActiveId = computed(() => moduleCache[currentModule.value]?.activeId || '')
  const activeItem = computed(
    () => currentItems.value.find((item) => item.id === currentActiveId.value) || null
  )

  // 聊天 Store 仍是聊天业务的数据源，这里只同步列表引用和选中状态
  watch(
    () => chatStore.conversations,
    (list) => {
      moduleCache.chat.items = list
    },
    { immediate: true }
  )
  watch(
    () => chatStore.activeId,
    (id) => {
      moduleCache.chat.activeId = id || ''
    },
    { immediate: true }
  )

  const persistActiveId = (moduleKey, id) => {
    if (!id) {
      localStorage.removeItem(activeStorageKey(moduleKey))
      return
    }
    localStorage.setItem(activeStorageKey(moduleKey), id)
  }

  const readActiveId = (moduleKey) => localStorage.getItem(activeStorageKey(moduleKey)) || ''

  // 根据路由同步当前模块，未知路径返回 null，由页面自行处理
  const syncFromRoute = (path) => {
    const entry = Object.entries(WORKSPACE_MODULES).find(([, config]) => config.path === path)
    if (!entry) return null
    currentModule.value = entry[0]
    return entry[0]
  }

  const resolveActiveId = (moduleKey) => {
    const cache = moduleCache[moduleKey]
    const savedId = readActiveId(moduleKey)
    const targetId = cache.items.some((item) => item.id === savedId)
      ? savedId
      : cache.items.some((item) => item.id === cache.activeId)
        ? cache.activeId
        : cache.items[0]?.id || ''

    cache.activeId = targetId
    persistActiveId(moduleKey, targetId)
    return targetId
  }

  // 选中列表项：聊天需要同步加载消息，其他模块只记录选中状态
  const selectItem = async (moduleKey, id) => {
    const cache = moduleCache[moduleKey]
    if (!cache || !cache.items.some((item) => item.id === id)) return

    cache.activeId = id
    persistActiveId(moduleKey, id)

    if (moduleKey === 'chat') {
      await chatStore.selectConversation(id)
    }
  }

  // 加载模块列表；已加载时直接恢复缓存选中项，避免重复请求
  const ensureModule = async (moduleKey) => {
    if (!moduleCache[moduleKey]) return
    if (loadingPromises[moduleKey]) return loadingPromises[moduleKey]

    if (loaded[moduleKey]) {
      const targetId = resolveActiveId(moduleKey)
      if (moduleKey === 'chat' && targetId && targetId !== chatStore.activeId) {
        await chatStore.selectConversation(targetId)
      }
      return
    }

    loading[moduleKey] = true
    loadingPromises[moduleKey] = (async () => {
      try {
        if (moduleKey === 'chat') {
          await chatStore.loadConversations()
          moduleCache.chat.items = chatStore.conversations
          moduleCache.chat.activeId = chatStore.activeId
        } else {
          const config = WORKSPACE_MODULES[moduleKey]
          const data = await getSessionList({ type: config.type, page: 1, limit: 100 })
          moduleCache[moduleKey].items = (data.sessions || []).map(toWorkspaceItem)
        }

        const targetId = resolveActiveId(moduleKey)
        if (moduleKey === 'chat' && targetId && targetId !== chatStore.activeId) {
          await chatStore.selectConversation(targetId)
        }
        loaded[moduleKey] = true
      } finally {
        loading[moduleKey] = false
        loadingPromises[moduleKey] = null
      }
    })()

    return loadingPromises[moduleKey]
  }

  // 新建模块内容：笔记调用笔记接口，绘画调用会话接口，聊天复用聊天 Store
  const createItem = async (moduleKey = currentModule.value) => {
    const config = WORKSPACE_MODULES[moduleKey]
    if (!config) throw new Error('未知模块')

    if (moduleKey === 'chat') {
      const conversation = await chatStore.createConversation()
      moduleCache.chat.activeId = conversation.id
      persistActiveId('chat', conversation.id)
      return conversation
    }

    if (moduleKey === 'notebook') {
      const userId = authStore.userInfo?.user_id
      if (!userId) throw new Error('请先登录后再创建笔记')

      const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      const note = await createNote({
        sessionId,
        userId,
        noteData: { title: config.defaultTitle, content: '' }
      })
      const item = {
        ...toWorkspaceItem({
          session_id: note.session_id,
          name: note.title,
          type: 'NOTE',
          create_time: note.created_time
        }),
        content: note.content || '',
        loaded: true,
        updatedAt: note.updated_time
      }
      moduleCache.notebook.items.unshift(item)
      moduleCache.notebook.activeId = item.id
      persistActiveId('notebook', item.id)
      return item
    }

    const session = await createSession({ type: config.type, name: config.defaultTitle })
    const item = toWorkspaceItem(session)
    moduleCache.aiStudio.items.unshift(item)
    moduleCache.aiStudio.activeId = item.id
    persistActiveId('aiStudio', item.id)
    return item
  }

  // 更新列表项标题，聊天与笔记共用会话重命名接口
  const renameItem = async (moduleKey, id, title) => {
    if (moduleKey === 'chat') return chatStore.renameConversation(id, title)
    const session = await updateSessionName(id, title)
    const item = moduleCache[moduleKey].items.find((entry) => entry.id === id)
    if (item) item.title = session.name
    return session
  }

  // 删除模块内容，并按照“缓存优先、无效则第一项”的规则恢复选中
  const removeItem = async (moduleKey, id) => {
    if (moduleKey === 'chat') {
      await chatStore.removeConversation(id)
      return
    }

    if (moduleKey === 'notebook') {
      await deleteNote(id)
    } else {
      await deleteSession(id)
    }
    const cache = moduleCache[moduleKey]
    cache.items = cache.items.filter((item) => item.id !== id)
    if (cache.activeId === id) {
      const nextId = resolveActiveId(moduleKey)
      if (moduleKey === 'chat' && nextId) await chatStore.selectConversation(nextId)
    }
  }

  return {
    currentModule,
    moduleCache,
    loaded,
    loading,
    currentItems,
    currentActiveId,
    activeItem,
    syncFromRoute,
    ensureModule,
    selectItem,
    createItem,
    renameItem,
    removeItem
  }
})
