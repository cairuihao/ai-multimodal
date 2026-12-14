<template>
  <div class="vlist-wrap">
    <div ref="viewportRef" class="vlist" @scroll.passive="onScroll">
      <div class="vlist__spacer" :style="{ height: `${totalHeight}px` }">
        <div
          v-for="entry in visibleItems"
          :key="entry.key"
          class="vlist__item"
          :data-key="entry.key"
          :style="{ transform: `translateY(${entry.top}px)` }"
        >
          <slot :item="entry.data" :index="entry.index" />
        </div>
      </div>
    </div>

    <div v-if="hintText" class="vlist__hint">{{ hintText }}</div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  // 消息列表（本地最多 20 条）
  items: {
    type: Array,
    default: () => []
  },
  // 会话标识：切换会话时重置高度缓存并滚到底部
  sessionKey: {
    type: [String, Number],
    default: ''
  },
  // 未测量消息的预估高度
  estimateHeight: {
    type: Number,
    default: 120
  },
  // 消息间距
  gap: {
    type: Number,
    default: 20
  },
  // 可视区上下各预渲染的缓冲行数（预加载）
  overscan: {
    type: Number,
    default: 4
  },
  // 是否正在往上加载更早消息
  loadingMore: {
    type: Boolean,
    default: false
  },
  // 是否还有更早消息
  hasMore: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['reach-top'])

const viewportRef = ref(null)
const scrollTop = ref(0)
const viewportHeight = ref(0)
// 高度缓存：messageId -> 实测高度
const heights = ref({})
const stickToBottom = ref(true)
const atTop = ref(false)

const itemId = (item) => item?.id ?? ''
const heightOf = (item) => heights.value[itemId(item)] ?? props.estimateHeight

// 每条消息的顶部偏移（前缀和）
const offsets = computed(() => {
  const list = props.items
  const result = new Array(list.length)
  let top = 0
  for (let i = 0; i < list.length; i += 1) {
    result[i] = top
    top += heightOf(list[i]) + props.gap
  }
  return result
})

const totalHeight = computed(() => {
  const count = props.items.length
  if (!count) return 0
  return offsets.value[count - 1] + heightOf(props.items[count - 1])
})

// 二分查找：第一个底边大于 y 的消息下标
const findStartIndex = (y) => {
  const list = props.items
  let low = 0
  let high = list.length - 1
  let answer = list.length
  while (low <= high) {
    const mid = (low + high) >> 1
    if (offsets.value[mid] + heightOf(list[mid]) > y) {
      answer = mid
      high = mid - 1
    } else {
      low = mid + 1
    }
  }
  return answer
}

// 仅计算可视区 + 缓冲行，避免渲染全部消息
const visibleItems = computed(() => {
  const count = props.items.length
  if (!count) return []
  const start = Math.max(0, findStartIndex(scrollTop.value) - props.overscan)
  const end = Math.min(
    count - 1,
    findStartIndex(scrollTop.value + viewportHeight.value) + props.overscan
  )
  const result = []
  for (let i = start; i <= end; i += 1) {
    result.push({
      key: itemId(props.items[i]),
      index: i,
      top: offsets.value[i],
      data: props.items[i]
    })
  }
  return result
})

// rAF 节流：滚动事件每帧最多处理一次
const hintText = computed(() => {
  if (props.loadingMore) return '加载更早消息…'
  if (atTop.value && !props.hasMore && props.items.length) return '没有更多消息了'
  return ''
})

let rafId = 0
let lastScrollTop = 0
const onScroll = () => {
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    const el = viewportRef.value
    if (!el) return
    const current = el.scrollTop
    const scrollingUp = current < lastScrollTop
    lastScrollTop = current
    scrollTop.value = current
    stickToBottom.value = el.scrollHeight - current - el.clientHeight < 96
    atTop.value = current <= 4
    // 仅在用户向上滚动且接近顶部时触发加载，避免程序化滚动误触发
    if (scrollingUp && current < 120) emit('reach-top')
  })
}

const scrollToBottom = (behavior = 'auto') => {
  const el = viewportRef.value
  if (!el) return
  el.scrollTo({ top: el.scrollHeight, behavior })
  scrollTop.value = el.scrollHeight
  stickToBottom.value = true
}

// 动态高度测量：ResizeObserver 监听每个已渲染消息
let observer = null
const observedNodes = new Set()

const applyMeasuredHeight = (node) => {
  const key = node.dataset.key
  if (!key) return
  const height = node.offsetHeight
  if (!height) return

  const oldHeight = heights.value[key] ?? props.estimateHeight
  if (Math.abs(height - oldHeight) < 0.5) return

  const index = props.items.findIndex((item) => itemId(item) === key)
  if (index < 0) return

  const top = offsets.value[index]
  const viewport = viewportRef.value
  // 高度变化的消息在视口上方时，补偿 scrollTop，保持阅读位置不跳动
  const wasAbove = viewport && top < viewport.scrollTop - 1
  heights.value[key] = height

  if (wasAbove) {
    nextTick(() => {
      if (!viewport) return
      viewport.scrollTop += height - oldHeight
      scrollTop.value = viewport.scrollTop
    })
  } else if (stickToBottom.value) {
    nextTick(() => scrollToBottom('auto'))
  }
}

// 同步观察者：只观察当前渲染出的节点，移出视口的节点及时取消观察
const syncObservers = async () => {
  await nextTick()
  const el = viewportRef.value
  if (!el || !observer) return

  const nodes = el.querySelectorAll('.vlist__item')
  observedNodes.forEach((node) => {
    if (!node.isConnected) {
      observer.unobserve(node)
      observedNodes.delete(node)
    }
  })
  nodes.forEach((node) => {
    if (!observedNodes.has(node)) {
      observer.observe(node)
      observedNodes.add(node)
    }
    applyMeasuredHeight(node)
  })
}

const updateViewportHeight = () => {
  if (viewportRef.value) viewportHeight.value = viewportRef.value.clientHeight
}

onMounted(async () => {
  observer = new ResizeObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.target === viewportRef.value) {
        updateViewportHeight()
      } else {
        applyMeasuredHeight(entry.target)
      }
    })
  })
  if (viewportRef.value) {
    updateViewportHeight()
    observer.observe(viewportRef.value)
  }
  await syncObservers()
  scrollToBottom('auto')
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  observer?.disconnect()
  observedNodes.clear()
})

// 可视区变化（滚动/测量）后，同步节点的观察状态
watch(visibleItems, syncObservers, { flush: 'post' })

// 切换会话：清空高度缓存并直接定位到底部
watch(
  () => props.sessionKey,
  async () => {
    heights.value = {}
    stickToBottom.value = true
    scrollTop.value = 0
    await nextTick()
    await syncObservers()
    scrollToBottom('auto')
  }
)

// 消息增删：区分「前置加载更早历史」与「追加新消息」
watch(
  () => props.items.map((item) => item.id),
  async (nextIds, prevIds) => {
    const prevCount = prevIds?.length || 0
    if (nextIds.length <= prevCount) return

    const prepended = prevCount > 0 && nextIds[0] !== prevIds[0]
    if (prepended) {
      // 上滑加载：把原首条消息固定在视口顶部，避免页面跳动
      const anchorId = prevIds[0]
      await nextTick()
      await syncObservers()
      await nextTick()
      const index = props.items.findIndex((item) => itemId(item) === anchorId)
      const el = viewportRef.value
      if (index >= 0 && el) {
        el.scrollTop = offsets.value[index]
        scrollTop.value = el.scrollTop
      }
      return
    }

    // 新消息：平滑滚动到底部；首次加载/切换会话直接定位，避免动画误触顶部加载
    stickToBottom.value = true
    await nextTick()
    scrollToBottom(prevCount === 0 ? 'auto' : 'smooth')
  },
  { flush: 'pre' }
)

defineExpose({
  scrollToBottom,
  isNearBottom: () => stickToBottom.value
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.vlist-wrap {
  position: relative;
  height: 100%;
}

.vlist {
  position: relative;
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 22px 24px 8px;
  box-sizing: border-box;

  &__spacer {
    position: relative;
    width: 1040px;
    max-width: 100%;
    margin: 0 auto;
  }

  &__item {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    will-change: transform;
  }

  &__hint {
    position: absolute;
    top: 8px;
    left: 50%;
    padding: 4px 12px;
    border-radius: 999px;
    background-color: rgba(255, 255, 255, 0.92);
    border: 1px solid $border-soft;
    color: $text-muted;
    font-size: 12px;
    transform: translateX(-50%);
    pointer-events: none;
    z-index: 3;
  }
}
</style>
