<template>
  <div class="md-content">
    <div
      ref="bodyRef"
      class="md-content__body"
      :class="{ 'is-streaming': streaming }"
      v-html="html"
      @click="handleClick"
    />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { renderMarkdown } from '@/utils/markdown'
import { copyToClipboard } from '@/utils/fileUtil'

const props = defineProps({
  content: {
    type: String,
    default: ''
  },
  // 流式输出中：在最后一个块级元素后追加闪烁光标
  streaming: {
    type: Boolean,
    default: false
  }
})

const bodyRef = ref(null)
const html = computed(() => renderMarkdown(props.content))

// 事件委托：v-html 每次重渲染都会产生新的复制按钮，
// 把监听挂在容器上即可自动覆盖流式更新中新建的代码块
const handleClick = async (event) => {
  const button = event.target.closest('.md-code__copy')
  if (!button || !bodyRef.value?.contains(button)) return
  if (button.dataset.copied === '1') return // 防重复点击

  const code = button.closest('.md-code')?.querySelector('code')?.textContent || ''
  const ok = await copyToClipboard(code)
  if (!ok) return

  button.dataset.copied = '1'
  button.textContent = '已复制'
  button.classList.add('is-copied')

  setTimeout(() => {
    button.textContent = '复制'
    button.classList.remove('is-copied')
    button.dataset.copied = '0'
  }, 1500)
}
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.md-content {
  font-size: 14px;
  line-height: 1.75;
  color: $text-main;
  word-break: break-word;

  &__body {
    > :first-child {
      margin-top: 0;
    }

    > :last-child {
      margin-bottom: 0;
    }
  }

  :deep(p) {
    margin: 0 0 10px;
  }

  // 列表项内的段落不再额外撑高间距
  :deep(li > p) {
    margin: 0;
  }

  :deep(h1),
  :deep(h2),
  :deep(h3),
  :deep(h4),
  :deep(h5),
  :deep(h6) {
    margin: 16px 0 8px;
    font-weight: 600;
    line-height: 1.4;
    color: $text-main;
  }

  :deep(h1) {
    font-size: 20px;
  }

  :deep(h2) {
    font-size: 18px;
  }

  :deep(h3) {
    font-size: 16px;
  }

  :deep(h4) {
    font-size: 14px;
  }

  :deep(ul),
  :deep(ol) {
    margin: 0 0 10px;
    padding-left: 20px;
  }

  :deep(li) {
    margin: 3px 0;
  }

  :deep(blockquote) {
    margin: 0 0 10px;
    padding: 6px 12px;
    border-left: 3px solid $brand;
    border-radius: 0 8px 8px 0;
    background-color: #faf7f3;
    color: $text-secondary;
  }

  :deep(a) {
    color: $brand;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  :deep(hr) {
    margin: 14px 0;
    border: none;
    border-top: 1px solid $border-soft;
  }

  :deep(img) {
    max-width: 100%;
    border-radius: 8px;
  }

  // 行内代码
  :deep(code:not([class*='language-'])) {
    padding: 2px 5px;
    border-radius: 4px;
    background-color: #f5f1ec;
    color: #c7254e;
    font-size: 12.5px;
    font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  }

  // 表格：横向滚动 + 斑马纹 + hover 高亮
  :deep(.md-table-wrap) {
    margin: 0 0 12px;
    overflow-x: auto;
    border: 1px solid $border-soft;
    border-radius: 8px;
  }

  :deep(table) {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }

  :deep(th) {
    padding: 8px 12px;
    border-bottom: 1px solid $border-soft;
    background-color: #faf7f3;
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
  }

  :deep(td) {
    padding: 8px 12px;
    border-bottom: 1px solid $border-soft;
  }

  :deep(tbody tr:nth-child(even)) {
    background-color: #fcfaf8;
  }

  :deep(tbody tr:hover) {
    background-color: $brand-soft;
  }

  :deep(tbody tr:last-child td) {
    border-bottom: none;
  }

  // 代码块
  :deep(.md-code) {
    margin: 0 0 12px;
    border-radius: 10px;
    overflow: hidden;
    background-color: #2d2d2d;
  }

  :deep(.md-code__bar) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 34px;
    padding: 0 12px;
    background-color: #262626;
  }

  :deep(.md-code__lang) {
    font-size: 11px;
    letter-spacing: 0.5px;
    color: #9a9a9a;
  }

  :deep(.md-code__copy) {
    padding: 2px 6px;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: #9a9a9a;
    font-size: 11.5px;
    cursor: pointer;
    transition: color 0.2s, background-color 0.2s;

    &:hover {
      background-color: rgba(255, 255, 255, 0.1);
      color: #fff;
    }

    &.is-copied {
      color: #7ee787;
    }
  }

  :deep(.md-code__pre) {
    margin: 0;
    padding: 12px 14px;
    overflow-x: auto;
    background-color: #2d2d2d;
  }

  :deep(.md-code code) {
    padding: 0;
    background: transparent;
    font-size: 12.5px;
    line-height: 1.6;
    font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
  }

  // 流式光标：挂在最后一个块级元素后，避免破坏布局
  :deep(.md-content__body.is-streaming > *:last-child)::after {
    content: '▍';
    margin-left: 2px;
    color: $brand;
    animation: md-blink 1s steps(2, start) infinite;
  }
}

@keyframes md-blink {
  to {
    visibility: hidden;
  }
}
</style>
