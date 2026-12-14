<template>
  <aside :class="['sidebar', { 'sidebar--collapsed': collapsed }]">
    <!-- 顶部：当前模块新建按钮 + 折叠 -->
    <div class="sidebar__top">
      <button
        v-if="!collapsed"
        class="new-chat"
        :disabled="creating"
        @click="handleCreate"
      >
        <el-icon><component :is="moduleIcon" /></el-icon>
        <span>{{ creating ? moduleConfig.creatingText : moduleConfig.createText }}</span>
      </button>
      <button
        v-else
        class="new-chat new-chat--icon"
        :title="moduleConfig.createText"
        :disabled="creating"
        @click="handleCreate"
      >
        <el-icon><Plus /></el-icon>
      </button>
      <button
        class="toggle"
        :title="collapsed ? '展开面板' : '收起面板'"
        @click="collapsed = !collapsed"
      >
        <el-icon><component :is="collapsed ? Expand : Fold" /></el-icon>
      </button>
    </div>

    <template v-if="!collapsed">
      <p class="recent">{{ moduleConfig.recentLabel }}</p>

      <ul v-if="currentItems.length" class="list">
        <li
          v-for="item in currentItems"
          :key="item.id"
          :class="[
            'list__item',
            { 'list__item--active': item.id === currentActiveId }
          ]"
          @click="selectItem(item.id)"
        >
          <el-icon class="list__icon"><component :is="moduleIcon" /></el-icon>

          <el-input
            v-if="editingId === item.id"
            ref="editInputRef"
            v-model="editingTitle"
            size="small"
            class="list__input"
            @click.stop
            @keyup.enter="saveEdit(item)"
            @blur="saveEdit(item)"
          />

          <template v-else>
            <span class="list__title">{{ item.title || moduleConfig.defaultTitle }}</span>
            <span class="list__time">{{ formatRelativeTime(item.updatedAt) }}</span>
            <span class="list__actions" @click.stop>
              <template v-if="currentModule === 'chat'">
                <el-icon title="重命名" @click="startEdit(item)"><EditPen /></el-icon>
                <el-icon title="下载" @click="downloadConversation(item)"><Download /></el-icon>
              </template>
              <el-icon title="删除" @click="removeItem(item)"><Delete /></el-icon>
            </span>
          </template>
        </li>
      </ul>

      <p v-else class="list-empty">暂无{{ moduleConfig.label }}，点击上方按钮创建</p>

      <!-- 额度展示仅聊天模块保留 -->
      <div v-if="currentModule === 'chat'" class="quota">
        <div class="quota__row">
          <span>本月额度</span>
          <span class="quota__percent">72%</span>
        </div>
        <div class="quota__bar"><i /></div>
        <p class="quota__text">已用 3.6 万 / 5 万字</p>
      </div>
    </template>
  </aside>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ChatDotRound,
  Notebook,
  Picture,
  Plus,
  Fold,
  Expand,
  EditPen,
  Download,
  Delete
} from '@element-plus/icons-vue'
import { useChatStore } from '@/stores/chat'
import { useWorkspaceStore, WORKSPACE_MODULES } from '@/stores/workspace'
import { downloadChatText } from '@/utils/fileUtil'
import { formatRelativeTime } from '@/utils/dateUtil'

const route = useRoute()
const chatStore = useChatStore()
const workspaceStore = useWorkspaceStore()
const collapsed = ref(false)
const creating = ref(false)

const currentModule = computed(() => workspaceStore.currentModule)
const currentItems = computed(() => workspaceStore.currentItems)
const currentActiveId = computed(() => workspaceStore.currentActiveId)
const moduleConfig = computed(() => WORKSPACE_MODULES[currentModule.value])
const moduleIcon = computed(() => {
  if (currentModule.value === 'notebook') return Notebook
  if (currentModule.value === 'aiStudio') return Picture
  return ChatDotRound
})

// 路由变化时同步当前模块，并加载对应模块的独立缓存
watch(
  () => route.path,
  (path) => {
    const moduleKey = workspaceStore.syncFromRoute(path)
    if (moduleKey) workspaceStore.ensureModule(moduleKey).catch(() => {})
  },
  { immediate: true }
)

const selectItem = async (id) => {
  await workspaceStore.selectItem(currentModule.value, id)
}

const handleCreate = async () => {
  if (creating.value) return
  creating.value = true
  try {
    await workspaceStore.createItem(currentModule.value)
  } catch {
    // 错误提示由请求拦截器统一处理
  } finally {
    creating.value = false
  }
}

// ---------- 聊天重命名 / 下载 / 删除 ----------
const editingId = ref('')
const editingTitle = ref('')
const editInputRef = ref(null)

const startEdit = async (item) => {
  editingId.value = item.id
  editingTitle.value = item.title
  await nextTick()
  editInputRef.value?.[0]?.focus?.()
}

const saveEdit = async (item) => {
  if (editingId.value !== item.id) return
  const title = editingTitle.value.trim()
  editingId.value = ''
  if (!title || title === item.title) return
  try {
    await workspaceStore.renameItem('chat', item.id, title)
    ElMessage.success('主题已更新')
  } catch {
    // 错误提示由请求拦截器统一处理
  }
}

const downloadConversation = async (item) => {
  try {
    const messages = await chatStore.fetchMessagesForExport(item.id)
    downloadChatText(item.title, messages)
    ElMessage.success('聊天记录已导出')
  } catch {
    // 错误提示由请求拦截器统一处理
  }
}

const removeItem = async (item) => {
  // 各模块删除提示与成功文案不同，删除动作统一交给 workspace store
  const config = {
    chat: { message: `确定删除「${item.title}」及其聊天记录吗？`, title: '删除对话', success: '已删除' },
    notebook: { message: `确定删除「${item.title}」吗？删除后无法恢复。`, title: '删除笔记', success: '笔记已删除' },
    aiStudio: { message: `确定删除「${item.title}」及其绘画记录吗？删除后无法恢复。`, title: '删除绘画', success: '绘画已删除' }
  }[currentModule.value]
  if (!config) return

  try {
    await ElMessageBox.confirm(config.message, config.title, {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }

  try {
    await workspaceStore.removeItem(currentModule.value, item.id)
    ElMessage.success(config.success)
  } catch {
    // 错误提示由请求拦截器统一处理
  }
}
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.sidebar {
  display: flex;
  flex-direction: column;
  flex: none;
  width: 240px;
  padding: 18px 14px 16px;
  background-color: $bg-surface;
  border-right: 1px solid $border-color;
  box-sizing: border-box;
  transition: width 0.2s;
  overscroll-behavior: contain;

  &--collapsed {
    width: 64px;
    padding: 18px 8px;
    align-items: center;
  }
}

.sidebar__top {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 40px;
}

.new-chat {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: 1;
  height: 40px;
  padding: 1px 6px;
  border: 1px solid $brand-border;
  border-radius: 10px;
  background-color: $brand-soft;
  color: $brand;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.2s;

  &:hover {
    background-color: #ffe7db;
  }

  &--icon {
    flex: none;
    width: 40px;
    font-size: 16px;
  }
}

.toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 28px;
  height: 40px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: $text-muted;
  font-size: 16px;
  cursor: pointer;

  &:hover {
    background-color: $bg-page;
  }
}

.recent {
  margin: 20px 4px 12px;
  font-size: 11px;
  letter-spacing: 0.88px;
  color: $text-faint;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-height: 0;
  padding: 0 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;

  &__item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 42px;
    padding: 0 10px;
    border-radius: 10px;
    cursor: pointer;

    &:hover {
      background-color: #f7f3ee;

      .list__time {
        visibility: hidden;
      }

      .list__actions {
        opacity: 1;
        pointer-events: auto;
      }
    }

    &--active {
      background-color: $brand-soft;

      .list__title {
        color: $text-main;
        font-weight: 500;
      }
    }
  }

  &__icon {
    flex: none;
    font-size: 16px;
    color: $text-muted;
  }

  &__title {
    flex: 1;
    overflow: hidden;
    font-size: 12.8px;
    color: $text-secondary;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  &__time {
    flex: none;
    font-size: 10.5px;
    color: $text-faint;
  }

  &__input {
    flex: 1;
  }

  &__actions {
    position: absolute;
    right: 8px;
    top: 50%;
    display: flex;
    align-items: center;
    gap: 6px;
    padding-left: 8px;
    background-color: inherit;
    transform: translateY(-50%);
    color: $text-muted;
    font-size: 13px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s;

    .el-icon:hover {
      color: $brand;
    }
  }
}

.list-empty {
  flex: 1;
  margin: 30px 8px;
  color: $text-faint;
  font-size: 12px;
  line-height: 1.8;
  text-align: center;
}

.quota {
  margin-top: auto;
  padding: 12px 0 0;
  border-top: 1px solid $border-soft;

  &__row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11px;
    color: $text-muted;
  }

  &__percent {
    font-size: 12px;
    font-weight: 700;
    font-family: 'Helvetica Neue', sans-serif;
    color: $brand;
  }

  &__bar {
    height: 4px;
    margin: 8px 0;
    border-radius: 999px;
    background-color: #f0e9e1;
    overflow: hidden;

    i {
      display: block;
      width: 72%;
      height: 100%;
      border-radius: 999px;
      background-color: $brand;
    }
  }

  &__text {
    font-size: 10.5px;
    color: $text-faint;
  }
}
</style>
