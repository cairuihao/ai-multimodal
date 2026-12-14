import { Router } from 'express'
import { requireAuth } from '../middlewares/auth.js'
import {
  createNote,
  getNote,
  updateNote,
  aiAssistStream,
  deleteNote
} from '../controllers/notes.js'

const router = Router()

// SSE 路由必须写在 /:session_id 之前
router.post('/ai-assist/stream', requireAuth, aiAssistStream)

// 笔记 CRUD：session_id 即笔记关联的会话 ID
// 按需求：增删改查的 userId 由请求体传入，不强制登录鉴权
router.post('/', createNote)
router.get('/:session_id', getNote)
router.patch('/:session_id', updateNote)
router.delete('/:session_id', deleteNote)

export default router
