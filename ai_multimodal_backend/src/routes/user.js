import { Router } from 'express'
import { requireAuth } from '../middlewares/auth.js'
import { uploadAvatar as uploadAvatarFile } from '../middlewares/upload.js'
import { getCurrentUserInfo, uploadAvatar } from '../controllers/user.js'

const router = Router()

// 用户中心接口均需登录态
router.get('/info', requireAuth, getCurrentUserInfo)
// 头像上传：先鉴权，再用 multer 接收 avatar 字段
router.post('/avatar', requireAuth, uploadAvatarFile, uploadAvatar)

export default router
