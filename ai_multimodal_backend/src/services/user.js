import { prisma } from '../config/prisma.js'

// 对外返回的用户字段，不包含 password
const publicFields = {
  userId: true,
  username: true,
  email: true,
  role: true,
  avatar: true,
  status: true,
  createdTime: true,
  lastLoginTime: true,
  loginCount: true
}

// 按业务主键 user_id 查询用户；BIGINT 时间戳转 Number 以便 JSON 序列化
export const getUserById = async (userId) => {
  const user = await prisma.user.findUnique({ where: { userId }, select: publicFields })
  if (!user) return null

  return {
    user_id: user.userId,
    username: user.username,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    status: user.status,
    created_time: Number(user.createdTime),
    last_login_time: user.lastLoginTime === null ? null : Number(user.lastLoginTime),
    login_count: user.loginCount
  }
}
