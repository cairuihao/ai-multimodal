import { Router } from 'express'
import { requireAuth } from '../middlewares/auth.js'
import {
  textQuery,
  imageGenerate,
  speechRecognition,
  speechSynthesis
} from '../controllers/ai.js'

const router = Router()

// 文本生成（同步，返回回复与 token 用量）
router.post('/text-query', requireAuth, textQuery)
// 图像生成（返回本地 URL 与原始 URL）
router.post('/image-generate', requireAuth, imageGenerate)
// 语音识别：WebSocket 通道，token 通过 query 传入，鉴权在 upgrade 阶段完成
router.get('/speech-recognition', speechRecognition)
// 语音合成：返回 mp3 音频流
router.post('/speech-synthesis', requireAuth, speechSynthesis)

export default router
