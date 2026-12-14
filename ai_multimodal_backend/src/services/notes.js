import { prisma } from '../config/prisma.js'
import { ApiError } from '../utils/ApiError.js'
import { sanitizeNoteHtml } from '../utils/sanitizeNoteHtml.js'

// 时间字段在库中为 BigInt 毫秒，返回前统一转 Number，并附 ISO 字符串
const toIso = (ms) => (ms == null ? null : new Date(Number(ms)).toISOString())

// 笔记字段 → 对外结构
const formatNote = (note) => ({
  note_id: note.noteId,
  session_id: note.sessionId,
  title: note.title,
  content: note.content,
  created_time: Number(note.createdTime),
  updated_time: Number(note.updatedTime),
  created_at: toIso(note.createdTime),
  updated_at: toIso(note.updatedTime)
})

// 标题归一化：空标题回退为「未命名笔记」，长度限制 255
const normalizeTitle = (title) => {
  const t = String(title ?? '').trim() || '未命名笔记'
  if (t.length > 255) throw new ApiError('笔记标题不能超过 255 个字符', 400)
  return t
}

/**
 * 创建笔记：同时创建一条 session_type=note 的会话（同一事务）。
 * userId / sessionId 均由请求体传入；笔记与会话通过 sessionId 一对一关联。
 */
export const createNote = async (userId, { sessionId, title, content }) => {
  if (!userId) throw new ApiError('缺少必需参数：userId', 400)
  if (!sessionId) throw new ApiError('缺少必需参数：sessionId', 400)

  const noteTitle = normalizeTitle(title)

  // sessionId 在 sessions 表中唯一，提前查重，避免落入全局 P2002 的通用提示
  const existing = await prisma.session.findUnique({ where: { sessionId } })
  if (existing) throw new ApiError('sessionId 已存在，请更换', 409)

  const now = BigInt(Date.now())
  // 先建会话再建笔记（笔记外键依赖会话），同一事务保证一致性
  const [, note] = await prisma.$transaction([
    prisma.session.create({
      data: {
        userId,
        sessionId,
        name: noteTitle,
        sessionType: 'note',
        createTime: now
      }
    }),
    prisma.note.create({
      data: {
        userId,
        sessionId,
        title: noteTitle,
        content: sanitizeNoteHtml(content ?? ''),
        createdTime: now,
        updatedTime: now
      }
    })
  ])

  return formatNote(note)
}

// 查询指定会话的笔记详情（按 sessionId 定位，过滤软删除）
export const getNote = async (sessionId) => {
  if (!sessionId) throw new ApiError('缺少必需参数：sessionId', 400)
  const note = await prisma.note.findFirst({ where: { sessionId, isDeleted: 0 } })
  if (!note) throw new ApiError('笔记不存在', 404)
  return formatNote(note)
}

// 更新笔记标题 / 内容（至少其一），并同步刷新关联会话名称与 updated_time
export const updateNote = async (sessionId, { title, content }) => {
  if (!sessionId) throw new ApiError('缺少必需参数：sessionId', 400)
  if (title === undefined && content === undefined) {
    throw new ApiError('请至少提供要更新的标题或内容', 400)
  }

  const existing = await prisma.note.findFirst({ where: { sessionId, isDeleted: 0 } })
  if (!existing) throw new ApiError('笔记不存在', 404)

  const data = { updatedTime: BigInt(Date.now()) }
  if (title !== undefined) data.title = normalizeTitle(title)
  if (content !== undefined) data.content = sanitizeNoteHtml(content)

  // 更新笔记；若改了标题，同步更新会话名称（保持会话名与笔记标题一致）
  const [note] = await prisma.$transaction([
    prisma.note.update({ where: { id: existing.id }, data }),
    ...(data.title
      ? [prisma.session.update({ where: { sessionId }, data: { name: data.title } })]
      : [])
  ])

  return formatNote(note)
}

// 删除笔记：软删除（isDeleted=1），并刷新 updated_time。
// 说明：Session 表无软删字段，且 Note.sessionId 外键引用 Session，故仅软删笔记、保留会话记录。
export const deleteNote = async (sessionId) => {
  if (!sessionId) throw new ApiError('缺少必需参数：sessionId', 400)
  const existing = await prisma.note.findFirst({ where: { sessionId, isDeleted: 0 } })
  if (!existing) throw new ApiError('笔记不存在或已删除', 404)

  await prisma.note.update({
    where: { id: existing.id },
    data: { isDeleted: 1, updatedTime: BigInt(Date.now()) }
  })

  return { session_id: sessionId }
}
