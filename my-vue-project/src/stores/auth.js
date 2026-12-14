import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getUserInfo, logout as apiLogout } from '@/api/auth'

// 旧方案（localStorage 存 token）遗留的 key，迁移到 HttpOnly Cookie 后清理
const LEGACY_TOKEN_KEY = 'ai_multimodal_token'
const USER_INFO_KEY = 'userInfo'

// 模块加载时清理旧方案遗留的明文 token，避免与 Cookie 方案混淆
try {
  localStorage.removeItem(LEGACY_TOKEN_KEY)
} catch {
  /* 忽略隐私模式等异常 */
}

export const useAuthStore = defineStore('auth', () => {
  // 是否已完成会话校验：刷新页面后重置为 false，由路由守卫触发一次校验
  const checked = ref(false)
  // 当前是否处于登录态（以 cookie 中的 token 校验结果为准）
  const isAuthenticated = ref(false)
  // 用户信息（非敏感，缓存到 localStorage 供刷新后恢复 UI 显示）
  const userInfo = ref(JSON.parse(localStorage.getItem(USER_INFO_KEY) || '{}'))

  const setUserInfo = (info) => {
    userInfo.value = info || {}
    localStorage.setItem(USER_INFO_KEY, JSON.stringify(info || {}))
  }

  const setAuthenticated = (val) => {
    isAuthenticated.value = Boolean(val)
  }

  // 拉取当前用户信息，校验 cookie 中的登录态是否有效
  // silentAuth: true → 401 不弹窗（未登录访问登录页时静默失败）
  const fetchUserInfo = async () => {
    try {
      const info = await getUserInfo({ silentAuth: true })
      setUserInfo(info)
      isAuthenticated.value = true
      checked.value = true
      return info
    } catch {
      isAuthenticated.value = false
      checked.value = true
      return null
    }
  }

  // 登出：通知后端清除 cookie，再清理本地登录态
  const logout = async () => {
    try {
      await apiLogout()
    } catch {
      // 登出接口失败也继续清理本地状态
    }
    isAuthenticated.value = false
    userInfo.value = {}
    localStorage.removeItem(USER_INFO_KEY)
  }

  return { checked, isAuthenticated, userInfo, setUserInfo, setAuthenticated, fetchUserInfo, logout }
})
