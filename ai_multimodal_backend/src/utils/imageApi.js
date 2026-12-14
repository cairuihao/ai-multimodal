import axios from 'axios'
import { env } from '../config/env.js'
import { ApiError } from './ApiError.js'

// 方舟图片生成客户端：与对话模型共用 BASE_URL / MODEL_API_KEY。
// response_format 固定 url —— 由后端下载落盘，再把本地路径返回前端。
const arkImageClient = axios.create({
  baseURL: env.baseUrl,
  timeout: env.image.timeout,
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${env.modelApiKey}`
  }
})

/**
 * 调用豆包图片生成接口，返回远程图片地址列表
 * @param {object} payload 已按方舟协议组装好的请求体
 * @returns {Promise<{ urls: string[], usage: object|null }>}
 */
export const requestImageGeneration = async (payload) => {
  try {
    const { data } = await arkImageClient.post(env.image.path, payload)
    const list = Array.isArray(data?.data) ? data.data : []
    const urls = list.map((item) => item?.url).filter(Boolean)

    if (urls.length === 0) {
      throw new ApiError('图像生成服务未返回图片地址', 502)
    }
    return { urls, usage: data?.usage ?? null }
  } catch (err) {
    // ApiError 由上面主动抛出，原样透传
    if (err instanceof ApiError) throw err

    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
      throw new ApiError('图像生成请求超时，请稍后重试', 504)
    }

    const status = err.response?.status
    const errorInfo = err.response?.data?.error || {}
    const upstreamMsg = errorInfo.message || err.message

    if (errorInfo.code === 'AccountOverdueError') {
      throw new ApiError('火山方舟账号已欠费，请充值后重试', 402)
    }
    // 模型 ID 写错 / 未开通该模型时上游返回此错误，直接把实际传入的 model 带出来便于排查
    if (errorInfo.code === 'InvalidEndpointOrModel.NotFound') {
      throw new ApiError(`模型不存在或无访问权限：${payload.model}，请检查 model 参数`, 400)
    }
    if (status === 401 || status === 403) {
      throw new ApiError('图像生成服务鉴权失败，请检查 API Key 或模型权限', 502)
    }
    // 方舟的 SetLimitExceeded 也返回 429，但含义是账号用量已达上限，不是频率限制
    if (errorInfo.code === 'SetLimitExceeded') {
      throw new ApiError('该模型用量已达账号限额，请在方舟控制台调整限额或关闭「安全体验模式」', 429)
    }
    if (status === 429) {
      throw new ApiError('图像生成请求过于频繁，请稍后重试', 429)
    }
    if (status === 400) {
      const error = new ApiError(`图像生成参数错误：${upstreamMsg}`, 400)
      // 保留上游原始文案，便于上层判断是否为「模型不支持某参数」并做降级
      error.upstreamMessage = upstreamMsg
      throw error
    }
    throw new ApiError(`图像生成服务调用失败：${upstreamMsg}`, 502)
  }
}
