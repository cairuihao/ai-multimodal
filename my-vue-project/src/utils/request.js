import axios from 'axios'
import { ElLoading, ElMessage, ElMessageBox } from 'element-plus'
import router from '@/router'
import { useAuthStore } from '@/stores/auth'

// 后端统一使用 /api/v1 前缀，直接请求服务地址（开发环境后端已允许 localhost:3000 跨域）
// 不固定 Content-Type：JSON 由 axios 自动设置，FormData（含头像上传）自动带 boundary
const service = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 15000,
  // 跨域请求自动携带 httpOnly Cookie（后端 CORS 已开启 credentials + 具体 origin）
  withCredentials: true
})

// ---------- loading：多请求共用一个弹窗 ----------
let loadingInstance = null
let loadingCount = 0

const openLoading = () => {
  if (loadingCount === 0) {
    loadingInstance = ElLoading.service({
      lock: true,
      text: '加载中...',
      background: 'rgba(0, 0, 0, 0.4)',
      showClose: true,
      duration: 0 // 持续显示，直到手动关闭
    })
  }
  loadingCount++
}

// 强制关闭（可用于异常兜底）
export const closeLoading = () => {
  loadingCount = 0
  loadingInstance?.close()
  loadingInstance = null
}

const hideLoading = () => {
  loadingCount = Math.max(loadingCount - 1, 0)
  if (loadingCount === 0) closeLoading()
}

// ---------- 请求拦截器 ----------
service.interceptors.request.use(
  (config) => {
    // token 存于 httpOnly Cookie，浏览器随 withCredentials 自动携带，无需手动注入 Authorization

    // 清理 GET 空参数（undefined / null / ''）
    if (config.method === 'get' && config.params) {
      config.params = Object.fromEntries(
        Object.entries(config.params).filter(
          ([, value]) => value !== undefined && value !== null && value !== ''
        )
      )
    }

    // 单个请求可通过 { loading: false } 跳过 loading
    if (config.loading !== false) openLoading()
    return config
  },
  (error) => Promise.reject(error)
)

// ---------- 响应拦截器 ----------
service.interceptors.response.use(
  (response) => {
    hideLoading()
    const res = response.data

    // 非 JSON（如文件流）直接返回
    if (!res || typeof res !== 'object') return res

    // 新版接口：{ status, message, data }
    if ('status' in res) {
      if (res.status === 0) return res.data
      const message = res.message || '请求失败'
      ElMessage.error(message)
      return Promise.reject(new Error(message))
    }

    if (!('code' in res)) return res

    // 旧版接口：{ code, message, data }，业务成功统一返回 data
    if (res.code === 0 || res.code === 200) return res.data

    ElMessage.error(res.message || '请求失败')
    return Promise.reject(new Error(res.message || '请求失败'))
  },
  (error) => {
    hideLoading()
    const { response } = error

    // 无响应：超时 / 断网
    if (!response) {
      ElMessage.error(
        error.code === 'ECONNABORTED' ? '请求超时，请稍后重试' : '网络异常，请检查网络连接'
      )
      return Promise.reject(error)
    }

    // 401：区分「登录失败」和「登录态过期」两类
    if (response.status === 401) {
      const config = error.config || {}
      const url = config.url || ''
      const isAuthEndpoint = /\/auth\/(login|register)/.test(url)
      const message = response.data?.message || '请求失败'

      // 静默校验会话的请求（如启动时拉取用户信息）：401 仅表示未登录，不弹窗不提示
      if (config.silentAuth) {
        return Promise.reject(error)
      }

      // 登录/注册等公开接口的 401（账号或密码错误）→ 只 toast
      if (isAuthEndpoint) {
        ElMessage.error(message)
        return Promise.reject(error)
      }

      // 其余 401 视为登录态失效
      handleUnauthorized(message)
      return Promise.reject(error)
    }

    const errorMap = {
      400: '请求参数错误',
      403: '没有访问权限',
      404: '请求资源不存在',
      500: '服务器内部错误',
      502: '网关错误',
      503: '服务暂不可用'
    }
    ElMessage.error(response.data?.message || errorMap[response.status] || `请求失败（${response.status}）`)
    return Promise.reject(error)
  }
)

let unauthorizedShown = false

const handleUnauthorized = (message = '登录状态已过期，请重新登录') => {
  if (unauthorizedShown) return
  unauthorizedShown = true

  ElMessageBox.confirm(message, '提示', {
    confirmButtonText: '重新登录',
    cancelButtonText: '取消',
    type: 'warning'
  })
    .then(() => {
      useAuthStore().logout()
      router.push('/login')
    })
    .catch(() => {})
    .finally(() => {
      unauthorizedShown = false
    })
}

// ---------- 请求方法 ----------
export const get = (url, params, config = {}) => service.get(url, { params, ...config })

export const post = (url, data, config = {}) => service.post(url, data, config)

export const put = (url, data, config = {}) => service.put(url, data, config)

export const patch = (url, data, config = {}) => service.patch(url, data, config)

export const del = (url, params, config = {}) => service.delete(url, { params, ...config })

export default service
