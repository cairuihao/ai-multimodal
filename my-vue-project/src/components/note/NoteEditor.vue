<template>
  <div ref="wrapRef" class="note-editor" @keydown="onContainerKeydown">
    <!-- 1. 工具栏 -->
    <div class="note-editor__toolbar">
      <Toolbar
        :editor="editorRef"
        :defaultConfig="toolbarConfig"
        mode="default"
        style="flex: 1; min-width: 0; border-bottom: none;"
      />
      <!-- 语音转写：点击录音，实时识别并插入正文 -->
      <VoiceTranscribe :get-editor="() => editorRef" />
    </div>

    <!-- 2. 标题输入框 -->
    <div class="note-editor__title">
      <input
        v-model="title"
        class="note-editor__title-input"
        type="text"
        placeholder="请输入笔记标题"
      />
    </div>

    <!-- 3. 正文编写区 -->
    <div class="note-editor__content">
      <Editor
        v-model="valueHtml"
        :defaultConfig="editorConfig"
        mode="default"
        style="height: 100%; overflow-y: auto;"
        @on-created="handleCreated"
      />
    </div>

    <!-- AI 写作弹窗：坐标由本组件根据选区计算后传入 -->
    <AiWritePopup
      v-model="aiPopupVisible"
      :position="aiPopupPos"
      :context-text="aiContextText"
      :context-label="aiContextLabel"
      :show-menu="aiShowMenu"
      :loading="aiLoading"
      :generated-text="aiGeneratedText"
      @submit="onAiSubmit"
      @confirm-insert="onConfirmInsert"
      @cancel="onAiCancel"
      @mask-click="onAiMaskClick"
      @close="closeAiPopup"
    />
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Editor, Toolbar } from '@wangeditor/editor-for-vue'
import '@wangeditor/editor/dist/css/style.css'
import {
  registerAiMenu,
  setAiMenuClickHandler,
  AI_MENU_KEY
} from '@/utils/definedMenu'
import AiWritePopup from '@/components/note/AiWritePopup.vue'
import VoiceTranscribe from '@/components/note/VoiceTranscribe.vue'
import { ACTION_TO_OP, streamAiWrite } from '@/api/aiWrite'

const props = defineProps({
  // 当前选中的笔记：{ id, title, content }
  note: {
    type: Object,
    default: null
  },
  // 详情加载期间避免编辑器误触发自动保存
  loading: {
    type: Boolean,
    default: false
  }
})
const emit = defineEmits(['change'])

// 注册自定义 AI 菜单（模块级单例，仅注册一次）
registerAiMenu()

// 编辑器实例用 shallowRef，避免对复杂对象做深度响应式
const editorRef = shallowRef()
// 编辑器 HTML 内容用 ref
const valueHtml = ref('')
const title = ref('')
const wrapRef = ref(null)
// 回填后端详情属于程序更新，不应作为用户编辑触发自动保存
let hydrating = false

// 兼容旧数据：之前全局 XSS 中间件把 HTML 存成了 &lt;p&gt;，加载时还原一次。
// 新数据由后端白名单清洗，不会再产生这种转义内容。
const decodeLegacyNoteHtml = (html) => {
  if (typeof html !== 'string' || !/&lt;\/?[a-z][\s\S]*&gt;/i.test(html)) return html || ''
  const textarea = document.createElement('textarea')
  textarea.innerHTML = html
  return textarea.value
}

// AI 写作弹窗状态
const aiPopupVisible = ref(false)
const aiPopupPos = ref({ x: 120, y: 120 })
// 准备好的上下文文本 / 标签：选中内容 / 光标前内容 / 全文
const aiContextText = ref('')
const aiContextLabel = ref('')
// 无上下文内容时隐藏快捷菜单，仅保留输入框
const aiShowMenu = ref(true)
const aiLoading = ref(false)
// 流式累积的生成文本（实时写入弹窗预览）
const aiGeneratedText = ref('')
// 用于中断流式请求
const aiAbortController = ref(null)
// 唤出弹窗时保存的编辑器选区（Slate location），用于生成后回写到原位置。
// 注意：必须用非响应式的普通变量保存——若放进 ref，Vue 会把 path/offset 等
// 做成响应式代理，回传 editor.select / insertText 时 Slate 会抛
// "property 'path' is a read-only and non-configurable data property"。
let savedSelection = null

// 工具栏配置：插入 AI 自定义菜单，排除默认的视频分组菜单
const toolbarConfig = {
  insertKeys: { index: 0, keys: [AI_MENU_KEY] },
  excludeKeys: ['group-video']
}

// 编辑器基础配置
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '')
const editorConfig = {
  placeholder: isMac ? '按 ⌘ + ⌥ 键 呼出 AI 写作' : '按 Ctrl + Alt 键 呼出 AI 写作',
  MENU_CONF: {}
}

// 编辑器创建完成：保存实例、注入 AI 菜单点击回调
const handleCreated = (editor) => {
  editorRef.value = editor
  // 工具栏 AI 工具菜单 → 取全文并自动触发对应操作
  setAiMenuClickHandler((key) => {
    openFromToolbar(key)
  })
}

// 选中笔记变化时回填标题与正文
watch(
  () => props.note,
  (note) => {
    hydrating = true
    if (!note) {
      title.value = ''
      valueHtml.value = ''
    } else {
      title.value = note.title || ''
      valueHtml.value = decodeLegacyNoteHtml(note.content)
    }
    nextTick(() => {
      hydrating = false
    })
  },
  { immediate: true }
)

// 标题 / 正文变化：向父组件抛出，由父组件决定保存策略
const emitChange = () => {
  if (!props.note || hydrating || props.loading) return
  emit('change', {
    id: props.note.id,
    title: title.value,
    content: valueHtml.value
  })
}
watch(title, emitChange)
watch(valueHtml, emitChange)

// 获取编辑器可编辑 DOM 节点（wangEditor v5 基于 Slate，渲染为 [data-slate-editor]）
const getEditableEl = () =>
  wrapRef.value?.querySelector('[data-slate-editor="true"]') || null

// 保存当前编辑器选区：深拷贝 Slate location，避免后续状态变化导致引用被改
const saveEditorSelection = () => {
  const editor = editorRef.value
  if (!editor || !editor.selection) return null
  try {
    return JSON.parse(JSON.stringify(editor.selection))
  } catch {
    return editor.selection
  }
}

// 取当前选中文本：优先编辑器 API，兜底 window.getSelection
const getSelectedText = () => {
  const editor = editorRef.value
  if (editor) {
    try {
      const t = editor.getSelectionText() || ''
      if (t) return t
    } catch {
      // ignore
    }
  }
  const sel = window.getSelection()
  return sel ? sel.toString() : ''
}

// 取光标位置之前的文本（基于 DOM Range，与编辑器渲染内容一致）
const getTextBeforeCursor = () => {
  const el = getEditableEl()
  const sel = window.getSelection()
  if (!el || !sel || !sel.rangeCount) return ''
  const range = sel.getRangeAt(0)
  if (!el.contains(range.startContainer)) return ''
  const pre = document.createRange()
  pre.selectNodeContents(el)
  try {
    pre.setEnd(range.startContainer, range.startOffset)
  } catch {
    return ''
  }
  return pre.toString()
}

// 统一准备用于 AI 处理的上下文内容：
//   1. 有选中文本 → 选中内容（已选）
//   2. 无选中     → 光标位置之前的文本（光标前）
//   3. 无内容     → 空（隐藏快捷菜单，仅保留输入框）
const prepareContext = () => {
  const selected = getSelectedText()
  if (selected) return { text: selected, label: '已选' }
  const before = getTextBeforeCursor()
  if (before) return { text: before, label: '光标前' }
  return { text: '', label: '' }
}

// 取编辑器全文（工具栏 AI 工具菜单使用）
const getFullText = () => {
  const editor = editorRef.value
  if (editor && typeof editor.getText === 'function') {
    try {
      return editor.getText() || ''
    } catch {
      // ignore
    }
  }
  const el = getEditableEl()
  return el ? el.innerText || '' : ''
}

// 弹窗锚点坐标：选区位置优先，否则取编辑区容器
const getAnchorRect = () => {
  const sel = window.getSelection()
  if (sel && sel.rangeCount) {
    const rect = sel.getRangeAt(0).getBoundingClientRect()
    if (rect.width || rect.height || rect.top || rect.bottom) return rect
  }
  const el =
    wrapRef.value?.querySelector('.w-e-text-container') || wrapRef.value
  return el?.getBoundingClientRect() || { left: 120, top: 160, bottom: 200 }
}

const POPUP_W = 340
const POPUP_H = 260
// 根据锚点矩形计算弹窗位置，并做视口边界修正
const positionPopup = (rect) => {
  let x = rect.left
  let y = rect.bottom + 8
  x = Math.min(Math.max(8, x), window.innerWidth - POPUP_W - 8)
  if (y + POPUP_H > window.innerHeight - 8) {
    y = Math.max(8, rect.top - POPUP_H - 8)
  }
  aiPopupPos.value = { x, y }
}

// 呼出 AI 写作弹窗（Ctrl / ⌘ + Alt）
const openAiWritePopup = () => {
  savedSelection = saveEditorSelection()
  const ctx = prepareContext()
  aiContextText.value = ctx.text
  aiContextLabel.value = ctx.label
  aiShowMenu.value = !!ctx.text
  positionPopup(getAnchorRect())
  aiGeneratedText.value = ''
  aiLoading.value = false
  aiPopupVisible.value = true
}

// 工具栏 AI 工具菜单：取全文作为上下文，打开弹窗并自动触发对应操作
const openFromToolbar = (key) => {
  const editor = editorRef.value
  if (!editor) return
  savedSelection = saveEditorSelection()
  const fullText = getFullText()
  aiContextText.value = fullText
  aiContextLabel.value = fullText ? '全文' : ''
  aiShowMenu.value = !!fullText
  // 定位到工具栏 AI 按钮附近
  const btn = wrapRef.value?.querySelector('[data-menu-key="aiMenu"]')
  const rect = btn?.getBoundingClientRect() || getAnchorRect()
  positionPopup(rect)
  aiGeneratedText.value = ''
  aiLoading.value = false
  aiPopupVisible.value = true
  if (fullText.trim()) {
    nextTick(() => startGeneration(key, fullText))
  }
}

const onContainerKeydown = (event) => {
  // Mac 用 ⌘(meta) + ⌥(alt)，Windows / Linux 用 Ctrl + Alt
  if (!((event.ctrlKey || event.metaKey) && event.altKey)) return
  if (!aiPopupVisible.value) openAiWritePopup()
}

// 生成结果回写到编辑器：恢复选区后插入（有选中则替换，无选中则在光标处插入）。
// editor.insertText 会自动把光标移动到插入内容的结尾。
const insertAiResult = (text) => {
  const editor = editorRef.value
  if (!editor || !text) return
  // 先恢复唤出弹窗时保存的选区（savedSelection 为普通对象，非响应式）
  if (savedSelection) {
    try {
      editor.select(savedSelection)
    } catch {
      // 选区可能已失效，忽略，走后续兜底插入
    }
  }
  try {
    editor.insertText(text)
  } catch {
    // 兜底：若当前无有效选区，聚焦后移到末尾再插入
    try {
      editor.focus()
      editor.insertText(text)
    } catch (e) {
      ElMessage.error('插入失败，请手动粘贴内容')
      return
    }
  }
  try {
    editor.focus()
  } catch {
    // ignore
  }
}

// 统一发起流式生成：action 决定 operation_type，content 为已拼接好的完整内容
const startGeneration = async (action, content) => {
  if (aiLoading.value) return
  aiLoading.value = true
  aiGeneratedText.value = ''
  aiAbortController.value = new AbortController()
  try {
    await streamAiWrite({
      operation_type: ACTION_TO_OP[action],
      content,
      signal: aiAbortController.value.signal,
      onDelta: (chunk) => {
        aiGeneratedText.value += chunk
      }
    })
  } catch (error) {
    // 主动中断保留已生成内容，不弹错误
    if (error?.name !== 'AbortError') {
      ElMessage.error(error?.message || 'AI 生成失败，请稍后重试')
    }
  } finally {
    aiLoading.value = false
    aiAbortController.value = null
  }
}

// 弹窗提交：按规则拼接「指令 + 上下文」后发起生成
//   有上下文 → instruction + 上下文；无上下文 → 仅 instruction（输入框内容）
const onAiSubmit = ({ action, instruction }) => {
  const base = aiContextText.value
  let content
  if (base) {
    content = instruction ? `${instruction}\n${base}` : base
  } else {
    content = instruction || ''
  }
  if (!content.trim()) {
    ElMessage.warning('请输入内容或选中文本')
    return
  }
  startGeneration(action, content)
}

// 确认插入：把预览内容写入编辑器原选区位置，然后关闭弹窗
const onConfirmInsert = () => {
  insertAiResult(aiGeneratedText.value)
  closeAiPopup()
}

// 中断当前生成（ESC）：停止流式响应，保留已生成内容供预览
const onAiCancel = () => {
  aiAbortController.value?.abort()
}

// 点击加载蒙层：提示用户可按 ESC 中断
const onAiMaskClick = () => {
  ElMessage.warning('AI 正在生成中，按 ESC 可中断生成')
}

// 关闭弹窗并中断未完成的生成
const closeAiPopup = () => {
  aiAbortController.value?.abort()
  aiLoading.value = false
  aiGeneratedText.value = ''
  aiPopupVisible.value = false
}

// 组件卸载时销毁编辑器实例，释放内存
onBeforeUnmount(() => {
  const editor = editorRef.value
  if (editor) {
    editor.destroy()
    editorRef.value = null
  }
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.note-editor {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #fff;
  border: 1px solid $border-color;
  border-radius: 12px;
  overflow: hidden;

  &__toolbar {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    border-bottom: 1px solid $border-soft;
    background: #fff;

    :deep(.w-e-bar) {
      border: none;
    }

    // 自定义 AI 菜单按钮：用项目主色的浅底 + 描边，比纯色块更克制、融入工具栏
    :deep(.w-e-bar-item button[data-menu-key='aiMenu']) {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 26px;
      padding: 0 10px;
      background: $brand-soft;
      border: 1px solid $brand-border;
      border-radius: 7px;
      color: $brand;
      font-weight: 600;
      line-height: 1;
      transition: background-color 0.2s, box-shadow 0.2s;
    }

    // 主色小圆点，作为 AI 入口的识别符号
    :deep(.w-e-bar-item button[data-menu-key='aiMenu']::before) {
      content: '';
      flex: none;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: $brand;
      box-shadow: 0 0 0 3px rgba(255, 127, 80, 0.18);
    }

    :deep(.w-e-bar-item button[data-menu-key='aiMenu']:hover) {
      background: #ffe3d6;
      box-shadow: 0 2px 8px -4px rgba(255, 127, 80, 0.5);
    }
  }

  // AI 下拉面板：白底 + 左侧主色强调条，与卡片体系一致
  :deep(.ai-menu-panel) {
    min-width: 148px;
    padding: 6px;
    background: #fff;
    border: 1px solid $border-color;
    border-left: 3px solid $brand;
    border-radius: 10px;
    box-shadow: 0 12px 28px -14px rgba(43, 39, 36, 0.35);
    box-sizing: border-box;
  }

  :deep(.ai-menu-item) {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 8px 10px;
    border-radius: 7px;
    cursor: pointer;
    transition: background-color 0.15s;
  }

  :deep(.ai-menu-item__dot) {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: $brand;
    opacity: 0.55;
    transition: opacity 0.15s, transform 0.15s;
  }

  :deep(.ai-menu-item__text) {
    font-size: 13px;
    line-height: 20px;
    color: $text-main;
    transition: color 0.15s;
  }

  :deep(.ai-menu-item:hover) {
    background: $brand-soft;
  }

  :deep(.ai-menu-item:hover .ai-menu-item__dot) {
    opacity: 1;
    transform: scale(1.15);
  }

  :deep(.ai-menu-item:hover .ai-menu-item__text) {
    color: $brand;
    font-weight: 500;
  }

  &__title {
    flex: none;
    padding: 14px 20px 10px;
    border-bottom: 1px solid $border-soft;

    &-input {
      width: 100%;
      border: none;
      outline: none;
      background: transparent;
      text-align: center;
      font-family: 'PingFang SC', sans-serif;
      font-size: 20px;
      font-weight: 600;
      line-height: 28px;
      color: $text-main;

      &::placeholder {
        text-align: center;
        color: $text-faint;
        font-weight: 400;
      }
    }
  }

  &__content {
    flex: 1;
    min-height: 0;
    padding: 4px 12px 12px;

    :deep(.w-e-text-container) {
      border: none !important;
    }

    :deep(.w-e-scroll) {
      padding: 8px 12px;
    }
  }
}
</style>
