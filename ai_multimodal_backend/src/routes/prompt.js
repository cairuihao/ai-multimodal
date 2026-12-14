import { Router } from 'express'
import { requireAuth } from '../middlewares/auth.js'
import {
  createPromptType,
  listPromptTypes,
  deletePromptType,
  createPrompts,
  listPrompts,
  updatePrompt,
  deletePrompt
} from '../controllers/prompt.js'

const router = Router()

// 分类固定路由必须写在动态参数路由（/:prompt_id）之前，避免被吞掉
router.post('/types', requireAuth, createPromptType)
router.get('/types', requireAuth, listPromptTypes)
router.delete('/types/:prompt_type_id', requireAuth, deletePromptType)

// 提示词：批量新增 / 列表 / 更新 / 删除
router.post('/', requireAuth, createPrompts)
router.get('/', requireAuth, listPrompts)
router.patch('/:prompt_id', requireAuth, updatePrompt)
router.delete('/:prompt_id', requireAuth, deletePrompt)

export default router
