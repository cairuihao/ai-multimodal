import MarkdownIt from 'markdown-it'
import Prism from 'prismjs'
// Prism 语言包：核心已内置 markup / css / clike / javascript
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-java'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-sql'
import 'prismjs/themes/prism-tomorrow.css'

// 常见别名 → Prism 语言名
const LANG_ALIAS = {
  js: 'javascript',
  javascript: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  tsx: 'typescript',
  py: 'python',
  python: 'python',
  java: 'java',
  css: 'css',
  sql: 'sql',
  html: 'markup',
  xml: 'markup',
  vue: 'markup',
  json: 'json',
  bash: 'bash',
  sh: 'bash',
  shell: 'bash',
  md: 'markdown',
  markdown: 'markdown'
}

const escapeHtml = (str) =>
  str.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  )

const md = new MarkdownIt({
  html: false, // 禁止原始 HTML，避免 AI 输出注入
  linkify: true,
  breaks: true
})

// 代码块：语言标签 + 一键复制按钮 + Prism 高亮
md.renderer.rules.fence = (tokens, idx) => {
  const token = tokens[idx]
  const info = (token.info || '').trim().split(/\s+/)[0]
  const langKey = info.toLowerCase()
  const lang = LANG_ALIAS[langKey] || langKey
  const grammar = lang ? Prism.languages[lang] : null
  const code = token.content
  const highlighted = grammar ? Prism.highlight(code, grammar, lang) : escapeHtml(code)
  const label = (info || 'TEXT').toUpperCase()

  return `<div class="md-code">
  <div class="md-code__bar"><span class="md-code__lang">${escapeHtml(label)}</span><button type="button" class="md-code__copy" data-copied="0">复制</button></div>
  <pre class="md-code__pre"><code class="language-${escapeHtml(lang || 'text')}">${highlighted}</code></pre>
</div>`
}

// 表格外层包裹滚动容器，避免宽表格撑破气泡
const defaultTokenRender = (tokens, idx, options, env, self) =>
  self.renderToken(tokens, idx, options)
const tableOpen = md.renderer.rules.table_open || defaultTokenRender
const tableClose = md.renderer.rules.table_close || defaultTokenRender
md.renderer.rules.table_open = (...args) => `<div class="md-table-wrap">${tableOpen(...args)}`
md.renderer.rules.table_close = (...args) => `${tableClose(...args)}</div>`

/**
 * 把 Markdown 文本渲染为安全的 HTML 字符串
 * @param {string} content Markdown 原文
 * @returns {string} HTML
 */
export const renderMarkdown = (content = '') => md.render(String(content))

export { LANG_ALIAS }
