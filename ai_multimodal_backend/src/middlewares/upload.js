import multer from 'multer'
import { ApiError } from '../utils/ApiError.js'

const ALLOWED_TYPES = ['image/jpeg', 'image/png']
const MAX_SIZE = 2 * 1024 * 1024 // 2MB

// 内存存储：由 utils/avatar.js 负责落盘与清理，便于失败时回滚
const storage = multer.memoryStorage()

const fileFilter = (req, file, cb) => {
  if (!ALLOWED_TYPES.includes(file.mimetype)) {
    return cb(new ApiError('头像仅支持 JPG / PNG 格式', 400))
  }
  cb(null, true)
}

// 头像上传中间件：表单字段名固定为 avatar
export const uploadAvatar = multer({
  storage,
  limits: { fileSize: MAX_SIZE },
  fileFilter
}).single('avatar')
