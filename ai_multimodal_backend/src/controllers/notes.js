import { success } from '../utils/response.js'
import ModelApi from '../utils/modelApi.js'
import * as noteService from '../services/notes.js'

// 说明：控制器只做参数解析与响应，业务逻辑放在 services/notes.js。
// AI 辅助写作（aiAssistStream）复用 ModelApi 接入豆包快速思考模型。
// 笔记与会话一对一关联；按需求，创建时 userId 由请求体传入（未强制登录鉴权）。

// POST /notes —— 创建笔记并关联笔记会话
// 入参（请求体）：sessionId, noteData{ title, content }, userId
// 出参：note{ note_id, session_id, title, content, created_at, updated_at, ... }
export const createNote = async (req, res, next) => {
  try {
    const { sessionId, noteData = {}, userId } = req.body || {}
    const note = await noteService.createNote(userId, {
      sessionId,
      title: noteData.title,
      content: noteData.content
    })
    return success(res, note, '创建成功')
  } catch (err) {
    return next(err)
  }
}

// GET /notes/:session_id —— 查询指定会话的笔记详情
// 入参：session_id（路径参数）
// 出参：note{ note_id, session_id, title, content, created_at, updated_at, ... }
export const getNote = async (req, res, next) => {
  try {
    const note = await noteService.getNote(req.params.session_id)
    return success(res, note)
  } catch (err) {
    return next(err)
  }
}

// PATCH /notes/:session_id —— 更新笔记标题 / 内容
// 入参（请求体）：noteData{ title?, content? }（至少一个）
// 出参：note{ note_id, session_id, title, content, updated_at, ... }
export const updateNote = async (req, res, next) => {
  try {
    const { noteData = {} } = req.body || {}
    const note = await noteService.updateNote(req.params.session_id, {
      title: noteData.title,
      content: noteData.content
    })
    return success(res, note, '更新成功')
  } catch (err) {
    return next(err)
  }
}

// POST /notes/ai-assist/stream —— AI 辅助写作（SSE 流式）
// 入参：operation_type?（polish / summary / translate / continue，非必传）、
//       content（待处理文本，必传）
// 出参：text/event-stream 事件流（不套 JSON 响应结构）
// 只调用快速思考模型（thinking disabled）

// 各操作类型对应的提示词模板：按规范“润色以下文本：${content}”风格拼接
const OPERATION_PROMPTS = {
  polish: (content) => `请润色以下文本，使其表达更通顺、专业，保持原意不变：\n${content}`,
  summary: (content) => `请总结以下文本的核心要点，用简洁的分点形式输出：\n${content}`,
  translate: (content) => `请将以下文本翻译成英文：\n${content}`,
  continue: (content) => `请续写以下文本，保持原有风格与语气，内容自然衔接：\n${content}`
}
const ALLOWED_OPERATIONS = Object.keys(OPERATION_PROMPTS)

export const aiAssistStream = async (req, res) => {
  // SSE 响应头必须在任何写操作（含错误帧）之前设置
  ModelApi.setSseHeaders(res)

  const { operation_type, content } = req.body || {}

  // 入参校验：content 必传
  if (typeof content !== 'string' || !content.trim()) {
    return ModelApi.sseError(res, 1, '缺少必需参数：content')
  }
  if (content.length > 10000) {
    return ModelApi.sseError(res, 1, 'content 长度不能超过 10000')
  }

  // operation_type 非必传：不传时把 content 直接作为用户指令（自由写作）；
  // 传入时必须是合法类型，否则返回参数错误
  let userMessage = content
  if (operation_type !== undefined && operation_type !== null && operation_type !== '') {
    if (!ALLOWED_OPERATIONS.includes(operation_type)) {
      return ModelApi.sseError(
        res,
        1,
        `非法的 operation_type，可选值：${ALLOWED_OPERATIONS.join(' / ')}`
      )
    }
    userMessage = OPERATION_PROMPTS[operation_type](content)
  }

  try {
    // 只调用快速思考模型：thinking disabled
    const params = ModelApi.buildParams('quick', {
      messages: [{ role: 'user', content: userMessage }]
    })

    await ModelApi.streamChat(res, params, {
      onData: () => {
        // 增量帧已由 ModelApi 直接写入 res（data: {...type:'answer'}）
      }
    })

    ModelApi.sseComplete(res)
  } catch (error) {
    if (res.headersSent || res.writableEnded) return
    const { code, msg } = ModelApi.mapUpstreamError(error)
    ModelApi.sseError(res, code, msg)
  }
}

// DELETE /notes/:session_id —— 删除笔记（软删除，保留会话记录）
// 入参：session_id（路径参数）
// 出参：{ session_id }
export const deleteNote = async (req, res, next) => {
  try {
    const result = await noteService.deleteNote(req.params.session_id)
    return success(res, result, '删除成功')
  } catch (err) {
    return next(err)
  }
}
