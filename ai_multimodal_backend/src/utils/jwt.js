import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

// 生成 JWT
export const signToken = (payload) =>
  jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn })

// 验证 JWT
export const verifyToken = (token) => jwt.verify(token, env.jwtSecret)
