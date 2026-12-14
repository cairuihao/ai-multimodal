import { Router } from 'express'
import { requireAuth } from '../middlewares/auth.js'
import {
  collectChats,
  cancelCollect,
  listCollections,
  quickThink,
  deepThink
} from '../controllers/chat.js'

const router = Router()

// AI 对话：快速 / 深度两种思考模式（豆包 2.1 同一模型 ID，参数切换）
router.post('/quick-think', requireAuth, quickThink)
router.post('/deep-think', requireAuth, deepThink)

// 收藏相关路由必须写在 /:chat_id 类路由之前，避免被参数路由吞掉
router.post('/collect', requireAuth, collectChats)
router.delete('/collect', requireAuth, cancelCollect)
router.get('/collect', requireAuth, listCollections)

// 说明：聊天记录的创建/获取已整合到会话模块，不再提供 POST /chat 与 GET /chat

export default router
