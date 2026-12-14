import { Router } from 'express'
import { auth } from '../middlewares/auth.js'
import { getUserInfo } from '../controllers/user.js'

const router = Router()

router.get('/user-info', auth, getUserInfo)

export default router
