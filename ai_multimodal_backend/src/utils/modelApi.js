import axios from 'axios'
import readline from 'node:readline'
import { env } from '../config/env.js'

// 统一错误码（对应 API 设计规范）
export const MODEL_ERROR_CODE = {
  PARAM: 1,    // 参数错误
  API: 2,      // 豆包 API 服务异常或网络问题
  AUTH: 3,     // API 密钥无效或权限不足
  TIMEOUT: 4   // 请求超时
}

// 基于axios创建的方舟 API 实例，密钥从环境变量读取
// responseType: stream —— 拿到原始字节流，逐行解析 SSE
const arkClient = axios.create({
  baseURL: env.baseUrl,
  timeout: 60000, // 深度思考首 token 可能较慢，60s 覆盖规范 30s 语义并留余量
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${env.modelApiKey}`
  },
  responseType: 'stream' // 保持原始字节流，逐行解析 SSE
})

/**
 * ModelApi 工具类：豆包对话模型的统一接入层
 * 2.x 模型只有一个 ID，快速/深度两种模式通过 thinking 参数切换，
 * 不再是 1.6 时代的两个独立模型 ID。
 */
export class ModelApi {
  /**
   * 发送一帧 SSE 数据（统一响应结构 { status, data }）
   */
  static sseSend(res, data) {
    res.write(`data: ${JSON.stringify({ status: 0, data })}\n\n`)
  }

  /**
   * 发送错误帧并结束本次 SSE 响应
   * 错误帧结构与设计规范一致：{ status: 1, msg }
   */
  static sseError(res, code, msg) {
    res.write(`data: ${JSON.stringify({ status: code, msg })}\n\n`)
    res.end()
  }

  /**
   * 配置 SSE 响应头
   */
  static setSseHeaders(res) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no') // 防止 Nginx 等代理缓冲流
    res.flushHeaders()
  }

  /**
   * 参数验证：检查必填字段
   * messages 必填且每个元素必须包含 role / content
   * sessionId 必填（chat_data 表外键约束，规范中遗漏，此处补上）
   */
  static validateChatParams({ messages, sessionId }) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return '缺少必需参数：messages'
    }
    const invalid = messages.some(
      (m) => !m || typeof m !== 'object' ||
        typeof m.role !== 'string' ||
        typeof m.content !== 'string' ||
        (m.role !== 'user' && m.role !== 'assistant' && m.role !== 'system')
    )
    if (invalid) {
      return 'messages 格式错误：每个元素需包含 role(user/assistant/system) 和 content'
    }
    if (!sessionId || typeof sessionId !== 'string') {
      return '缺少必需参数：sessionId（聊天记录归属的会话）'
    }
    return null
  }

  /**
   * 按模式动态构建豆包请求参数
   * 两种模式共用同一个 MODEL_ID，差异只在思考配置与输出长度字段：
   * - quick：关闭思考，max_tokens 不含思维链
   * - deep：开启思考，max_completion_tokens 含思维链（规范中的 max_output_tokens 在 Chat API 中对应此字段）
   */
  static buildParams(mode, { messages, temperature, maxTokens, thinking, instructions }) {
    const chatMessages = []
    // instructions 作为临时指令注入为 system 消息
    if (instructions) {
      chatMessages.push({ role: 'system', content: instructions })
    }
    chatMessages.push(...messages)

    const params = {
      model: env.modelId,
      messages: chatMessages,
      stream: true,
      temperature: typeof temperature === 'number' ? temperature : 0.7
    }

    if (mode === 'quick') {
      params.thinking = { type: 'disabled' }
      const limit = Number(maxTokens) || 1000
      params.max_tokens = Math.min(Math.max(limit, 1), 4096)
    } else {
      params.thinking = thinking?.type ? thinking : { type: 'enabled' }
      const limit = Number(maxTokens) || 4096
      params.max_completion_tokens = Math.min(Math.max(limit, 1), 65536)
    }

    return params
  }

  /**
   * 调用豆包流式接口，解析 SSE 并转发给前端
   * 返回 { responseId, answer, thinkText } 供入库使用
   * @param {object} opts.onData(type, content) 每收到一段增量内容时回调
   */
  static async streamChat(res, params, { onData } = {}) {
    const response = await arkClient.post(env.chatPath, params)
    const upstream = response.data

    const reader = readline.createInterface({ input: upstream })
    let responseId = null
    let answer = ''
    let thinkText = ''

    for await (const line of reader) {
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (!payload || payload === '[DONE]') continue

      let chunk
      try {
        chunk = JSON.parse(payload)
      } catch {
        continue // 忽略无法解析的行
      }

      // 上游返回业务错误（如权限不足、参数非法）
      if (chunk.error) {
        const err = new Error(chunk.error.message || '模型服务返回错误')
        err.upstreamStatus = chunk.error.code
        throw err
      }

      const delta = chunk.choices?.[0]?.delta
      if (!delta) continue
      if (!responseId && chunk.id) responseId = chunk.id

      // 思维链增量（仅深度模式会出现）
      if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
        thinkText += delta.reasoning_content
        ModelApi.sseSend(res, { content: delta.reasoning_content, type: 'thinking' })
        onData?.('thinking', delta.reasoning_content)
      }
      // 正式回答增量
      if (typeof delta.content === 'string' && delta.content) {
        answer += delta.content
        ModelApi.sseSend(res, { content: delta.content, type: 'answer' })
        onData?.('answer', delta.content)
      }
    }

    return { responseId, answer, thinkText }
  }

  /**
   * 把上游错误映射为规范错误码
   */
  static mapUpstreamError(err) {
    if (err.code === 'ECONNABORTED') {
      return { code: MODEL_ERROR_CODE.TIMEOUT, msg: '请求超时，模型服务未在限定时间内响应' }
    }
    const status = err.response?.status ?? err.upstreamStatus
    if (status === 401 || status === 403) {
      return { code: MODEL_ERROR_CODE.AUTH, msg: 'API 密钥无效或权限不足' }
    }
    return { code: MODEL_ERROR_CODE.API, msg: `模型服务调用失败：${err.message}` }
  }

  /**
   * 发送结束帧并关闭响应
   */
  static sseComplete(res) {
    ModelApi.sseSend(res, { status: 'completed' })
    res.end()
  }
}

export default ModelApi
