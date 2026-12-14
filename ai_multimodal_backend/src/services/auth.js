import { prisma } from '../config/prisma.js'
import { signToken } from '../utils/jwt.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import { ApiError } from '../utils/ApiError.js'

// 对外返回的用户字段：禁止包含 password
const toPublicUser = (user) => ({
  user_id: user.userId,
  username: user.username,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  status: user.status,
  created_time: Number(user.createdTime),
  last_login_time: user.lastLoginTime ? Number(user.lastLoginTime) : null,
  login_count: user.loginCount
})

const createToken = (user) => signToken({ user_id: user.userId, username: user.username })

// 注册：校验唯一性 → 加密密码 → 入库 → 签发 token
export const registerUser = async ({ username, password, email, avatar }) => {
  const usernameExists = await prisma.user.findUnique({ where: { username } })
  if (usernameExists) throw new ApiError('用户名已被注册', 409)

  if (email) {
    const emailExists = await prisma.user.findUnique({ where: { email } })
    if (emailExists) throw new ApiError('邮箱已被注册', 409)
  }

  const user = await prisma.user.create({
    data: {
      username,
      password: await hashPassword(password),
      email: email || null,
      avatar: avatar || null,
      createdTime: BigInt(Date.now())
    }
  })

  return { token: createToken(user), user: toPublicUser(user) }
}

// 登录：支持用户名或邮箱 → 校验状态与密码 → 更新登录统计 → 签发 token
export const loginUser = async ({ username, password }) => {
  const user = await prisma.user.findFirst({
    where: { OR: [{ username }, { email: username }] }
  })

  if (!user) throw new ApiError('账号或密码错误', 401)
  if (user.status !== 'active' || user.deletedAt !== 0) throw new ApiError('账号已被禁用', 403)

  const matched = await verifyPassword(password, user.password)
  if (!matched) throw new ApiError('账号或密码错误', 401)

  const updated = await prisma.user.update({
    where: { userId: user.userId },
    data: {
      lastLoginTime: BigInt(Date.now()),
      loginCount: { increment: 1 }
    }
  })

  return { token: createToken(updated), user: toPublicUser(updated) }
}

export const getPublicUserById = async (userId) => {
  const user = await prisma.user.findUnique({ where: { userId } })
  if (!user) throw new ApiError('用户不存在', 404)
  return toPublicUser(user)
}

// 更新头像：返回旧头像地址，由调用方在数据库更新成功后再删除旧文件
export const updateAvatar = async (userId, avatar) => {
  const exists = await prisma.user.findUnique({
    where: { userId },
    select: { avatar: true }
  })
  if (!exists) throw new ApiError('用户不存在', 404)

  const user = await prisma.user.update({ where: { userId }, data: { avatar } })
  return { oldAvatar: exists.avatar, user: toPublicUser(user) }
}
