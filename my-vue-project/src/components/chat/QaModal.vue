<template>
  <teleport to="body">
    <transition name="qa-fade">
      <div v-if="visible" class="qa-modal" @click.self="handleClose">
        <div class="qa-modal__mask" @click="handleClose" />
        <div class="qa-modal__panel" @click.stop>
          <!-- 标题行 -->
          <div class="qa-modal__head">
            <div class="qa-modal__titles">
              <h3 class="qa-modal__title">问答</h3>
              <p class="qa-modal__sub">
                已收藏问答 · 共 {{ groups.length }} 组 / {{ chatStore.collections.length }} 条
              </p>
            </div>
            <button class="qa-modal__close" aria-label="关闭" @click="handleClose">
              <el-icon><Close /></el-icon>
            </button>
          </div>

          <!-- 搜索框 -->
          <div class="qa-modal__search">
            <el-icon class="qa-modal__search-icon"><Search /></el-icon>
            <input
              v-model="keyword"
              class="qa-modal__search-input"
              type="text"
              placeholder="搜索问题、回答或会话名"
            />
          </div>

          <!-- 分组折叠卡片列表 -->
          <div class="qa-modal__list">
            <p v-if="chatStore.collectionsLoading" class="qa-modal__empty">加载中...</p>

            <template v-else>
              <section
                v-for="group in filteredGroups"
                :key="group.key"
                class="qa-group"
                :class="{ 'is-open': openKeys.includes(group.key) }"
              >
              <!-- 组标题：首题 + 数量 + 时间 + 取消收藏 -->
              <header class="qa-group__head" @click="toggleGroup(group.key)">
                <div class="qa-group__main">
                  <p class="qa-group__title">{{ group.title }}</p>
                  <p class="qa-group__meta">
                    {{ group.items.length }} 条 · {{ formatDate(group.time, 'YYYY-MM-DD HH:mm') }}
                    <template v-if="group.sessionName"> · {{ group.sessionName }}</template>
                  </p>
                </div>
                <button
                  class="qa-group__cancel"
                  :disabled="cancellingKey === group.key"
                  @click.stop="handleCancelGroup(group)"
                >
                  <el-icon><StarFilled /></el-icon>
                  {{ cancellingKey === group.key ? '取消中' : '取消收藏' }}
                </button>
                <el-icon class="qa-group__arrow"><ArrowDown /></el-icon>
              </header>

                <!-- 组内对话详情：复用聊天消息组件只读渲染 -->
                <div v-show="openKeys.includes(group.key)" class="qa-group__body">
                  <div v-for="item in group.items" :key="item.id" class="qa-group__item">
                    <ChatMessage
                      v-for="message in toPair(item)"
                      :key="message.id"
                      :message="message"
                      :user-name="userName"
                      readonly
                    />
                  </div>
                </div>
              </section>

              <p v-if="!filteredGroups.length" class="qa-modal__empty">
                {{ chatStore.collections.length ? '未找到相关问题' : '还没有收藏的问答，去对话里点收藏试试' }}
              </p>
            </template>
          </div>
        </div>
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Close, Search, ArrowDown, StarFilled } from '@element-plus/icons-vue'
import ChatMessage from '@/components/chat/ChatMessage.vue'
import { useChatStore } from '@/stores/chat'
import { useAuthStore } from '@/stores/auth'
import { formatDate } from '@/utils/dateUtil'

const props = defineProps({
  modelValue: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue'])

const chatStore = useChatStore()
const authStore = useAuthStore()

const visible = computed(() => props.modelValue)
const handleClose = () => emit('update:modelValue', false)

const userName = computed(() => authStore.userInfo?.username || '我')

// 每个批次默认折叠，打开弹窗时自动展开第一组
const openKeys = ref([])
const cancellingKey = ref('')
const toggleGroup = (key) => {
  openKeys.value = openKeys.value.includes(key)
    ? openKeys.value.filter((item) => item !== key)
    : [...openKeys.value, key]
}

// 按收藏批次分组：同一次批量收藏共用一个 collect_batch_id
const groups = computed(() => {
  const map = new Map()
  chatStore.collections.forEach((item) => {
    // 批量收藏一定带 batch_id，兜底处理历史单条收藏
    const key = item.collect_batch_id || `single-${item.id}`
    if (!map.has(key)) {
      map.set(key, { key, items: [], time: 0, sessionName: '' })
    }
    const group = map.get(key)
    const time = item.collection_time || item.create_time || 0
    group.items.push(item)
    group.time = Math.max(group.time, time)
    if (!group.sessionName && item.session_name) group.sessionName = item.session_name
  })

  const list = [...map.values()]
  list.forEach((group) => {
    // 组内按收藏时间正序，保持对话顺序
    group.items.sort((a, b) => (a.collection_time || 0) - (b.collection_time || 0))
    group.title = group.items[0]?.request_text || '（无提问内容）'
  })
  // 组间按最新收藏时间倒序
  return list.sort((a, b) => b.time - a.time)
})

// 搜索：对问题、回答、会话名实时过滤
const keyword = ref('')
const filteredGroups = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  if (!text) return groups.value
  return groups.value
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        [item.request_text, item.response_text, item.session_name, item.model]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(text))
      )
    }))
    .filter((group) => group.items.length)
})

// 收藏记录 → 聊天消息结构（提问 + 回答），交给 ChatMessage 渲染
const toPair = (item) => {
  const time = item.collection_time || item.create_time
  const list = []
  if (item.request_text) {
    list.push({
      id: `${item.id}-q`,
      role: 'user',
      content: item.request_text,
      time
    })
  }
  if (item.response_text) {
    list.push({
      id: `${item.id}-a`,
      role: 'ai',
      content: item.response_text,
      thinking: item.think_text || '',
      mode: item.think_text ? 'deep' : 'quick',
      time,
      favorite: true
    })
  }
  return list
}

// 取消整组收藏：删除该批次所有收藏项，并同步主界面图标
const handleCancelGroup = async (group) => {
  if (cancellingKey.value) return
  cancellingKey.value = group.key
  try {
    const count = await chatStore.cancelCollectionBatch(group.key)
    ElMessage.success(`已取消 ${count} 条收藏`)
    openKeys.value = openKeys.value.filter((key) => key !== group.key)
  } catch {
    // 错误提示已由请求拦截器统一处理
  } finally {
    cancellingKey.value = ''
  }
}

// 打开弹窗时拉取收藏数据，并默认展开第一组
watch(visible, async (open) => {
  if (!open) {
    keyword.value = ''
    openKeys.value = []
    return
  }
  keyword.value = ''
  try {
    await chatStore.loadCollections()
  } catch {
    // 错误提示已由请求拦截器统一处理
  }
  openKeys.value = groups.value.length ? [groups.value[0].key] : []
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.qa-modal {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;

  &__mask {
    position: absolute;
    inset: 0;
    background: rgba(38, 34, 31, 0.28);
    backdrop-filter: blur(3px);
  }

  &__panel {
    position: relative;
    width: 685px;
    max-width: calc(100vw - 48px);
    max-height: calc(100vh - 80px);
    display: flex;
    flex-direction: column;
    padding: 20px 22px 18px;
    background: #fff;
    border: 1px solid $border-color;
    border-radius: 16px;
    box-shadow: 0 40px 80px -50px rgba(43, 39, 36, 0.65);
    box-sizing: border-box;
  }

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex: none;
  }

  &__titles {
    display: flex;
    flex-direction: column;
  }

  &__title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 24.5px;
    color: $text-main;
  }

  &__sub {
    margin: 2px 0 0;
    font-size: 11.5px;
    font-weight: 400;
    line-height: 16px;
    color: $text-muted;
  }

  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: none;
    border-radius: 9999px;
    background: #f1eeea;
    color: $text-muted;
    cursor: pointer;
    transition: background 0.2s, color 0.2s;

    .el-icon {
      font-size: 15px;
    }

    &:hover {
      background: $brand-soft;
      color: $brand;
    }
  }

  &__search {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 40px;
    margin-top: 18px;
    padding: 0 12px;
    background: #fcfbf9;
    border: 1px solid $border-color;
    border-radius: 10px;
    box-sizing: border-box;
    flex: none;

    &-icon {
      font-size: 15px;
      color: $text-muted;
    }

    &-input {
      flex: 1;
      min-width: 0;
      border: none;
      outline: none;
      background: transparent;
      font-size: 13px;
      line-height: 24.5px;
      color: $text-main;

      &::placeholder {
        color: $text-muted;
      }
    }
  }

  &__list {
    flex: 1;
    min-height: 0;
    margin-top: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow-y: auto;
  }

  &__empty {
    text-align: center;
    font-size: 12.5px;
    color: $text-faint;
    padding: 40px 0;
  }
}

.qa-group {
  background: #fff;
  border: 1px solid $border-soft;
  border-radius: 10px;
  transition: background 0.2s, border-color 0.2s;

  &.is-open {
    background: #fffdfb;
    border-color: rgba(255, 127, 80, 0.44);
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 11px 14px;
    cursor: pointer;
    user-select: none;
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    font-size: 13px;
    font-weight: 500;
    line-height: 20px;
    color: $text-main;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__meta {
    margin-top: 2px;
    font-size: 11px;
    line-height: 15px;
    color: $text-muted;
  }

  &__cancel {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
    height: 26px;
    padding: 0 9px;
    border: none;
    border-radius: 8px;
    background: $brand-soft;
    color: $brand;
    font-size: 11px;
    cursor: pointer;
    transition: background 0.2s, opacity 0.2s;

    &:hover {
      background: #ffe0d2;
    }

    &:disabled {
      opacity: 0.6;
      cursor: default;
    }
  }

  &__arrow {
    flex: none;
    font-size: 14px;
    color: $text-muted;
    transition: transform 0.25s, color 0.2s;
  }

  &.is-open &__arrow {
    transform: rotate(180deg);
    color: $brand;
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding: 16px 16px 20px;
    border-top: 1px dashed $border-soft;
  }

  // 一组问答内部：提问与回答之间留出呼吸感
  &__item {
    display: flex;
    flex-direction: column;
    gap: 16px;

    :deep(.message__meta) {
      margin-bottom: 8px;
    }

    :deep(.message__bubble) {
      padding: 15px 17px;
      line-height: 27px;
    }

    :deep(.thinking) {
      margin-bottom: 12px;
    }
  }
}

.qa-fade-enter-active,
.qa-fade-leave-active {
  transition: opacity 0.2s ease;

  .qa-modal__panel {
    transition: transform 0.25s ease, opacity 0.25s ease;
  }
}

.qa-fade-enter-from,
.qa-fade-leave-to {
  opacity: 0;

  .qa-modal__panel {
    transform: translateY(12px) scale(0.98);
    opacity: 0;
  }
}
</style>
