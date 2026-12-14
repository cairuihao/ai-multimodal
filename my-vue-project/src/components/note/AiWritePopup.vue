<template>
  <teleport to="body">
    <transition name="ai-pop">
      <div
        v-if="modelValue"
        ref="popupRef"
        class="ai-write-popup"
        :style="popupStyle"
        @mousedown.stop
      >
        <!-- 头部 -->
        <div class="ai-write-popup__head">
          <span class="ai-write-popup__title">
            <span class="ai-write-popup__dot"></span>
            AI 写作
          </span>
          <button class="ai-write-popup__close" aria-label="关闭" @click="close">
            <el-icon><Close /></el-icon>
          </button>
        </div>

        <!-- 上下文（选中 / 光标前 / 全文） -->
        <div v-if="contextText" class="ai-write-popup__context">
          <span class="ai-write-popup__context-label">{{ contextLabel || '上下文' }}</span>
          <span class="ai-write-popup__context-text">{{ contextText }}</span>
        </div>

        <!-- 快捷操作菜单：仅在有上下文内容时显示 -->
        <div v-if="showMenu" class="ai-write-popup__actions">
          <button
            v-for="act in actions"
            :key="act.key"
            type="button"
            class="ai-write-popup__chip"
            @click="runAction(act)"
          >
            {{ act.label }}
          </button>
        </div>

        <!-- 指令输入框 -->
        <div class="ai-write-popup__input-row">
          <input
            ref="inputRef"
            v-model="question"
            class="ai-write-popup__input"
            type="text"
            placeholder="补充你的写作需求，回车生成"
            @keyup.enter="submit"
          />
          <button
            class="ai-write-popup__send"
            type="button"
            :disabled="!canSubmit"
            aria-label="发送"
            @click="submit"
          >
            <el-icon><Promotion /></el-icon>
          </button>
        </div>

        <!-- 流式生成预览区（生成过程中实时显示） -->
        <div v-if="generatedText" class="ai-write-popup__preview">
          <div class="ai-write-popup__preview-label">AI 生成内容</div>
          <div class="ai-write-popup__preview-text">{{ generatedText }}</div>
        </div>

        <!-- 确认插入：生成完成且有内容时显示 -->
        <div v-if="generatedText && !loading" class="ai-write-popup__footer">
          <button type="button" class="ai-write-popup__insert" @click="confirmInsert">
            <el-icon><Check /></el-icon>
            确认插入
          </button>
        </div>

        <!-- 加载蒙层：生成中覆盖操作区，点击给出提示；预览区在蒙层之上保持可见 -->
        <div v-if="loading" class="ai-write-popup__mask" @click="onMaskClick">
          <span class="ai-write-popup__spinner"></span>
          <span class="ai-write-popup__loading-text">AI 正在生成，按 ESC 可中断...</span>
        </div>
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, Close, Promotion } from '@element-plus/icons-vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  // 父组件传入的弹出坐标（视口坐标）
  position: { type: Object, default: () => ({ x: 120, y: 120 }) },
  // 准备好的上下文文本：选中文本 / 光标前文本 / 全文
  contextText: { type: String, default: '' },
  // 上下文标签
  contextLabel: { type: String, default: '' },
  // 是否显示快捷操作菜单（无内容时隐藏，仅保留输入框）
  showMenu: { type: Boolean, default: true },
  // AI 生成中状态
  loading: { type: Boolean, default: false },
  // 流式累积的生成文本（实时预览）
  generatedText: { type: String, default: '' }
})
const emit = defineEmits([
  'update:modelValue',
  'submit',
  'confirm-insert',
  'cancel',
  'mask-click',
  'close'
])

const popupRef = ref(null)
const inputRef = ref(null)
const question = ref('')

// 快捷操作菜单
const actions = [
  { key: 'continue', label: '续写' },
  { key: 'polish', label: '润色' },
  { key: 'summarize', label: '总结' },
  { key: 'translate', label: '翻译' }
]

// 是否可提交：有上下文 或 输入框有内容
const canSubmit = computed(() => !!(props.contextText || question.value.trim()))

const close = () => {
  emit('update:modelValue', false)
  emit('close')
}

const runAction = (act) => {
  emit('submit', { action: act.key, instruction: question.value.trim() })
}

const submit = () => {
  if (!canSubmit.value) return
  emit('submit', { action: 'custom', instruction: question.value.trim() })
}

const confirmInsert = () => emit('confirm-insert')

const onMaskClick = () => emit('mask-click')

// 经过边界修正后的最终定位
const stylePos = ref({ left: 0, top: 0 })
const popupStyle = computed(() => ({
  left: `${stylePos.value.left}px`,
  top: `${stylePos.value.top}px`
}))

// 打开时：重置输入、修正边界位置、自动聚焦输入框
watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    question.value = ''
    stylePos.value = { left: props.position.x, top: props.position.y }
    nextTick(() => {
      const el = popupRef.value
      if (el) {
        const w = el.offsetWidth
        const h = el.offsetHeight
        let { x, y } = props.position
        x = Math.min(Math.max(8, x), window.innerWidth - w - 8)
        if (y + h > window.innerHeight - 8) {
          y = Math.max(8, y - h - 12)
        }
        stylePos.value = { left: x, top: y }
      }
      inputRef.value?.focus()
    })
  }
)

// ESC：生成中则中断响应（保留已生成内容供预览），否则关闭弹窗
const onDocKeydown = (event) => {
  if (!props.modelValue) return
  if (event.key === 'Escape') {
    event.preventDefault()
    if (props.loading) emit('cancel')
    else close()
  }
}

// 点击外部关闭
const onDocMousedown = (event) => {
  if (!props.modelValue) return
  if (popupRef.value?.contains(event.target)) return
  close()
}

onMounted(() => {
  document.addEventListener('keydown', onDocKeydown)
  document.addEventListener('mousedown', onDocMousedown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onDocKeydown)
  document.removeEventListener('mousedown', onDocMousedown)
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.ai-write-popup {
  position: fixed;
  z-index: 3000;
  width: 340px;
  padding: 10px 12px 12px;
  background: #fff;
  border: 1px solid $border-color;
  border-radius: 12px;
  box-shadow: 0 16px 40px -20px rgba(43, 39, 36, 0.45);
  box-sizing: border-box;

  &__head {
    position: relative;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  &__title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 600;
    color: $text-main;
  }

  &__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: $brand;
    box-shadow: 0 0 0 3px rgba(255, 127, 80, 0.18);
  }

  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: $text-muted;
    cursor: pointer;
    transition: background 0.2s, color 0.2s;

    .el-icon {
      font-size: 13px;
    }

    &:hover {
      background: #f1eeea;
      color: $text-main;
    }
  }

  &__context {
    display: flex;
    gap: 6px;
    margin-bottom: 10px;
    padding: 6px 8px;
    background: $brand-soft;
    border-radius: 7px;
  }

  &__context-label {
    flex: none;
    font-size: 10.5px;
    font-weight: 500;
    color: $brand;
    line-height: 18px;
  }

  &__context-text {
    flex: 1;
    min-width: 0;
    font-size: 11.5px;
    line-height: 18px;
    color: $text-secondary;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }

  &__chip {
    height: 26px;
    padding: 0 12px;
    border: 1px solid $border-color;
    border-radius: 999px;
    background: #fff;
    color: $text-secondary;
    font-size: 12px;
    line-height: 24px;
    cursor: pointer;
    transition: all 0.2s;

    &:hover {
      border-color: $brand-border;
      background: $brand-soft;
      color: $brand;
    }
  }

  &__input-row {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 6px 0 10px;
    background: #fcfbf9;
    border: 1px solid $border-color;
    border-radius: 9px;
    transition: border-color 0.2s;

    &:focus-within {
      border-color: $brand-border;
    }
  }

  &__input {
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

  &__send {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 7px;
    background: $brand;
    color: #fff;
    cursor: pointer;
    transition: opacity 0.2s;

    .el-icon {
      font-size: 13px;
    }

    &:hover:not(:disabled) {
      opacity: 0.9;
    }

    &:disabled {
      background: #e2d9d2;
      cursor: not-allowed;
    }
  }

  &__preview {
    position: relative;
    z-index: 2;
    margin-top: 10px;
    padding: 8px 10px;
    max-height: 160px;
    overflow-y: auto;
    background: #faf8f5;
    border: 1px solid $border-soft;
    border-radius: 8px;
  }

  &__preview-label {
    font-size: 10.5px;
    font-weight: 500;
    color: $brand;
    line-height: 16px;
    margin-bottom: 4px;
  }

  &__preview-text {
    font-size: 12.5px;
    line-height: 19px;
    color: $text-main;
    white-space: pre-wrap;
    word-break: break-word;
  }

  &__footer {
    display: flex;
    justify-content: flex-end;
    margin-top: 10px;
  }

  &__insert {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 30px;
    padding: 0 14px;
    border: none;
    border-radius: 8px;
    background: $brand;
    color: #fff;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition: opacity 0.2s;

    .el-icon {
      font-size: 13px;
    }

    &:hover {
      opacity: 0.92;
    }
  }

  // 加载蒙层：覆盖操作区（菜单/输入），预览区 z-index 更高保持可见
  &__mask {
    position: absolute;
    z-index: 1;
    left: 0;
    right: 0;
    top: 0;
    bottom: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    background: rgba(255, 255, 255, 0.82);
    border-radius: 12px;
    cursor: pointer;
    backdrop-filter: blur(1px);
  }

  &__spinner {
    width: 22px;
    height: 22px;
    border: 2px solid $brand-soft;
    border-top-color: $brand;
    border-radius: 50%;
    animation: ai-spin 0.7s linear infinite;
  }

  &__loading-text {
    font-size: 12px;
    color: $text-muted;
  }
}

@keyframes ai-spin {
  to {
    transform: rotate(360deg);
  }
}

.ai-pop-enter-active,
.ai-pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.ai-pop-enter-from,
.ai-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}
</style>
