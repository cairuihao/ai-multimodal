import { randomUUID } from 'node:crypto'
import { prisma } from '../config/prisma.js'
import { ApiError } from '../utils/ApiError.js'

// 提示词分类与提示词：所有数据均归属当前登录用户（userId 由 JWT 注入，不接受前端传入）
const MAX_BATCH_SIZE = 100

// 文本校验：去空、限制长度
const requireText = (value, label, maxLength = 255) => {
  const text = String(value ?? '').trim()
  if (!text) throw new ApiError(`${label}不能为空`, 400)
  if (text.length > maxLength) throw new ApiError(`${label}最多 ${maxLength} 个字符`, 400)
  return text
}

const toNumberOrNull = (value) => (value === null || value === undefined ? null : Number(value))

// 分类 → 对外结构
const formatType = (type) => ({
  prompt_type_id: type.promptTypeId,
  type_name: type.typeName,
  prompt_count: type._count?.prompts ?? 0,
  create_time: toNumberOrNull(type.createTime)
})

// 提示词 → 对外结构
const formatPrompt = (prompt) => ({
  prompt_id: prompt.promptId,
  prompt_type_id: prompt.promptTypeId,
  type_name: prompt.promptType?.typeName ?? null,
  title: prompt.title,
  prompt: prompt.prompt,
  usage_count: prompt.usageCount,
  create_time: Number(prompt.createTime),
  update_time: toNumberOrNull(prompt.updatedTime)
})

// 校验分类归属当前用户
const assertTypeOwned = async (userId, promptTypeId) => {
  const type = await prisma.promptType.findFirst({
    where: { promptTypeId, userId },
    select: { promptTypeId: true, typeName: true }
  })
  if (!type) throw new ApiError('提示词分类不存在或不属于当前用户', 404)
  return type
}

// ---------------------------------------------------------------------------
// 1. 添加提示词分类
// 入参：type（分类名）、prompt_type_id（可选，不传则由后端生成 CUID）
// ---------------------------------------------------------------------------
export const createPromptType = async (userId, { type, type_name, prompt_type_id }) => {
  const typeName = requireText(type ?? type_name, '分类名称')
  const promptTypeId = String(prompt_type_id ?? '').trim() || undefined

  // 同一用户下分类名唯一（数据库也有唯一索引兜底）
  const existed = await prisma.promptType.findFirst({
    where: { userId, typeName },
    select: { promptTypeId: true }
  })
  if (existed) throw new ApiError('分类名称已存在', 409)

  if (promptTypeId) {
    const duplicated = await prisma.promptType.findUnique({
      where: { promptTypeId },
      select: { promptTypeId: true }
    })
    if (duplicated) throw new ApiError('prompt_type_id 已存在', 409)
  }

  const created = await prisma.promptType.create({
    data: {
      userId,
      typeName,
      ...(promptTypeId ? { promptTypeId } : {}),
      createTime: BigInt(Date.now())
    }
  })

  return formatType(created)
}

// ---------------------------------------------------------------------------
// 2. 获取提示词分类
// ---------------------------------------------------------------------------
export const listPromptTypes = async (userId) => {
  const types = await prisma.promptType.findMany({
    where: { userId },
    orderBy: [{ createTime: 'asc' }, { id: 'asc' }],
    include: { _count: { select: { prompts: true } } }
  })
  return { list: types.map(formatType) }
}

// ---------------------------------------------------------------------------
// 3. 删除提示词分类（级联删除该分类下的所有提示词）
// ---------------------------------------------------------------------------
export const deletePromptType = async (userId, promptTypeId) => {
  const id = requireText(promptTypeId, 'prompt_type_id')
  await assertTypeOwned(userId, id)

  const { count } = await prisma.myPrompt.deleteMany({ where: { userId, promptTypeId: id } })
  await prisma.promptType.delete({ where: { promptTypeId: id } })

  return { prompt_type_id: id, deleted_prompt_count: count }
}

// ---------------------------------------------------------------------------
// 4. 批量添加提示词
// 入参：formArr[]，每项含 prompt_type_id、prompt_id(可选)、title、prompt
// ---------------------------------------------------------------------------
export const createPrompts = async (userId, formArr) => {
  if (!Array.isArray(formArr) || !formArr.length) {
    throw new ApiError('formArr 必须是非空数组', 400)
  }
  if (formArr.length > MAX_BATCH_SIZE) {
    throw new ApiError(`单次最多添加 ${MAX_BATCH_SIZE} 条提示词`, 400)
  }

  // 先做整体校验，避免部分写入
  const rows = formArr.map((item, index) => {
    const prefix = `formArr[${index}]`
    const promptTypeId = requireText(item?.prompt_type_id, `${prefix}.prompt_type_id`)
    const title = requireText(item?.title, `${prefix}.title`)
    const prompt = requireText(item?.prompt ?? item?.content, `${prefix}.prompt`, 5000)
    const promptId = String(item?.prompt_id ?? '').trim() || randomUUID()
    return { promptTypeId, promptId, title, prompt }
  })

  // 分类必须存在且属于当前用户
  const typeIds = [...new Set(rows.map((row) => row.promptTypeId))]
  const ownedTypes = await prisma.promptType.findMany({
    where: { userId, promptTypeId: { in: typeIds } },
    select: { promptTypeId: true }
  })
  const ownedSet = new Set(ownedTypes.map((item) => item.promptTypeId))
  const missing = typeIds.filter((id) => !ownedSet.has(id))
  if (missing.length) {
    throw new ApiError(`提示词分类不存在或不属于当前用户：${missing.join(', ')}`, 400)
  }

  // 不允许同一批次内 prompt_id 重复
  const promptIds = rows.map((row) => row.promptId)
  if (new Set(promptIds).size !== promptIds.length) {
    throw new ApiError('formArr 中存在重复的 prompt_id', 400)
  }

  const now = BigInt(Date.now())
  const { count } = await prisma.myPrompt.createMany({
    data: rows.map((row) => ({
      userId,
      promptTypeId: row.promptTypeId,
      promptId: row.promptId,
      title: row.title,
      prompt: row.prompt,
      createTime: now
    })),
    // 与库中已存在的 prompt_id 冲突时跳过，保证批量写入不整批失败
    skipDuplicates: true
  })

  return { created_count: count, requested_count: rows.length, prompt_ids: promptIds }
}

// ---------------------------------------------------------------------------
// 5. 获取提示词（prompt_type_id 可选，按分类过滤）
// ---------------------------------------------------------------------------
export const listPrompts = async (userId, { prompt_type_id: promptTypeId } = {}) => {
  const typeId = String(promptTypeId ?? '').trim()
  if (typeId) await assertTypeOwned(userId, typeId)

  const where = { userId, ...(typeId ? { promptTypeId: typeId } : {}) }
  const prompts = await prisma.myPrompt.findMany({
    where,
    orderBy: [{ createTime: 'desc' }, { id: 'desc' }],
    include: { promptType: { select: { typeName: true } } }
  })

  return { list: prompts.map(formatPrompt) }
}

// ---------------------------------------------------------------------------
// 6. 更新提示词（标题 / 正文，刷新 update_time）
// ---------------------------------------------------------------------------
export const updatePrompt = async (userId, promptId, { title, prompt }) => {
  const id = requireText(promptId, 'prompt_id')

  const existed = await prisma.myPrompt.findFirst({
    where: { promptId: id, userId },
    select: { title: true, prompt: true }
  })
  if (!existed) throw new ApiError('提示词不存在或不属于当前用户', 404)

  // 未传的字段保持原值，支持只改标题或只改正文
  const nextTitle = title === undefined ? existed.title : requireText(title, 'title')
  const nextPrompt =
    prompt === undefined ? existed.prompt : requireText(prompt, 'prompt', 5000)

  const updated = await prisma.myPrompt.update({
    where: { promptId: id },
    data: {
      title: nextTitle,
      prompt: nextPrompt,
      updatedTime: BigInt(Date.now())
    },
    include: { promptType: { select: { typeName: true } } }
  })

  return formatPrompt(updated)
}

// ---------------------------------------------------------------------------
// 7. 删除提示词
// ---------------------------------------------------------------------------
export const deletePrompt = async (userId, promptId) => {
  const id = requireText(promptId, 'prompt_id')
  const { count } = await prisma.myPrompt.deleteMany({ where: { promptId: id, userId } })
  if (!count) throw new ApiError('提示词不存在或不属于当前用户', 404)
  return { prompt_id: id }
}
