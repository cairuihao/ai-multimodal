import { Router } from 'express'
import { requireAuth } from '../middlewares/auth.js'
import {
  createSession,
  listSessions,
  getSessionDetail,
  renameSession,
  deleteSession
} from '../controllers/session.js'

const router = Router()

// 会话接口全部需要登录态
router.post('/', requireAuth, createSession)
router.get('/', requireAuth, listSessions)
router.get('/:session_id', requireAuth, getSessionDetail)
router.patch('/:session_id', requireAuth, renameSession)
router.delete('/:session_id', requireAuth, deleteSession)

export default router
