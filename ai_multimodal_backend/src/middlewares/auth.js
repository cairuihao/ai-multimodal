import { verifyToken } from '../utils/jwt.js'
import { fail, failure } from '../utils/response.js'
import { readTokenFromRequest } from '../utils/cookie.js'

// 解析登录凭证：优先 Authorization: Bearer <token>，兜底读 httpOnly Cookie
// 返回 { payload } 或 { error }
const readToken = (req) => {
  const token = readTokenFromRequest(req)

  if (!token) {
    return { error: '未提供有效的登录凭证' }
  }

  try {
    return { payload: verifyToken(token) }
  } catch {
    return { error: '登录状态已失效，请重新登录' }
  }
}

// 旧版鉴权中间件：返回 { code, message }，供 GET /auth/user-info 使用
export const auth = (req, res, next) => {
  const { payload, error } = readToken(req)
  if (error) return fail(res, 401, error)

  req.user = payload
  next()
}

// 新版鉴权中间件：返回 { status, message, data }，供 /api/v1 下的新接口使用
export const requireAuth = (req, res, next) => {
  const { payload, error } = readToken(req)
  if (error) return failure(res, error, 401)

  req.user = payload
  next()
}
