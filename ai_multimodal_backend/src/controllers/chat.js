import { success } from '../utils/response.js'
import { prisma } from '../config/prisma.js' // 引入 Prisma 客户端，用于数据库操作
import { ModelApi } from '../utils/modelApi.js' // 引入模型 API工具类，用于调用豆包模型服务
import {
  collectChats as collectChatsService,
  cancelCollect as cancelCollectService,
  listCollections as listCollectionsService
} from '../services/chat.js'

// 说明：收藏接口的业务逻辑在 services/chat.js。
// 所有记录均归属 req.user.user_id（由 requireAuth 中间件注入）。
// 聊天记录的创建/获取已整合到会话模块（创建对话时自动落库，获取用 GET /sessions/{session_id}），
// 因此不再提供独立的 POST /chat 与 GET /chat。

// 1. setSseHeaders          —— 先写响应头（错误也走 SSE，所以先建流）
// 2. validateChatParams     —— messages / sessionId 必填校验，失败 → sseError(1)
// 3. assertSessionOwned     —— 查库确认 session 属于当前 JWT 用户，不通过抛 bizCode=1
// 4. buildParams(mode, …)   —— 按 quick/deep 组装豆包参数
// 5. streamChat             —— 调豆包，逐帧转发 thinking/answer
// 6. sseComplete            —— 推结束帧 {status:'completed'} 并 end
// 7. saveChatRecord         —— 异步落库（用户提问+AI回答），失败只记日志不影响已推送内容
//    catch                  —— bizCode 直接用；否则 mapUpstreamError 再 sseError

// POST /chat/collect —— 批量收藏聊天记录，生成统一的收藏批次 ID
// 入参：chat_ids[]（每项为 chat_data.response_id）
// 出参：batch_id、collected_count、requested_count
export const collectChats = async (req, res, next) => {
  try {
    const { chat_ids, chatIds } = req.body || {}
    const data = await collectChatsService(req.user.user_id, chat_ids ?? chatIds)
    return success(res, data, '收藏成功')
  } catch (error) {
    next(error)
  }
}

// DELETE /chat/collect —— 批量取消收藏
// 入参：chat_ids[]（body 或 query 逗号分隔）
// 出参：cancelled_count、requested_count
export const cancelCollect = async (req, res, next) => {
  try {
    const { chat_ids, chatIds } = req.body || {}
    const data = await cancelCollectService(
      req.user.user_id,
      chat_ids ?? chatIds ?? req.query.chat_ids
    )
    return success(res, data, '取消收藏成功')
  } catch (error) {
    next(error)
  }
}

// GET /chat/collect —— 当前用户的收藏列表（按收藏时间倒序，分页）
// 入参（query）：page?、limit?
// 出参：collections[]、pagination
export const listCollections = async (req, res, next) => {
  try {
    const { page, limit } = req.query
    const data = await listCollectionsService(req.user.user_id, { page, limit })
    return success(res, data, '获取收藏列表成功')
  } catch (error) {
    next(error)
  }
}

// ---------------------------------------------------------------------------
// AI 对话（豆包模型）
// 2.1 模型只有一个 ID，快速/深度两种模式通过 thinking 参数切换；
// quickThink / deepThink 两个入口共享同一套核心处理逻辑 handleChatStream。
// ---------------------------------------------------------------------------

// 校验会话归属当前用户（chat_data 表外键要求 session 必须存在）
const assertSessionOwned = async (userId, sessionId) => {
  const session = await prisma.session.findUnique({ where: { sessionId } })
  if (!session || session.userId !== userId) {
    const err = new Error('会话不存在或不属于当前用户，请传入当前账号下的有效 sessionId')
    err.bizCode = 1 // 归类为参数错误，避免被当成模型服务异常
    throw err
  }
}

// 聊天记录落库：用户提问 + AI 响应
// 失败只记日志，不影响已经推送给前端的流式响应
const saveChatRecord = async ({ userId, sessionId, requestText, responseText, thinkText, model, responseId }) => {
  try {
    await prisma.chatData.create({
      data: {
        userId,
        sessionId,
        requestText,
        responseText,
        thinkText: thinkText || null,
        model,
        responseId: responseId || null,
        createTime: BigInt(Date.now())
      }
    })
  } catch (err) {
    console.error('聊天记录保存失败:', err.message)
  }
}

/**
 * 共享核心处理逻辑
 * @param {'quick'|'deep'} mode 模式：quick 关闭思考 / deep 开启思考
 */
const handleChatStream = async (req, res, mode) => {
  // 规范要求错误也以 SSE 帧返回，所以先设置响应头再校验
  ModelApi.setSseHeaders(res)

  try {
    const body = req.body || {}
    const messages = body.messages
    // userId 以 JWT 为准（req.user 由 requireAuth 注入），不接受前端传入，防止伪造归属
    const userId = req.user?.user_id
    const sessionId = body.sessionId

    // 1. 参数验证
    const invalidMsg = ModelApi.validateChatParams({ messages, sessionId })
    if (invalidMsg) return ModelApi.sseError(res, 1, invalidMsg)

    // 2. 校验会话归属
    await assertSessionOwned(userId, sessionId)

    // 3. 按模式动态构建参数
    const params = ModelApi.buildParams(mode, {
      messages, // 聊天消息列表，包含用户/助手/系统指令
      temperature: body.temperature, // 温度参数，控制模型输出的随机性
      // 两个入口的输出长度字段名不同，统一从 maxTokens 入参读取
      maxTokens: body.max_tokens ?? body.max_output_tokens,
      thinking: body.thinking, // 是否开启思考模式，默认 false
      instructions: body.instructions // 自定义指令，如设置模型参数
    })

    // 4. 调用豆包并逐帧转发（thinking / answer）
    const requestText = messages.filter((m) => m.role === 'user').pop()?.content ?? '' // 用户提问
    const { responseId, answer, thinkText } = await ModelApi.streamChat(res, params)

    // 5. 发送结束帧
    ModelApi.sseComplete(res)

    // 6. 响应结束后保存聊天记录
    await saveChatRecord({
      userId,
      sessionId,
      requestText,
      responseText: answer,
      thinkText,
      model: params.model,
      responseId
    })
  } catch (err) {
    // 已经推送过部分内容仍可继续发错误帧；SSE 允许一帧错误后结束
    // 业务校验类错误（如会话归属）按参数错误返回，其余才映射为模型服务错误
    const mapped = err.bizCode
      ? { code: err.bizCode, msg: err.message }
      : ModelApi.mapUpstreamError(err)
    ModelApi.sseError(res, mapped.code, mapped.msg)
  }
}

// POST /chat/quick-think —— 快速思考模式（关闭思维链，低延迟）
export const quickThink = (req, res) => handleChatStream(req, res, 'quick')

// POST /chat/deep-think —— 深度思考模式（先推思维链再推答案）
export const deepThink = (req, res) => handleChatStream(req, res, 'deep')
