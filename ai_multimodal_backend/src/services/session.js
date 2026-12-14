import { randomBytes } from 'node:crypto'
import { prisma } from '../config/prisma.js'
import { ApiError } from '../utils/ApiError.js'

// 会话类型：数据库枚举为小写，对外统一大写（CHAT / IMAGE / NOTE）
const SESSION_TYPES = ['chat', 'image', 'note']

// 生成会话业务标识：sess_<毫秒时间戳>_<随机串>
const generateSessionId = () =>
  `sess_${Date.now()}_${randomBytes(6).toString('hex')}`

// 入参 type / session_type 兼容大小写，统一转成小写枚举值；非法返回 null
const normalizeType = (value) => {
  if (!value) return null
  const type = String(value).trim().toLowerCase()
  return SESSION_TYPES.includes(type) ? type : null
}

const toIso = (ms) => new Date(Number(ms)).toISOString()

// 会话基础字段 → 对外结构
const formatSession = (session) => ({
  session_id: session.sessionId,
  name: session.name,
  type: session.sessionType.toUpperCase(),
  model: session.model,
  create_time: Number(session.createTime),
  created_at: toIso(session.createTime)
})

// 聊天记录字段 → 对外结构（think_text 仅深度思考模式有值，快速模式为 null）
const formatChatRecord = (record) => ({
  id: record.id,
  request_text: record.requestText,
  response_text: record.responseText,
  think_text: record.thinkText ?? null,
  model: record.model,
  response_id: record.responseId,
  is_collect: record.isCollect ? 1 : 0,
  collection_time: record.collectionTime === null ? null : Number(record.collectionTime),
  create_time: Number(record.createTime),
  created_at: toIso(record.createTime)
})

// 分页参数归一化：page >= 1，limit 限制在 1~100
const normalizePaging = (page, limit, defaultLimit) => {
  const p = Math.max(1, Number.parseInt(page, 10) || 1)
  const l = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || defaultLimit))
  return { page: p, limit: l, skip: (p - 1) * l }
}

// 校验会话归属：只能操作自己的会话，不存在与越权统一返回 404
export const findOwnedSession = async (userId, sessionId) => {
  const session = await prisma.session.findFirst({ where: { sessionId, userId } })
  if (!session) throw new ApiError('会话不存在', 404)
  return session
}

// 创建会话
export const createSession = async (userId, { name, type, model }) => {
  const sessionType = normalizeType(type)
  if (!sessionType) throw new ApiError('会话类型不合法，仅支持 CHAT / IMAGE / NOTE', 400)

  const sessionName = String(name ?? '').trim() || '新会话'
  if (sessionName.length > 255) throw new ApiError('会话名称不能超过 255 个字符', 400)

  const data = {
    userId,
    sessionId: generateSessionId(),
    name: sessionName,
    sessionType,
    createTime: BigInt(Date.now())
  }
  if (model) data.model = String(model).trim()

  const session = await prisma.session.create({ data })
  return formatSession(session)
}

// 会话列表（支持类型筛选 + 分页），附带消息数与笔记数
export const listSessions = async (userId, { type, page, limit }) => {
  const where = { userId }

  if (type) {
    const sessionType = normalizeType(type)
    if (!sessionType) throw new ApiError('会话类型不合法，仅支持 CHAT / IMAGE / NOTE', 400)
    where.sessionType = sessionType
    // 笔记采用软删除，列表只展示仍有有效笔记的会话，避免刷新后重新出现
    if (sessionType === 'note') where.notes = { some: { isDeleted: 0 } }
  }

  const { page: p, limit: l, skip } = normalizePaging(page, limit, 20)

  const [total, rows] = await Promise.all([
    prisma.session.count({ where }),
    prisma.session.findMany({
      where,
      orderBy: { createTime: 'desc' },
      skip,
      take: l,
      include: { _count: { select: { chatData: true, notes: true } } }
    })
  ])

  return {
    sessions: rows.map((row) => ({
      ...formatSession(row),
      message_count: row._count.chatData,
      note_count: row._count.notes
    })),
    pagination: {
      page: p,
      limit: l,
      total,
      total_pages: Math.ceil(total / l) || 0
    }
  }
}

// 会话详情：会话信息 + 该会话下的聊天记录（支持 asc/desc 分页，desc 用于「最新一页」场景）
export const getSessionDetail = async (userId, sessionId, { page, limit, order }) => {
  const session = await findOwnedSession(userId, sessionId)
  const { page: p, limit: l, skip } = normalizePaging(page, limit, 50)
  const direction = String(order ?? '').toLowerCase() === 'desc' ? 'desc' : 'asc'

  const where = { sessionId }
  const [total, records] = await Promise.all([
    prisma.chatData.count({ where }),
    prisma.chatData.findMany({
      where,
      // id 作为次级排序，避免 createTime 相同的记录顺序不稳定
      orderBy: [{ createTime: direction }, { id: direction }],
      skip,
      take: l
    })
  ])

  const totalPages = Math.ceil(total / l) || 0
  return {
    session: formatSession(session),
    chat_records: records.map(formatChatRecord),
    pagination: {
      page: p,
      limit: l,
      total,
      total_pages: totalPages,
      // desc 排序时：has_next 表示「还有更早的一页」；asc 排序时表示「还有更新的一页」
      has_next: p < totalPages,
      has_prev: p > 1
    }
  }
}

// 更新会话主题（名称）
export const renameSession = async (userId, sessionId, name) => {
  const sessionName = String(name ?? '').trim()
  if (!sessionName) throw new ApiError('请输入会话名称', 400)
  if (sessionName.length > 255) throw new ApiError('会话名称不能超过 255 个字符', 400)

  await findOwnedSession(userId, sessionId)

  const session = await prisma.session.update({
    where: { sessionId },
    data: { name: sessionName }
  })
  return formatSession(session)
}

// 删除会话：先删该会话下全部聊天记录，再删会话本身（同一事务）
export const deleteSession = async (userId, sessionId) => {
  await findOwnedSession(userId, sessionId)

  await prisma.$transaction([
    prisma.chatData.deleteMany({ where: { sessionId } }),
    prisma.session.delete({ where: { sessionId } })
  ])

  return { session_id: sessionId, deleted_at: new Date().toISOString() }
}
