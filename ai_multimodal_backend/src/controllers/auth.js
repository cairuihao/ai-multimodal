import { success } from '../utils/response.js'
import { ApiError } from '../utils/ApiError.js'
import { validateLogin, validateRegister } from '../validators/auth.js'
import { loginUser, registerUser } from '../services/auth.js'
import { removeAvatar, saveAvatar } from '../utils/avatar.js'
import { setAuthCookie, clearAuthCookie } from '../utils/cookie.js'
import { signToken } from '../utils/jwt.js'
import { env } from '../config/env.js'

// POST /api/v1/auth/register —— 注册新账号
// 表单：username, password, email?, avatar?（multipart/form-data）
// 出参：token + 脱敏用户信息
export const register = async (req, res, next) => {
  let avatarUrl = null

  try {
    const { username, password, email } = req.body || {}
    const error = validateRegister({ username, password, email })
    if (error) throw new ApiError(error, 400)

    // 有头像文件才上传，无则跳过
    if (req.file) {
      avatarUrl = await saveAvatar(req.file)
    }

    const data = await registerUser({
      username: String(username).trim(),
      password,
      email: email ? String(email).trim() : null,
      avatar: avatarUrl
    })

    // token 仅通过 httpOnly Cookie 下发，响应体不再返回 token（防止 JS 读取/XSS 窃取）
    setAuthCookie(res, data.token, env.jwtExpiresIn)
    return success(res, { user: data.user }, '注册成功')
  } catch (error) {
    // 入库失败时回收已落盘的头像，避免产生孤儿文件
    if (avatarUrl) await removeAvatar(avatarUrl).catch(() => {})
    next(error)
  }
}

// POST /api/v1/auth/login —— 账号密码换取 token
// 入参：username（用户名或邮箱）、password
// 出参：token + 脱敏用户信息
export const login = async (req, res, next) => {
  try {
    const { username, password } = req.body || {}
    const error = validateLogin({ username, password })
    if (error) throw new ApiError(error, 400)

    const data = await loginUser({ username: String(username).trim(), password })
    setAuthCookie(res, data.token, env.jwtExpiresIn)
    return success(res, { user: data.user }, '登录成功')
  } catch (error) {
    next(error)
  }
}

// POST /api/v1/auth/refresh-token —— 续签 token
// 路由已挂 requireAuth：当前 cookie 中的 token 校验通过后，签发新 token 写回 cookie
export const refreshToken = (req, res) => {
  const token = signToken({ user_id: req.user.user_id, username: req.user.username })
  setAuthCookie(res, token, env.jwtExpiresIn)
  return success(res, null, 'Token刷新成功')
}

// POST /api/v1/auth/logout —— 用户登出（清除 httpOnly Cookie；不强制鉴权，过期态也能清理本地 cookie）
export const logout = (req, res) => {
  clearAuthCookie(res)
  return success(res, null, '登出成功')
}
