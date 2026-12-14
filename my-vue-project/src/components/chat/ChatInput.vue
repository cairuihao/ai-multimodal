<template>
  <div class="composer">
    <div ref="boxRef" class="composer__box">
      <!-- 输入「/」唤起的提示词面板：浮在输入框上方 -->
      <transition name="prompt-pop">
        <div v-if="panelOpen" ref="panelRef" class="prompt-picker">
          <div class="prompt-picker__head">
            <span class="prompt-picker__title">我的提示词</span>
            <span class="prompt-picker__count">{{ filteredPrompts.length }} 条</span>
          </div>

          <!-- 面板内搜索：按标题与正文过滤 -->
          <div class="prompt-picker__search">
            <el-icon class="prompt-picker__search-icon"><Search /></el-icon>
            <input
              ref="searchRef"
              v-model="keyword"
              class="prompt-picker__search-input"
              type="text"
              placeholder="搜索标题或内容"
            />
          </div>

          <div class="prompt-picker__list">
            <p v-if="promptsLoading" class="prompt-picker__empty">加载中...</p>
            <template v-else>
              <button
                v-for="item in filteredPrompts"
                :key="item.prompt_id"
                type="button"
                class="prompt-picker__item"
                @click="choosePrompt(item)"
              >
                <span class="prompt-picker__item-title">{{ item.title }}</span>
                <span class="prompt-picker__item-preview">{{ item.prompt }}</span>
                <span v-if="item.type_name" class="prompt-picker__item-tag">
                  {{ item.type_name }}
                </span>
              </button>
              <p v-if="!filteredPrompts.length" class="prompt-picker__empty">
                {{ promptList.length ? '没有匹配的提示词' : '暂无提示词，可先在「我的」中创建' }}
              </p>
            </template>
          </div>
        </div>
      </transition>

      <el-input
        ref="inputRef"
        v-model="text"
        type="textarea"
        :autosize="{ minRows: 1, maxRows: 4 }"
        resize="none"
        class="composer__input"
        :placeholder="placeholder"
        @keydown.enter.exact.prevent="submit"
      />

      <div class="composer__tools">
        <!-- 清空本地聊天记录 -->
        <button
          type="button"
          class="composer__icon"
          title="清空聊天记录"
          :disabled="streaming"
          @click="$emit('clear')"
        >
          <el-icon><BrushFilled /></el-icon>
        </button>

        <!-- 模型切换：快速对话 / 深度思考 -->
        <div class="mode-switch" role="tablist" aria-label="选择对话模型">
          <button
            type="button"
            class="mode-switch__item"
            :class="{ 'is-active': mode === 'quick' }"
            @click="switchMode('quick')"
          >
            快速对话
          </button>
          <button
            type="button"
            class="mode-switch__item"
            :class="{ 'is-active': mode === 'deep' }"
            @click="switchMode('deep')"
          >
            深度思考
          </button>
        </div>

        <button v-if="!streaming" class="composer__send" :disabled="!text.trim()" @click="submit">
          发送
        </button>
        <button v-else class="composer__send composer__send--stop" @click="$emit('stop')">
          停止
        </button>
      </div>
    </div>

    <div class="composer__hints">
      <span>回答由 AI 生成，请核对关键信息</span>
      <span>{{ mode === 'deep' ? '深度思考：先推理再作答' : '快速对话：优先响应速度' }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { BrushFilled, Search } from '@element-plus/icons-vue'
import { getPrompts } from '@/api/prompt'

// 提示词面板一次最多展示 100 条（接口按创建时间倒序返回）
const PROMPT_LIMIT = 100

const props = defineProps({
  placeholder: {
    type: String,
    default: '给智能汇 AI 发送消息，Shift + Enter 换行'
  },
  // 对话模式：quick 快速对话 / deep 深度思考
  mode: {
    type: String,
    default: 'quick'
  },
  // 是否正在流式接收回复
  streaming: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['send', 'update:mode', 'stop', 'clear'])
const text = ref('')
const inputRef = ref(null)
const boxRef = ref(null)
const panelRef = ref(null)
const searchRef = ref(null)

// ---------- 「/」唤起的提示词面板 ----------
const panelOpen = ref(false)
const promptList = ref([])
const promptsLoading = ref(false)
// 斜杠后的内容即搜索关键词
const keyword = ref('')

const filteredPrompts = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k) return promptList.value
  return promptList.value.filter(
    (item) =>
      (item.title || '').toLowerCase().includes(k) ||
      (item.prompt || '').toLowerCase().includes(k)
  )
})

// 每次打开都拉最新提示词；loading 弹窗关闭，避免输入时闪全屏遮罩
const loadPrompts = async () => {
  promptsLoading.value = true
  try {
    const data = await getPrompts(undefined, { loading: false })
    promptList.value = (data.list || []).slice(0, PROMPT_LIMIT)
  } catch {
    promptList.value = []
  } finally {
    promptsLoading.value = false
  }
}

const openPanel = () => {
  if (panelOpen.value) return
  panelOpen.value = true
  loadPrompts()
  // 打开后把焦点交给面板搜索框，继续输入即实时过滤
  nextTick(() => searchRef.value?.focus())
}

const closePanel = () => {
  panelOpen.value = false
  keyword.value = ''
}

// 隐藏面板：同时删除输入框最前面的斜杠
const hidePanel = () => {
  if (!panelOpen.value) return
  if (text.value.startsWith('/')) text.value = text.value.slice(1)
  closePanel()
}

// 选择提示词：用正文替换「/关键词」并聚焦到输入框末尾
const choosePrompt = (item) => {
  text.value = item.prompt || ''
  closePanel()
  nextTick(() => {
    const textarea = inputRef.value?.textarea
    textarea?.focus()
    textarea?.setSelectionRange(textarea.value.length, textarea.value.length)
  })
}

// 输入内容变化：以「/」开头则展开面板，斜杠被删掉则直接收起
watch(text, (value) => {
  if (value.startsWith('/')) {
    keyword.value = value.slice(1)
    openPanel()
    return
  }
  closePanel()
})

// 点击面板与输入区之外、或按 Esc → 隐藏并清掉斜杠
const handleDocMouseDown = (event) => {
  if (!panelOpen.value) return
  const target = event.target
  if (panelRef.value?.contains(target) || boxRef.value?.contains(target)) return
  hidePanel()
}

const handleDocKeydown = (event) => {
  if (event.key !== 'Escape' || !panelOpen.value) return
  event.preventDefault()
  hidePanel()
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocMouseDown)
  document.addEventListener('keydown', handleDocKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', handleDocMouseDown)
  document.removeEventListener('keydown', handleDocKeydown)
})

const switchMode = (value) => {
  if (props.streaming || value === props.mode) return
  emit('update:mode', value)
}

const submit = () => {
  if (props.streaming) return
  const value = text.value.trim()
  if (!value) return
  emit('send', value)
  text.value = ''
  closePanel()
}

// 供父组件把提示词等内容填充进输入框并聚焦
const setText = (value) => {
  text.value = value ?? ''
  nextTick(() => inputRef.value?.focus?.())
}

defineExpose({ setText })
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.composer {
  flex: none;
  padding: 12px 0 16px;
  background: linear-gradient(180deg, rgba(250, 248, 245, 0) 0%, $bg-page 41%);

  &__box {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 1040px;
    max-width: calc(100% - 48px);
    min-height: 62px;
    margin: 0 auto;
    padding: 0 12px 0 16px;
    background-color: $bg-card;
    border: 1px solid $border-color;
    border-radius: 12px;
    box-sizing: border-box;
  }

  &__input {
    flex: 1;
    min-width: 0;

    :deep(.el-textarea__inner) {
      padding: 8px 0;
      border: none;
      box-shadow: none;
      background: transparent;
      font-family: 'PingFang SC', sans-serif;
      font-size: 13.5px;
      line-height: 22.95px;
      color: $text-main;
      resize: none;
    }
  }

  &__tools {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
  }

  &__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: $text-muted;
    font-size: 16px;
    cursor: pointer;
    transition: color 0.2s, background-color 0.2s;

    &:hover {
      color: $brand;
      background-color: $brand-soft;
    }

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
  }

  &__send {
    flex: none;
    width: 70px;
    height: 40px;
    border: none;
    border-radius: 10px;
    background-color: $brand;
    color: #fff;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: opacity 0.2s, background-color 0.2s;

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    &--stop {
      background-color: #f3ede7;
      color: $text-secondary;

      &:hover {
        color: $brand;
      }
    }
  }

  &__hints {
    display: flex;
    justify-content: space-between;
    width: 1040px;
    max-width: calc(100% - 48px);
    margin: 8px auto 0;
    padding: 0 2px;
    font-size: 10.5px;
    color: $text-faint;
  }
}

// 输入框上方浮出的提示词选择面板
.prompt-picker {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  z-index: 30;
  display: flex;
  flex-direction: column;
  width: min(560px, 100%);
  max-height: 302px;
  padding: 10px;
  background: #fff;
  border: 1px solid $border-color;
  border-radius: 12px;
  box-shadow: 0 24px 48px -32px rgba(43, 39, 36, 0.5);
  box-sizing: border-box;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex: none;
    padding: 2px 4px 8px;
  }

  &__title {
    flex: none;
    font-size: 12.5px;
    font-weight: 600;
    line-height: 18px;
    color: $text-main;
  }

  &__count {
    flex: none;
    font-size: 11px;
    color: $text-muted;
  }

  &__search {
    display: flex;
    align-items: center;
    gap: 7px;
    flex: none;
    height: 34px;
    margin: 0 2px 8px;
    padding: 0 10px;
    background: #fcfbf9;
    border: 1px solid $border-color;
    border-radius: 9px;
    box-sizing: border-box;

    &-icon {
      font-size: 14px;
      color: $text-muted;
    }

    &-input {
      flex: 1;
      min-width: 0;
      border: none;
      outline: none;
      background: transparent;
      font-family: 'PingFang SC', sans-serif;
      font-size: 12.5px;
      color: $text-main;

      &::placeholder {
        color: $text-faint;
      }
    }
  }

  &__list {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow-y: auto;
  }

  &__item {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 9px 11px;
    border: 1px solid $border-soft;
    border-radius: 9px;
    background: #fff;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.2s, background-color 0.2s, box-shadow 0.2s;

    &:hover {
      border-color: $brand-border;
      background: #fffdfb;
      box-shadow: 0 4px 14px -10px rgba(255, 127, 80, 0.5);
    }
  }

  &__item-title {
    font-size: 12.5px;
    font-weight: 600;
    line-height: 18px;
    color: $text-main;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__item-preview {
    font-size: 11.5px;
    line-height: 17px;
    color: $text-muted;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__item-tag {
    align-self: flex-start;
    margin-top: 1px;
    padding: 0 7px;
    border-radius: 999px;
    background: $brand-soft;
    color: $brand;
    font-size: 10.5px;
    line-height: 18px;
  }

  &__empty {
    padding: 26px 0;
    text-align: center;
    font-size: 12px;
    color: $text-faint;
  }
}

.prompt-pop-enter-active,
.prompt-pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.prompt-pop-enter-from,
.prompt-pop-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

.mode-switch {
  display: flex;
  align-items: center;
  padding: 2px;
  background-color: #f5f1ec;
  border-radius: 9px;

  &__item {
    height: 30px;
    padding: 0 10px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: $text-muted;
    font-size: 12px;
    cursor: pointer;
    transition: background-color 0.2s, color 0.2s;

    &:hover {
      color: $text-secondary;
    }

    &.is-active {
      background-color: $bg-card;
      color: $brand;
      font-weight: 600;
      box-shadow: 0 2px 6px -2px rgba(43, 39, 36, 0.18);
    }
  }
}
</style>
