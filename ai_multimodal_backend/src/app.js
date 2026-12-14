import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import morgan from 'morgan'
import xssClean from 'xss-clean'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { env } from './config/env.js'
import { ApiError } from './utils/ApiError.js'
import { responseHelper } from './middlewares/response.js'
import { errorHandler } from './middlewares/errorHandler.js'
import authRouter from './routes/auth.js'
import apiRouter from './routes/api.js'
import sessionsRouter from './routes/sessions.js'
import chatRouter from './routes/chat.js'
import aiRouter from './routes/ai.js'
import imageRouter from './routes/image.js'
import notesRouter from './routes/notes.js'
import userRouter from './routes/user.js'
import promptRouter from './routes/prompt.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()

// 安全响应头
app.use(helmet())
// 跨域访问：CORS_ORIGIN 支持逗号分隔多个来源（如 3000,3001）
const allowedOrigins = env.corsOrigin
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)

app.use(
  cors({
    origin: (origin, callback) => {
      // 无 Origin 的请求（curl、服务端调用）直接放行
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
      return callback(new ApiError(`不允许的跨域来源：${origin}`, 403))
    },
    credentials: true
  })
)
// 请求日志
const logDir = path.join(__dirname, '../logs')
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true })
}
const logStream = fs.createWriteStream(path.join(logDir, 'access.log'), { flags: 'a' })
app.use(morgan('dev')) // 输出到控制台
app.use(morgan('combined', { stream: logStream })); // 输出到文件
// 解析 Cookie（必须在路由之前；鉴权中间件会从 req.cookies 读取 token）
app.use(cookieParser())
// 请求体解析
app.use(express.json({ limit: '10mb' }))
// 解析 URL 编码表单数据
app.use(express.urlencoded({ extended: true }))
// XSS 过滤：清洗 req.body / query / params 中的脚本内容（必须在 body 解析之后）。
// 笔记正文是 WangEditor HTML，不能由通用中间件直接转义；先保留原文，交给笔记服务的白名单清洗。
const xssCleanMiddleware = xssClean()
app.use((req, res, next) => {
  const noteContent = req.path.startsWith('/api/v1/notes')
    ? req.body?.noteData?.content
    : undefined

  xssCleanMiddleware(req, res, () => {
    if (typeof noteContent === 'string') req.body.noteData.content = noteContent
    next()
  })
})
// 为每个响应挂载 res.cc(code, message, data)
app.use(responseHelper)
// 静态资源（上传文件访问）
app.use('/uploads', express.static('uploads'))

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() })
})

// 业务路由挂载区
// 与 openapi.json 的 servers（http://localhost:3000/api/v1）对齐
app.use('/auth', authRouter) // 旧版：GET /auth/user-info
app.use('/api/v1/auth', apiRouter) // 账号：注册 / 登录 / 刷新 Token / 登出
app.use('/api/v1/sessions', sessionsRouter) // 会话：创建 / 列表 / 详情 / 改名 / 删除
app.use('/api/v1/chat', chatRouter) // 聊天：流式对话与收藏
app.use('/api/v1/ai', aiRouter) // AI：文本生成、语音识别与合成
app.use('/api/v1/image', imageRouter) // 图像：生成 / 查询 / 收藏 / 删除
app.use('/api/v1/notes', notesRouter) // 笔记与 AI 辅助写作
app.use('/api/v1/user', userRouter) // 用户信息与头像
app.use('/api/v1/prompt', promptRouter) // 提示词分类与提示词

// 404：未匹配到任何路由
app.use((req, res) => {
  res.status(404).cc(1, '接口不存在')
})

// 全局错误处理（必须放在所有路由之后）
app.use(errorHandler)

export default app
