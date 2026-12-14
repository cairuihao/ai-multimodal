import bcrypt from 'bcryptjs'

const SALT_ROUNDS = 10

// 加密密码，数据库中只保存哈希值
export const hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS)

// 比对明文密码与哈希值
export const verifyPassword = (plain, hashed) => bcrypt.compare(plain, hashed)
