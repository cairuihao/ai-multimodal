/**
 * 写入 Cookie（编码字符，全站路径）
 * @param {string} name 名称
 * @param {string} value 值
 * @param {number} [days] 过期天数，默认 7 天；传 0 或负数表示会话级 / 立即过期
 */
export const setCookie = (name, value, days = 7) => {
  let expires = ''
  if (days) {
    const date = new Date()
    date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000)
    expires = `; expires=${date.toUTCString()}`
  }
  document.cookie = `${name}=${encodeURIComponent(value)}${expires}; path=/`
}

/**
 * 读取 Cookie（分割字符串，匹配名称并解码）
 * @param {string} name 名称
 * @returns {string} 值，不存在返回空字符串
 */
export const getCookie = (name) => {
  const cookies = document.cookie ? document.cookie.split('; ') : []
  for (const item of cookies) {
    const index = item.indexOf('=')
    const key = index > -1 ? item.slice(0, index) : item
    if (key === name) {
      return decodeURIComponent(item.slice(index + 1))
    }
  }
  return ''
}

/**
 * 删除 Cookie（设为过期时间，由浏览器自动清除）
 * @param {string} name 名称
 */
export const removeCookie = (name) => {
  setCookie(name, '', -1)
}
