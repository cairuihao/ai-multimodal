<template>
  <div class="chat-view">
    <ChatSidebar />

    <section class="chat-main">
      <!-- 会话信息栏 -->
      <header class="chat-head">
        <div class="chat-head__info">
          <h1 class="chat-head__title">{{ conversation?.title || '新的对话' }}</h1>
          <p class="chat-head__sub">{{ subtitle }}</p>
        </div>
        <button class="chat-head__new" :disabled="creating" @click="handleCreate">
          <el-icon><Plus /></el-icon>
          <span>{{ creating ? '创建中...' : '新对话' }}</span>
        </button>
      </header>

      <!-- 消息列表：虚拟滚动，仅渲染可视区 + 缓冲行 -->
      <div class="chat-body">
        <VirtualMessageList
          v-if="messages.length"
          :items="messages"
          :session-key="chatStore.activeId"
          :loading-more="chatStore.loadingMore"
          :has-more="chatStore.hasMoreMessages"
          @reach-top="chatStore.loadOlderMessages"
        >
          <template #default="{ item }">
            <ChatMessage
              :message="item"
              :user-name="userName"
              :selection-mode="Boolean(selectMode)"
              :selected="selectedIds.includes(item.id)"
              @download="startDownloadSelection"
              @favorite="handleFavorite"
              @toggle-select="toggleSelect"
            />
          </template>
        </VirtualMessageList>

        <!-- 加载占位 -->
        <div v-else-if="chatStore.messagesLoading" class="chat-body__skeleton">
          <div v-for="i in 3" :key="i" class="chat-body__skeleton-item" />
        </div>

        <p v-else class="chat-body__empty">开始一段新的对话吧</p>
      </div>

      <ChatInput
        ref="chatInputRef"
        :mode="chatStore.mode"
        :streaming="chatStore.streaming"
        @update:mode="chatStore.setMode"
        @send="chatStore.sendMessage"
        @stop="chatStore.stopStreaming"
        @clear="chatStore.clearMessages"
      />
    </section>

    <!-- 右侧悬浮工具 -->
    <aside class="float-tools">
      <button class="float-tools__item" :class="{ 'is-active': showMine }" @click="toggleMine">
        <el-icon><User /></el-icon>
        <span>我的</span>
      </button>
      <button class="float-tools__item" :class="{ 'is-active': showQa }" @click="toggleQa">
        <el-icon><ChatDotRound /></el-icon>
        <span>问答</span>
      </button>
    </aside>

    <!-- 批量操作：选择模式浮窗（下载 / 收藏共用） -->
    <DownloadPanel
      v-if="selectMode && !previewVisible"
      :mode="selectMode"
      :count="selectedIds.length"
      :loading="collecting"
      @confirm="handlePanelConfirm"
      @cancel="cancelSelection"
    />

    <!-- 下载预览弹窗 -->
    <el-dialog
      v-model="previewVisible"
      title="聊天记录预览"
      width="min(760px, 92vw)"
      append-to-body
      destroy-on-close
      @opened="attachWatermark"
      @closed="detachWatermark"
    >
      <div class="export-dialog__scroll">
        <div ref="previewRef" class="export-preview">
          <header class="export-preview__head">
            <h2 class="export-preview__title">{{ conversation?.title || '聊天记录' }}</h2>
            <p class="export-preview__meta">共 {{ selectedPairs.length }} 组问答</p>
          </header>
          <section v-for="(pair, index) in selectedPairs" :key="pair.id" class="export-preview__item">
            <div class="export-preview__item-head">
              <span class="export-preview__index">{{ index + 1 }}</span>
              <span class="export-preview__time">{{ formatDate(pair.time, 'YYYY-MM-DD HH:mm') }}</span>
            </div>
            <p class="export-preview__label">问题</p>
            <div class="export-preview__question">{{ pair.question || '（未找到对应提问）' }}</div>
            <p class="export-preview__label export-preview__label--answer">回答</p>
            <div class="export-preview__answer">
              <MarkdownContent :content="pair.answer" />
            </div>
          </section>
        </div>
      </div>
      <template #footer>
        <el-button :loading="exportingImage" @click="downloadSelectedImage">
          <el-icon><Picture /></el-icon>
          下载图片
        </el-button>
        <el-button type="primary" @click="downloadSelectedText">
          <el-icon><Document /></el-icon>
          下载 text 文档
        </el-button>
      </template>
    </el-dialog>

    <!-- 问答弹窗（设计稿1） -->
    <QaModal v-model="showQa" />
    <!-- 我的面板 + 新建提示词（设计稿2 / 3） -->
    <MinePanel v-model="showMine" @use-prompt="onUsePrompt" />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, User, ChatDotRound, Picture, Document } from '@element-plus/icons-vue'
import ChatSidebar from '@/components/chat/ChatSidebar.vue'
import ChatMessage from '@/components/chat/ChatMessage.vue'
import ChatInput from '@/components/chat/ChatInput.vue'
import VirtualMessageList from '@/components/chat/VirtualMessageList.vue'
import MarkdownContent from '@/components/chat/MarkdownContent.vue'
import DownloadPanel from '@/components/chat/DownloadPanel.vue'
import QaModal from '@/components/chat/QaModal.vue'
import MinePanel from '@/components/chat/MinePanel.vue'
import { useChatStore } from '@/stores/chat'
import { useWorkspaceStore } from '@/stores/workspace'
import { useAuthStore } from '@/stores/auth'
import { formatDate, formatRelativeTime } from '@/utils/dateUtil'
import { downloadFile, downloadText } from '@/utils/fileUtil'
import { createWatermark } from '@/utils/watermark'

const chatStore = useChatStore()
const workspaceStore = useWorkspaceStore()
const authStore = useAuthStore()
const creating = ref(false)

// 批量操作：选择模式（'' 关闭 / download 批量下载 / collect 批量收藏）
const selectMode = ref('')
const selectedIds = ref([])
const collecting = ref(false)
const previewVisible = ref(false)
const exportingImage = ref(false)
const previewRef = ref(null)
let watermarkInstance = null

// 新建会话：创建成功后由 store 默认选中
const handleCreate = async () => {
  if (creating.value) return
  creating.value = true
  try {
    await chatStore.createConversation()
  } finally {
    creating.value = false
  }
}

// 页面初始化：由模块 Store 负责加载列表和恢复当前模块的选中项
onMounted(() => {
  workspaceStore.ensureModule('chat').catch(() => {})
})

// 右侧「我的 / 问答」弹窗显隐（互斥：打开一个时关闭另一个）
const showQa = ref(false)
const showMine = ref(false)
const toggleQa = () => {
  showMine.value = false
  showQa.value = !showQa.value
}
const toggleMine = () => {
  showQa.value = false
  showMine.value = !showMine.value
}

// 点击「我的提示词」卡片 → 把正文填入输入框，侧边栏保持打开便于连续选择
const chatInputRef = ref(null)
const onUsePrompt = (content) => {
  chatInputRef.value?.setText(content)
}

const conversation = computed(() => chatStore.activeConversation)
const messages = computed(() => chatStore.activeMessages)
// 用户消息的头像首字与昵称：取当前登录用户
const userName = computed(() => authStore.userInfo?.username || '我')

// 已选回答：按会话顺序配对「提问 + 回答」
const selectedPairs = computed(() => {
  const pairs = []
  messages.value.forEach((msg, index) => {
    if (msg.role !== 'ai' || !msg.content || !selectedIds.value.includes(msg.id)) return
    let question = ''
    for (let i = index - 1; i >= 0; i--) {
      if (messages.value[i].role === 'user') {
        question = messages.value[i].content
        break
      }
    }
    pairs.push({ id: msg.id, question, answer: msg.content, time: msg.time })
  })
  return pairs
})

// 点击某条回答的下载图标 → 进入「批量下载」选择模式，默认选中当前回答
const startDownloadSelection = (message) => {
  selectMode.value = 'download'
  previewVisible.value = false
  selectedIds.value = [message.id]
}

// 点击收藏图标：已收藏 → 直接取消收藏；未收藏 → 进入「批量收藏」选择模式并选中当前回答
const handleFavorite = async (message) => {
  if (message.favorite) {
    try {
      await chatStore.cancelMessages([message.id])
      ElMessage.success('已取消收藏')
    } catch {
      // 错误提示已由请求拦截器统一处理
    }
    return
  }
  selectMode.value = 'collect'
  previewVisible.value = false
  selectedIds.value = [message.id]
}

// 浮窗确认：下载 → 打开预览；收藏 → 调接口批量收藏并立即更新图标
const handlePanelConfirm = async () => {
  if (!selectedIds.value.length) return
  if (selectMode.value === 'download') {
    openPreview()
    return
  }
  if (collecting.value) return

  collecting.value = true
  const ids = [...selectedIds.value]
  try {
    const { collected, skipped } = await chatStore.collectMessages(ids)
    if (collected) ElMessage.success(`已收藏 ${collected} 条问答`)
    if (skipped) ElMessage.warning(`${skipped} 条回答暂不支持收藏，请刷新会话后重试`)
    cancelSelection()
  } catch {
    // 错误提示已由请求拦截器统一处理
  } finally {
    collecting.value = false
  }
}

const toggleSelect = (id) => {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((item) => item !== id)
    : [...selectedIds.value, id]
}

const cancelSelection = () => {
  selectMode.value = ''
  previewVisible.value = false
  selectedIds.value = []
}

const openPreview = () => {
  if (!selectedIds.value.length) return
  previewVisible.value = true
}

// 切换会话时退出选择模式，避免选到别的会话
watch(
  () => chatStore.activeId,
  () => {
    if (selectMode.value) cancelSelection()
  }
)

const exportFileName = (ext) =>
  `${conversation.value?.title || '聊天记录'}-${formatDate(Date.now(), 'YYYYMMDD-HHmm')}.${ext}`

const buildExportText = () => {
  const title = conversation.value?.title || '聊天记录'
  const header = `${title}\n导出时间：${formatDate(Date.now(), 'YYYY-MM-DD HH:mm')}`
  const blocks = selectedPairs.value.map((pair, index) => {
    const time = formatDate(pair.time, 'YYYY-MM-DD HH:mm')
    return `【问题 ${index + 1}】${time}\n${pair.question || '（未找到对应提问）'}\n\n【回答 ${index + 1}】\n${pair.answer}`
  })
  return `${header}\n\n${blocks.join('\n\n---\n\n')}`
}

const downloadSelectedText = () => {
  if (!selectedPairs.value.length) return
  downloadText(buildExportText(), exportFileName('txt'))
  ElMessage.success('文档已下载')
}

const downloadSelectedImage = async () => {
  if (exportingImage.value || !previewRef.value) return
  exportingImage.value = true
  try {
    const { default: html2canvas } = await import('html2canvas')
    const canvas = await html2canvas(previewRef.value, {
      backgroundColor: '#ffffff',
      scale: 2,
      useCORS: true,
      logging: false
    })
    downloadFile(canvas.toDataURL('image/png'), exportFileName('png'))
    ElMessage.success('图片已下载')
  } catch (error) {
    console.error('导出图片失败：', error)
    ElMessage.error('图片导出失败，请重试')
  } finally {
    exportingImage.value = false
  }
}

// 预览弹窗打开后挂水印；文字 / 用户名 / 密度 / 颜色都在这里配置
const attachWatermark = () => {
  detachWatermark()
  if (!previewRef.value) return
  watermarkInstance = createWatermark(previewRef.value, {
    text: '智能汇 AI',
    username: authStore.userInfo?.username || authStore.userInfo?.name || '',
    density: 1.2,
    color: 'rgba(43, 39, 36, 0.08)',
    fontSize: 14
  })
}

const detachWatermark = () => {
  watermarkInstance?.destroy()
  watermarkInstance = null
}

onBeforeUnmount(detachWatermark)

const subtitle = computed(() => {
  if (!conversation.value) return '暂无会话'
  return `${messages.value.length} 条消息 · ${formatRelativeTime(conversation.value.updatedAt)}`
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.chat-view {
  display: flex;
  height: calc(100vh - 70px);
  background-color: $bg-page;
  overflow: hidden;
}

.chat-main {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  height: 69px;
  padding: 16px 28px 12px;
  border-bottom: 1px solid $border-soft;
  box-sizing: border-box;

  &__title {
    font-size: 15px;
    font-weight: 600;
    color: $text-main;
    line-height: 21px;
  }

  &__sub {
    margin-top: 4px;
    font-size: 11px;
    line-height: 15px;
    color: $text-muted;
  }

  &__new {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 32px;
    padding: 0 11px;
    background-color: $bg-card;
    border: 1px solid $border-color;
    border-radius: 10px;
    color: $text-secondary;
    font-size: 12px;
    cursor: pointer;
    transition: border-color 0.2s, color 0.2s;

    &:hover {
      border-color: $brand-border;
      color: $brand;
    }
  }
}

.chat-body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;

  &__empty {
    margin-top: 80px;
    text-align: center;
    font-size: 13px;
    color: $text-faint;
  }

  &__skeleton {
    display: flex;
    flex-direction: column;
    gap: 20px;
    width: 1040px;
    max-width: calc(100% - 48px);
    margin: 0 auto;
    padding-top: 22px;
  }

  &__skeleton-item {
    height: 88px;
    border-radius: 12px;
    background: linear-gradient(90deg, #f5f1ec 25%, #faf8f5 37%, #f5f1ec 63%);
    background-size: 400% 100%;
    animation: skeleton-shimmer 1.4s ease infinite;
  }
}

@keyframes skeleton-shimmer {
  0% {
    background-position: 100% 50%;
  }

  100% {
    background-position: 0 50%;
  }
}

.float-tools {
  position: fixed;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 60px;
  padding: 16px 0;
  background-color: rgba(255, 255, 255, 0.66);
  border: 1px solid rgba(255, 255, 255, 0.85);
  border-right: none;
  border-radius: 12px 0 0 12px;
  box-shadow: -10px 14px 40px -30px rgba(43, 39, 36, 0.6);
  backdrop-filter: blur(12px);
  z-index: 20;

  &__item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: $text-secondary;
    font-size: 9.5px;
    cursor: pointer;

    .el-icon {
      font-size: 16px;
    }

    &:hover,
    &.is-active {
      background-color: $brand-soft;
      color: $brand;
    }
  }
}

/* 下载预览弹窗 */
.export-dialog__scroll {
  max-height: 62vh;
  overflow-y: auto;
  padding-right: 6px;
}

.export-preview {
  padding: 8px 14px 12px;
  background-color: #fff;
  color: $text-main;

  &__head {
    padding-bottom: 14px;
    border-bottom: 1px solid $border-soft;
  }

  &__title {
    margin: 0;
    font-size: 19px;
    font-weight: 600;
    line-height: 28px;
  }

  &__meta {
    margin-top: 6px;
    font-size: 11.5px;
    color: $text-muted;
  }

  &__item {
    padding: 18px 0;
    border-bottom: 1px dashed $border-soft;

    &:last-child {
      padding-bottom: 4px;
      border-bottom: none;
    }
  }

  &__item-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
  }

  &__index {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background-color: $brand;
    color: #fff;
    font-size: 11px;
    font-weight: 600;
    line-height: 1;
  }

  &__time {
    font-size: 11px;
    color: $text-muted;
  }

  &__label {
    margin-bottom: 8px;
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: 0.3px;
    color: $text-muted;
  }

  &__label--answer {
    margin-top: 18px;
  }

  &__question,
  &__answer {
    padding: 12px 14px;
    border-radius: 10px;
    font-size: 13.5px;
    line-height: 23px;
    word-break: break-word;
  }

  &__question {
    background-color: $brand-soft;
    color: $text-main;
    white-space: pre-wrap;
  }

  &__answer {
    border: 1px solid $border-color;
    background-color: #fff;
    box-shadow: 0 8px 20px -20px rgba(43, 39, 36, 0.5);
    white-space: normal;
  }
}
</style>
