<template>
  <div :class="['message', `message--${message.role}`]">
    <div :class="['message__avatar', `message__avatar--${message.role}`]">
      <template v-if="message.role === 'user'">{{ avatarText }}</template>
      <el-icon v-else><MagicStick /></el-icon>
    </div>

    <div class="message__body">
      <div class="message__meta">
        <span class="message__name">{{ roleName }}</span>
        <span class="message__dot">·</span>
        <span class="message__time">{{ timeText }}</span>
      </div>

      <!-- 深度思考过程：可折叠面板 -->
      <div
        v-if="message.role === 'ai' && (message.thinking || (message.streaming && message.mode === 'deep'))"
        class="thinking"
      >
        <button type="button" class="thinking__head" @click="thinkingOpen = !thinkingOpen">
          <el-icon class="thinking__icon"><Cpu /></el-icon>
          <span class="thinking__title">{{ thinkingTitle }}</span>
          <el-icon class="thinking__arrow" :class="{ 'is-open': thinkingOpen }">
            <ArrowDown />
          </el-icon>
        </button>
        <div v-show="thinkingOpen" class="thinking__body">
          <span>{{ message.thinking }}</span>
          <span v-if="thinkingStreaming" class="typing-cursor" />
        </div>
      </div>

      <div
        v-if="showBubble"
        class="message__bubble"
        :class="{ 'message__bubble--md': message.role === 'ai' }"
      >
        <MarkdownContent
          v-if="message.role === 'ai'"
          :content="message.content"
          :streaming="message.streaming"
        />
        <span v-else>{{ message.content }}</span>
      </div>

      <p v-if="message.error" class="message__error">{{ message.error }}</p>

      <!-- 答案区操作：复制 / 朗读 / 收藏 / 下载；选择模式下只保留复选框 -->
      <div
        v-if="message.role === 'ai' && !message.streaming && message.content && !readonly"
        class="message__actions"
      >
        <el-checkbox
          v-if="selectionMode"
          class="message__select"
          :model-value="selected"
          @change="$emit('toggle-select', message.id)"
        >
          选择此回答
        </el-checkbox>
        <template v-else>
          <button class="action" @click="handleCopy">
            <el-icon><CopyDocument /></el-icon>
            <span>复制</span>
          </button>
          <button class="action" :class="{ 'action--active': speaking }" @click="handleSpeak">
            <el-icon><Microphone /></el-icon>
            <span>{{ speaking ? '停止' : '朗读' }}</span>
          </button>
          <button
            class="action"
            :class="{ 'action--active': message.favorite }"
            @click="handleFavorite"
          >
            <el-icon><component :is="message.favorite ? StarFilled : Star" /></el-icon>
            <span>{{ message.favorite ? '已收藏' : '收藏' }}</span>
          </button>
          <button class="action" @click="handleDownload">
            <el-icon><Download /></el-icon>
            <span>下载</span>
          </button>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  MagicStick,
  CopyDocument,
  Microphone,
  Star,
  StarFilled,
  Download,
  Cpu,
  ArrowDown
} from '@element-plus/icons-vue'
import MarkdownContent from '@/components/chat/MarkdownContent.vue'
import { copyToClipboard } from '@/utils/fileUtil'
import { formatDate } from '@/utils/dateUtil'

const props = defineProps({
  message: {
    type: Object,
    required: true
  },
  userName: {
    type: String,
    default: '我'
  },
  // 批量下载选择模式
  selectionMode: {
    type: Boolean,
    default: false
  },
  selected: {
    type: Boolean,
    default: false
  },
  // 只读展示（如收藏问答弹窗内渲染对话，隐藏操作按钮）
  readonly: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['download', 'toggle-select', 'favorite'])

const speaking = ref(false)

const avatarText = computed(() => props.userName.slice(0, 1))
const roleName = computed(() => (props.message.role === 'user' ? props.userName : '智能汇 AI'))
const timeText = computed(() => formatDate(props.message.time, 'YYYY-MM-DD HH:mm'))

// 思维链：流式接收中默认展开，历史记录默认折叠
const thinkingOpen = ref(Boolean(props.message.streaming))
const thinkingStreaming = computed(
  () => props.message.streaming && !props.message.content
)
const thinkingTitle = computed(() =>
  thinkingStreaming.value ? '正在深度思考…' : '深度思考过程'
)
// 深度思考未出答案前不渲染空白气泡
const showBubble = computed(
  () =>
    props.message.role === 'user' ||
    Boolean(props.message.content) ||
    (props.message.role === 'ai' && !props.message.thinking)
)

const handleCopy = async () => {
  const ok = await copyToClipboard(props.message.content)
  if (ok) {
    ElMessage.success({ message: '已复制', duration: 2000 })
  } else {
    ElMessage.error('复制失败')
  }
}

const handleSpeak = () => {
  if (!('speechSynthesis' in window)) {
    ElMessage.warning('当前浏览器不支持语音朗读')
    return
  }
  if (speaking.value) {
    window.speechSynthesis.cancel()
    speaking.value = false
    return
  }
  const utterance = new SpeechSynthesisUtterance(props.message.content)
  utterance.lang = 'zh-CN'
  utterance.onend = () => {
    speaking.value = false
  }
  window.speechSynthesis.speak(utterance)
  speaking.value = true
}

// 收藏按钮：是否收藏由父组件按接口结果决定（已收藏直接取消，未收藏进入选择模式）
const handleFavorite = () => {
  emit('favorite', props.message)
}

const handleDownload = () => {
  emit('download', props.message)
}

onBeforeUnmount(() => {
  if (speaking.value) window.speechSynthesis.cancel()
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.message {
  display: flex;
  gap: 12px;

  &__avatar {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 1px solid $border-color;
    font-size: 13px;
    color: #fff;

    &--user {
      background: linear-gradient(135deg, #ffb08f, $brand);
    }

    &--ai {
      background: linear-gradient(135deg, $brand, #ff9b78);
      font-size: 17px;
    }
  }

  &__body {
    min-width: 0;
    max-width: 640px;
  }

  // AI 消息占满整行：流式刚开始内容少时也不会因宽度收缩而跳动
  &--ai &__body {
    flex: 1;
    max-width: none;
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 16px;
    margin-bottom: 6px;
  }

  &__name {
    font-size: 11.5px;
    font-weight: 600;
    color: $text-secondary;
  }

  &__dot {
    font-size: 11.5px;
    color: $text-muted;
    opacity: 0.5;
  }

  &__time {
    font-size: 11.5px;
    color: $text-muted;
  }

  &__bubble {
    padding: 14px 16px;
    border-radius: 10px;
    font-size: 14px;
    line-height: 24.5px;
    white-space: pre-wrap;
    word-break: break-word;
  }

  &--user &__bubble {
    background-color: $brand;
    color: #fff;
    box-shadow: 0 6px 18px -12px rgba(255, 127, 80, 0.9);
  }

  &--ai &__bubble {
    width: 100%;
    box-sizing: border-box;
    background-color: $bg-card;
    border: 1px solid $border-color;
    color: $text-main;
  }

  &__bubble--md {
    white-space: normal;
  }

  &__actions {
    display: flex;
    align-items: center;
    gap: 2px;
    margin: 6px 0 0 -6px;
  }

  &__select {
    height: 28px;
    margin-left: 2px;

    :deep(.el-checkbox__label) {
      font-size: 11.5px;
      color: $text-secondary;
    }
  }

  &__error {
    margin-top: 6px;
    font-size: 12px;
    color: #d9534f;
  }
}

.thinking {
  margin-bottom: 8px;
  border: 1px solid $border-soft;
  border-radius: 10px;
  background-color: #faf7f3;
  overflow: hidden;

  &__head {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 8px 12px;
    border: none;
    background: transparent;
    color: $text-secondary;
    font-size: 12px;
    cursor: pointer;
  }

  &__icon {
    color: $brand;
    font-size: 13px;
  }

  &__title {
    flex: 1;
    text-align: left;
  }

  &__arrow {
    font-size: 12px;
    color: $text-muted;
    transition: transform 0.2s;

    &.is-open {
      transform: rotate(180deg);
    }
  }

  &__body {
    max-height: 220px;
    overflow-y: auto;
    padding: 0 12px 10px;
    font-size: 12.5px;
    line-height: 20px;
    color: $text-muted;
    white-space: pre-wrap;
    word-break: break-word;
  }
}

.typing-cursor {
  display: inline-block;
  width: 6px;
  height: 14px;
  margin-left: 2px;
  background-color: $brand;
  border-radius: 2px;
  vertical-align: -2px;
  animation: blink 1s steps(2, start) infinite;
}

@keyframes blink {
  to {
    visibility: hidden;
  }
}

.action {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: $text-muted;
  font-size: 11.5px;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;

  &:hover {
    background-color: #f5f1ec;
    color: $text-secondary;
  }

  &--active {
    color: $brand;
  }
}
</style>
