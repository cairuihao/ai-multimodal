// 认证 Cookie 的统一管理：名称、选项、下发与清除
// 设计依据：API接口设计文档.md「httpOnly Cookie 存储」
//   httpOnly: true  —— JS 不可读，防 XSS 窃取
//   sameSite: 'lax' —— 同站部署的 CSRF 防护
//   secure: 仅生产环境(https)开启，开发环境(http)必须关闭，否则浏览器拒收
//   maxAge: 与 JWT_EXPIRES_IN 对齐

export const COOKIE_NAME = 'ai_multimodal_token'

// 把 jsonwebtoken 风格的有效期（数字=秒，或 "7d"/"24h"/"60m"/"60s"）转成毫秒
const ttlToMs = (ttl, fallback = 7 * 24 * 60 * 60 * 1000) => {
  if (typeof ttl === 'number' && Number.isFinite(ttl)) return ttl * 1000
  const match = /^(\d+)(s|m|h|d)$/i.exec(String(ttl || '').trim())
  if (!match) return fallback
  const num = Number(match[1])
  const unit = match[2].toLowerCase()
  const mult = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 }[unit]
  return num * mult
}

// 每次请求动态计算，确保 NODE_ENV 变更（dev/prod）能即时生效
export const getCookieOptions = (jwtExpiresIn) => {
  const isProd = process.env.NODE_ENV === 'production'
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: ttlToMs(jwtExpiresIn)
  }
}

// 下发认证 Cookie（controller 在登录/注册/续签成功后调用）
export const setAuthCookie = (res, token, jwtExpiresIn) => {
  res.cookie(COOKIE_NAME, token, getCookieOptions(jwtExpiresIn))
}

// 清除认证 Cookie（登出时调用；options 需与下发时一致，至少 path 相同）
export const clearAuthCookie = (res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' })
}

// 从请求中取 token：优先 Authorization header，兜底 HttpOnly Cookie
export const readTokenFromRequest = (req) => {
  const authHeader = req.headers.authorization || ''
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim() || null
  }
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME]
  }
  return null
}
