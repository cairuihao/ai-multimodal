import { success } from '../utils/response.js'
import {
  createSession as createSessionService,
  listSessions as listSessionsService,
  getSessionDetail as getSessionDetailService,
  renameSession as renameSessionService,
  deleteSession as deleteSessionService
} from '../services/session.js'

// 所有会话均归属 req.user.user_id（由 requireAuth 中间件注入）

// POST /sessions —— 创建会话（CHAT / IMAGE / NOTE）
// 入参：name?, type（兼容 session_name / session_type）
export const createSession = async (req, res, next) => {
  try {
    const { name, session_name, type, session_type, model } = req.body || {}
    const session = await createSessionService(req.user.user_id, {
      name: name ?? session_name,
      type: type ?? session_type,
      model
    })
    return success(res, session, '会话创建成功')
  } catch (error) {
    next(error)
  }
}

// GET /sessions —— 当前用户的会话列表，支持类型筛选与分页
// 入参（query）：type?, page?, limit?
export const listSessions = async (req, res, next) => {
  try {
    const { type, session_type, page, limit } = req.query
    const data = await listSessionsService(req.user.user_id, {
      type: type ?? session_type,
      page,
      limit
    })
    return success(res, data, '获取会话列表成功')
  } catch (error) {
    next(error)
  }
}

// GET /sessions/:session_id —— 会话详情，含该会话下的聊天记录
// 入参（query）：page?, limit?
export const getSessionDetail = async (req, res, next) => {
  try {
    const { page, limit, order } = req.query
    const data = await getSessionDetailService(req.user.user_id, req.params.session_id, {
      page,
      limit,
      order
    })
    return success(res, data, '获取会话详情成功')
  } catch (error) {
    next(error)
  }
}

// PATCH /sessions/:session_id —— 修改会话主题（名称）
// 入参：name（兼容 session_name）
export const renameSession = async (req, res, next) => {
  try {
    const { name, session_name } = req.body || {}
    const session = await renameSessionService(
      req.user.user_id,
      req.params.session_id,
      name ?? session_name
    )
    return success(res, session, '会话更新成功')
  } catch (error) {
    next(error)
  }
}

// DELETE /sessions/:session_id —— 删除会话及其下全部聊天记录
export const deleteSession = async (req, res, next) => {
  try {
    const data = await deleteSessionService(req.user.user_id, req.params.session_id)
    return success(res, data, '会话删除成功')
  } catch (error) {
    next(error)
  }
}
