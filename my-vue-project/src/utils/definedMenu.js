import { Boot } from '@wangeditor/editor'

// 菜单在工具栏中的唯一 key
export const AI_MENU_KEY = 'aiMenu'

// 下拉面板中的三个 AI 选项
export const AI_OPTIONS = [
  { key: 'summarize', label: 'AI 总结', icon: 'summarize' },
  { key: 'polish', label: 'AI 润色', icon: 'polish' },
  { key: 'translate', label: 'AI 翻译', icon: 'translate' }
]

// 点击 AI 选项时的回调：由编辑器组件注入。
// 菜单是模块级单例先注册的，回调可在编辑器创建时再赋值，避免引用丢失。
let clickHandler = null
export const setAiMenuClickHandler = (fn) => {
  clickHandler = fn
}

/**
 * WantEditor 自定义菜单基础类
 * - title / tag / showDropPanel 为菜单必需属性
 * - 下拉面板包含 AI 总结、AI 润色、AI 翻译三个选项
 * - 视觉样式（颜色/间距/交互态）统一在 NoteEditor.vue 的 :deep 中按项目主题 token 定义
 */
export class CustomMenu {
  constructor() {
    this.title = 'AI工具'
    this.tag = 'button'
    this.showDropPanel = true
  }

  getValue() {
    return ''
  }

  isActive() {
    return false
  }

  isDisabled() {
    return false
  }

  // 构造下拉面板 DOM：返回 DOMElement 以便直接绑定点击事件
  getPanelContentElem(editor) {
    const panel = document.createElement('div')
    panel.className = 'ai-menu-panel'

    AI_OPTIONS.forEach((option) => {
      const item = document.createElement('div')
      item.className = 'ai-menu-item'
      item.dataset.key = option.key
      item.dataset.label = option.label

      const dot = document.createElement('span')
      dot.className = 'ai-menu-item__dot'

      const text = document.createElement('span')
      text.className = 'ai-menu-item__text'
      text.textContent = option.label

      item.appendChild(dot)
      item.appendChild(text)
      item.addEventListener('click', () => {
        if (clickHandler) clickHandler(option.key, option.label, editor)
        editor.hidePanelOrModal()
      })

      panel.appendChild(item)
    })

    return panel
  }

  // 工具栏按钮本身被点击（快捷键等）触发：默认走 AI 总结
  exec(editor, value) {
    if (!value || !clickHandler) return
    const option = AI_OPTIONS.find((item) => item.key === value)
    clickHandler(value, option?.label || value, editor)
  }
}

// 模块级单例注册：只执行一次，避免组件多次创建重复注册
let registered = false
export const registerAiMenu = () => {
  if (registered) return
  Boot.registerMenu({
    key: AI_MENU_KEY,
    factory: () => new CustomMenu()
  })
  registered = true
}
