import { randomUUID } from 'node:crypto'
import { prisma } from '../config/prisma.js'
import { ApiError } from '../utils/ApiError.js'

// 收藏操作统一限制单次条数，避免一次性更新过多记录
const MAX_BATCH_SIZE = 100

// chat_ids 归一化：去空、去重、限制数量
const normalizeChatIds = (chatIds) => {
  const raw = Array.isArray(chatIds)
    ? chatIds
    : String(chatIds ?? '')
        .split(',')
        .filter(Boolean)

  const ids = [...new Set(raw.map((id) => String(id ?? '').trim()).filter(Boolean))]
  if (!ids.length) throw new ApiError('chat_ids 必须是非空数组', 400)
  if (ids.length > MAX_BATCH_SIZE) {
    throw new ApiError(`单次最多操作 ${MAX_BATCH_SIZE} 条聊天记录`, 400)
  }
  return ids
}

const normalizePaging = (page, limit) => {
  const p = Math.max(1, Number.parseInt(page, 10) || 1)
  const l = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20))
  return { page: p, limit: l, skip: (p - 1) * l }
}

const toIso = (ms) => new Date(Number(ms)).toISOString()

// 收藏记录 → 对外结构（附带所属会话名称与收藏批次）
const formatCollection = (record) => ({
  id: record.id,
  session_id: record.sessionId,
  session_name: record.session?.name ?? null,
  request_text: record.requestText,
  response_text: record.responseText,
  think_text: record.thinkText ?? null,
  model: record.model,
  response_id: record.responseId,
  is_collect: record.isCollect ? 1 : 0,
  collect_batch_id: record.collectBatchId,
  collection_time: record.collectionTime === null ? null : Number(record.collectionTime),
  create_time: Number(record.createTime),
  created_at: toIso(record.createTime)
})

// 批量收藏：同一批次共用一个 UUID，并写入收藏时间
export const collectChats = async (userId, chatIds) => {
  const ids = normalizeChatIds(chatIds)
  const batchId = randomUUID()

  const { count } = await prisma.chatData.updateMany({
    where: { userId, responseId: { in: ids } },
    data: {
      isCollect: true,
      collectionTime: BigInt(Date.now()),
      collectBatchId: batchId
    }
  })

  // 一条都没更新：说明 response_id 对不上或不属于当前账号，不能静默返回成功
  if (count === 0) {
    throw new ApiError('未匹配到可收藏的聊天记录，请确认 chat_ids 传的是该账号聊天记录的 response_id', 400)
  }

  return {
    batch_id: batchId,
    collected_count: count,
    requested_count: ids.length
  }
}

// 批量取消收藏：清空收藏时间与批次 ID
export const cancelCollect = async (userId, chatIds) => {
  const ids = normalizeChatIds(chatIds)

  const { count } = await prisma.chatData.updateMany({
    where: { userId, responseId: { in: ids } },
    data: {
      isCollect: false,
      collectionTime: null,
      collectBatchId: null
    }
  })

  return {
    cancelled_count: count,
    requested_count: ids.length
  }
}

// 收藏列表：按收藏时间倒序分页
export const listCollections = async (userId, { page, limit }) => {
  const { page: p, limit: l, skip } = normalizePaging(page, limit)
  const where = { userId, isCollect: true }

  const [total, records] = await Promise.all([
    prisma.chatData.count({ where }),
    prisma.chatData.findMany({
      where,
      // id 次级排序，避免收藏时间相同导致顺序不稳定
      orderBy: [{ collectionTime: 'desc' }, { id: 'desc' }],
      skip,
      take: l,
      include: { session: { select: { name: true } } }
    })
  ])

  return {
    collections: records.map(formatCollection),
    pagination: {
      page: p,
      limit: l,
      total,
      total_pages: Math.ceil(total / l) || 0
    }
  }
}
