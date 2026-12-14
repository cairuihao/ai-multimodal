import { success } from '../utils/response.js'
import {
  createPromptType as createPromptTypeService,
  listPromptTypes as listPromptTypesService,
  deletePromptType as deletePromptTypeService,
  createPrompts as createPromptsService,
  listPrompts as listPromptsService,
  updatePrompt as updatePromptService,
  deletePrompt as deletePromptService
} from '../services/prompt.js'

// 提示词管理：分类与提示词均归属 req.user.user_id（requireAuth 注入），
// 前端传的 user_id 一律忽略，防止越权操作他人数据。

// POST /prompt/types —— 添加提示词分类
// 入参：type（分类名）、prompt_type_id（可选，不传由后端生成）
export const createPromptType = async (req, res, next) => {
  try {
    const { type, type_name, prompt_type_id } = req.body || {}
    const data = await createPromptTypeService(req.user.user_id, {
      type,
      type_name,
      prompt_type_id
    })
    return success(res, data, '分类添加成功')
  } catch (error) {
    next(error)
  }
}

// GET /prompt/types —— 获取当前用户的提示词分类列表
export const listPromptTypes = async (req, res, next) => {
  try {
    const data = await listPromptTypesService(req.user.user_id)
    return success(res, data, '获取分类列表成功')
  } catch (error) {
    next(error)
  }
}

// DELETE /prompt/types/:prompt_type_id —— 删除分类，级联删除其下所有提示词
export const deletePromptType = async (req, res, next) => {
  try {
    const promptTypeId = req.params.prompt_type_id ?? req.body?.prompt_type_id
    const data = await deletePromptTypeService(req.user.user_id, promptTypeId)
    return success(res, data, '分类删除成功')
  } catch (error) {
    next(error)
  }
}

// POST /prompt —— 批量添加提示词
// 入参：formArr[]，每项含 prompt_type_id、title、prompt、prompt_id(可选)
export const createPrompts = async (req, res, next) => {
  try {
    const body = req.body || {}
    const formArr = body.formArr ?? body.form_arr ?? body.prompts
    const data = await createPromptsService(req.user.user_id, formArr)
    return success(res, data, '提示词添加成功')
  } catch (error) {
    next(error)
  }
}

// GET /prompt —— 获取提示词列表，支持按 prompt_type_id 过滤
export const listPrompts = async (req, res, next) => {
  try {
    const data = await listPromptsService(req.user.user_id, {
      prompt_type_id: req.query.prompt_type_id ?? req.query.promptTypeId
    })
    return success(res, data, '获取提示词列表成功')
  } catch (error) {
    next(error)
  }
}

// PATCH /prompt/:prompt_id —— 更新提示词标题 / 正文，刷新 update_time
export const updatePrompt = async (req, res, next) => {
  try {
    const { title, prompt } = req.body || {}
    const data = await updatePromptService(req.user.user_id, req.params.prompt_id, {
      title,
      prompt
    })
    return success(res, data, '提示词更新成功')
  } catch (error) {
    next(error)
  }
}

// DELETE /prompt/:prompt_id —— 删除当前用户下的指定提示词
export const deletePrompt = async (req, res, next) => {
  try {
    const data = await deletePromptService(req.user.user_id, req.params.prompt_id)
    return success(res, data, '提示词删除成功')
  } catch (error) {
    next(error)
  }
}
