/**
 * 格式化日期
 * @param {Date|string|number} date 日期对象 / 时间字符串 / 时间戳
 * @param {string} [template] 输出模板，支持 YYYY MM DD HH mm ss
 * @returns {string} 格式化结果，非法日期返回空字符串
 */
export const formatDate = (date, template = 'YYYY-MM-DD HH:mm:ss') => {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return ''

  // 时间单元补零
  const pad = (num) => String(num).padStart(2, '0')
  const units = {
    YYYY: d.getFullYear(),
    MM: pad(d.getMonth() + 1),
    DD: pad(d.getDate()),
    HH: pad(d.getHours()),
    mm: pad(d.getMinutes()),
    ss: pad(d.getSeconds())
  }

  // 按模板替换占位符
  return template.replace(/YYYY|MM|DD|HH|mm|ss/g, (key) => units[key])
}

/**
 * 相对时间描述（如：10 小时前）
 * @param {Date|string|number} date 时间
 * @returns {string}
 */
export const formatRelativeTime = (date) => {
  const time = date instanceof Date ? date.getTime() : new Date(date).getTime()
  if (Number.isNaN(time)) return ''

  const diff = Date.now() - time
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour

  if (diff < minute) return '刚刚'
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`
  return `${Math.floor(diff / day)} 天前`
}
