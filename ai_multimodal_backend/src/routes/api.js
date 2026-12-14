import { Router } from 'express'
import { login, register, refreshToken, logout } from '../controllers/auth.js'
import { uploadAvatar } from '../middlewares/upload.js'
import { requireAuth } from '../middlewares/auth.js'

const router = Router()

// 挂载于 /api/v1/auth
router.post('/login', login)
// 注册支持可选头像：multipart/form-data，字段名 avatar
router.post('/register', uploadAvatar, register)
// 续签需当前 token 有效：从 cookie 读取并校验
router.post('/refresh-token', requireAuth, refreshToken)
// 登出公开：过期态用户也能清除本地 cookie
router.post('/logout', logout)

export default router
