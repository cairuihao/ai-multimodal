import { Router } from 'express'
import { requireAuth } from '../middlewares/auth.js'
import {
  generateImage,
  listSessionImages,
  collectImage,
  cancelCollectImage,
  listCollectedImages,
  deleteImage
} from '../controllers/imageController.js'

const router = Router()

// AI 画室出图：调用豆包图片生成、下载落盘并返回本地相对路径
router.post('/generate', requireAuth, generateImage)

// 收藏列表需放在根路由之前，避免被其它路径匹配
router.get('/collected', requireAuth, listCollectedImages)

// 收藏 / 取消收藏（body: image_id）
router.post('/collect', requireAuth, collectImage)
router.delete('/collect', requireAuth, cancelCollectImage)

// 会话内图像详情（session_id 通过 query 传入）
router.get('/', requireAuth, listSessionImages)

// 删除绘画：删除图像所属 IMAGE 会话（级联删除图像记录）
router.delete('/:image_id', requireAuth, deleteImage)

export default router
