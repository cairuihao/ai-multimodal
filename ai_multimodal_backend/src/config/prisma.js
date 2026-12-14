import { PrismaClient } from '@prisma/client'

// 全局复用同一个 Prisma 实例，避免开发热重载时连接数暴涨
export const prisma = new PrismaClient()
