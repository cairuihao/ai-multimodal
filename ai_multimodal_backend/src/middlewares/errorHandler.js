import multer from 'multer'
import { ApiError } from '../utils/ApiError.js'

// 全局错误处理：所有异常最终都通过 res.cc 输出统一结构
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err)

  let httpStatus = err.httpStatus || 500
  let message = err.message || '服务器内部错误'

  // multer 上传错误
  if (err instanceof multer.MulterError) {
    httpStatus = 400
    if (err.code === 'LIMIT_FILE_SIZE') message = '头像大小不能超过 2MB'
    else if (err.code === 'LIMIT_UNEXPECTED_FILE') message = '头像字段名需为 avatar'
    else message = '文件上传失败'
  }

  // Prisma 唯一约束冲突
  if (err.code === 'P2002') {
    httpStatus = 409
    message = '用户名或邮箱已存在'
  }

  // 5xx 记录日志；ApiError 的消息是刻意给出的（如上游欠费、限额），保留原文，
  // 只有未预期的异常才脱敏为「服务器内部错误」，避免泄露堆栈
  if (httpStatus >= 500) {
    console.error('[error]', err)
    if (!(err instanceof ApiError)) message = '服务器内部错误'
  }

  return res.status(httpStatus).cc(1, message)
}
