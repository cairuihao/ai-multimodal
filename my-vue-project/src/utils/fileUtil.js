import { formatDate } from './dateUtil'

/**
 * 下载指定 URL 的文件（动态创建 a 标签触发）
 * @param {string} url 文件地址
 * @param {string} [filename] 保存的文件名，缺省取 URL 最后一段
 */
export const downloadFile = (url, filename = '') => {
  if (!url) return
  const a = document.createElement('a')
  a.href = url
  a.download = filename || url.split('/').pop() || 'download'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

/**
 * 文本转 Blob 后下载
 * @param {string} text 文本内容
 * @param {string} [filename] 文件名
 * @param {string} [mimeType] MIME 类型
 */
export const downloadText = (
  text,
  filename = 'download.txt',
  mimeType = 'text/plain;charset=utf-8'
) => {
  const blob = new Blob([text], { type: mimeType })
  const url = URL.createObjectURL(blob)
  downloadFile(url, filename)
  // 延迟释放，避免部分浏览器下载被中断
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * 复制文本到剪贴板
 * @param {string} text 待复制文本
 * @returns {Promise<boolean>} 是否复制成功
 */
export const copyToClipboard = async (text) => {
  if (!text) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * 导出会话聊天记录为 txt 文件（内部调用 downloadText）
 * @param {string} title 会话主题
 * @param {Array<{ role: string, content: string, time: number }>} messages 消息列表
 */
export const downloadChatText = (title, messages = []) => {
  const lines = messages.map((msg) => {
    const role = msg.role === 'user' ? '我' : '智能汇 AI'
    const time = formatDate(msg.time, 'YYYY-MM-DD HH:mm')
    return `[${role}] ${time}\n${msg.content}`
  })
  const content = `# ${title || '会话记录'}\n\n${lines.join('\n\n') || '（暂无聊天记录）'}`
  downloadText(content, `${title || '会话记录'}.txt`)
}
