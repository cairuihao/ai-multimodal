<template>
  <div class="voice-transcribe">
    <button
      type="button"
      class="vt-btn"
      :class="{ 'is-recording': recording, 'is-connecting': connecting }"
      :title="recording ? '点击停止转写' : '点击开始语音转写'"
      @click="toggle"
    >
      <el-icon class="vt-btn__icon"><Microphone /></el-icon>
      <span class="vt-btn__text">{{ buttonText }}</span>
      <span v-if="recording" class="vt-btn__pulse"></span>
    </button>

    <!-- 临时识别结果气泡：边说边出字，定稿后插入编辑器 -->
    <transition name="vt-fade">
      <div v-if="recording && partial" class="vt-partial">
        <span class="vt-partial__label">识别中</span>
        <span class="vt-partial__text">{{ partial }}</span>
      </div>
    </transition>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Microphone } from '@element-plus/icons-vue'
import { RealtimeAsr } from '@/api/asr'
import { PcmRecorder } from '@/utils/pcmRecorder'
import { getUserInfo } from '@/api/auth'

const props = defineProps({
  // 返回 wangEditor 实例，用于把定稿文本插入正文
  getEditor: { type: Function, required: true }
})

const recording = ref(false)
const connecting = ref(false)
const partial = ref('')

let asr = null
let recorder = null

const buttonText = computed(() => {
  if (connecting.value) return '连接中'
  if (recording.value) return '停止'
  return '语音转写'
})

const reset = () => {
  recording.value = false
  connecting.value = false
  partial.value = ''
}

// 停止采集并关闭连接
const stopAll = (notifyUpstream = true) => {
  recorder?.stop()
  recorder = null
  if (asr) {
    if (notifyUpstream) asr.stop()
    asr.close()
    asr = null
  }
  reset()
}

const start = async () => {
  if (recording.value || connecting.value) return

  // 前置校验登录态：未登录时明确提示，避免 WS 握手被 401 拒绝后毫无反馈。
  // silentAuth 让 401 静默失败（不触发全局"重新登录"弹窗），由这里统一提示。
  try {
    await getUserInfo({ silentAuth: true, loading: false })
  } catch {
    ElMessage.warning('请先登录后再使用语音转写')
    return
  }

  connecting.value = true
  partial.value = ''

  asr = new RealtimeAsr({
    // 上游就绪后再开始采集推流
    onReady: async () => {
      recorder = new PcmRecorder()
      try {
        await recorder.start((chunk) => asr?.sendPcm(chunk))
        connecting.value = false
        recording.value = true
      } catch {
        ElMessage.error('无法访问麦克风，请检查浏览器权限')
        stopAll(false)
      }
    },
    onPartial: (text) => {
      partial.value = text
    },
    // 句子定稿：插入编辑器当前光标处（光标自动移到句尾）
    onFinal: (text) => {
      const editor = props.getEditor?.()
      if (editor && text) {
        try {
          editor.insertText(text)
        } catch {
          // ignore
        }
      }
      partial.value = ''
    },
    onError: (code, msg) => {
      ElMessage.error(msg || '语音识别失败')
      stopAll(false)
    },
    onDone: () => stopAll(false),
    onClose: () => {
      if (recording.value || connecting.value) reset()
    }
  })
  asr.connect()
}

const toggle = () => {
  if (recording.value || connecting.value) stopAll(true)
  else start()
}

onBeforeUnmount(() => stopAll(false))
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.voice-transcribe {
  position: relative;
  flex: none;
}

.vt-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  background: #fff;
  border: 1px solid $border-color;
  border-radius: 7px;
  color: $text-secondary;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
  transition: all 0.2s;

  &__icon {
    font-size: 13px;
  }

  &:hover {
    border-color: $brand-border;
    color: $brand;
    background: $brand-soft;
  }

  // 录音中：主色底 + 脉冲圆点
  &.is-recording {
    background: $brand;
    border-color: $brand;
    color: #fff;

    &:hover {
      opacity: 0.92;
    }
  }

  &.is-connecting {
    opacity: 0.7;
    cursor: progress;
  }

  &__pulse {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #fff;
    animation: vt-pulse 1s ease-in-out infinite;
  }
}

.vt-partial {
  position: absolute;
  top: 34px;
  right: 0;
  z-index: 20;
  display: flex;
  gap: 6px;
  align-items: flex-start;
  width: 260px;
  padding: 8px 10px;
  background: #fff;
  border: 1px solid $border-color;
  border-left: 3px solid $brand;
  border-radius: 8px;
  box-shadow: 0 12px 28px -14px rgba(43, 39, 36, 0.35);
  box-sizing: border-box;

  &__label {
    flex: none;
    font-size: 10.5px;
    font-weight: 500;
    color: $brand;
    line-height: 18px;
  }

  &__text {
    flex: 1;
    min-width: 0;
    font-size: 12px;
    line-height: 18px;
    color: $text-main;
    word-break: break-word;
  }
}

@keyframes vt-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.4;
    transform: scale(0.8);
  }
}

.vt-fade-enter-active,
.vt-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.vt-fade-enter-from,
.vt-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
