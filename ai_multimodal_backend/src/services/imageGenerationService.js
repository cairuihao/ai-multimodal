import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { env } from '../config/env.js'
import { prisma } from '../config/prisma.js'
import { ApiError } from '../utils/ApiError.js'
import { requestImageGeneration } from '../utils/imageApi.js'
import { downloadImages, isImageUrlReachable } from '../utils/imageStorage.js'
import { findOwnedSession } from './session.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOAD_DIR = path.join(__dirname, '../../uploads')

const SIZE_RE = /^\d{3,4}x\d{3,4}$/i
const SEQUENTIAL_MODES = new Set(['auto', 'disabled'])
// 模型 ID 只允许字母、数字、点、下划线、连字符（不允许空格，可拦截 mock 占位文本）
const MODEL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/

// 并发执行 count 次任务，最多同时 concurrency 个，结果按顺序返回
const runPool = async (count, concurrency, task) => {
  const results = new Array(count)
  let cursor = 0
  const worker = async () => {
    while (cursor < count) {
      const index = cursor++
      results[index] = await task(index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, count) }, worker))
  return results
}

// 多次上游调用的 usage 求和（任一次缺失则整体为 null）
const mergeUsage = (list) => {
  if (list.some((item) => !item)) return null
  return list.reduce(
    (acc, item) => ({
      input_images: (acc.input_images || 0) + (item.input_images || 0),
      generated_images: (acc.generated_images || 0) + (item.generated_images || 0),
      output_tokens: (acc.output_tokens || 0) + (item.output_tokens || 0),
      total_tokens: (acc.total_tokens || 0) + (item.total_tokens || 0)
    }),
    {}
  )
}

// 尺寸归一化：兼容 "1024 x 1024" / "1024X1024"，统一为 1024x1024
const normalizeSize = (size) => {
  const raw = String(size ?? '').trim() || '1024x1024'
  const normalized = raw.replace(/\s+/g, '').replace(/X/g, 'x')
  if (!SIZE_RE.test(normalized)) {
    throw new ApiError('size 格式错误，应为「宽x高」，如 1024x1024', 400)
  }
  return normalized.toLowerCase()
}

// 参考图入参：数组，元素为图片 URL（或 base64 data URL）
const normalizeImageList = (image) => {
  if (image == null) return []
  if (!Array.isArray(image)) throw new ApiError('image 需为图片地址数组', 400)

  const list = image
    .map((item) => String(item ?? '').trim().replace(/[,\s]+$/, '')) // 去掉调试工具 mock 带入的尾逗号
    .filter(Boolean)
  if (list.length > 10) throw new ApiError('image 最多支持 10 张参考图', 400)
  return list
}

// 分页参数归一化：page >= 1，limit 限制在 1~100
const normalizePaging = (page, limit, defaultLimit = 20) => {
  const p = Math.max(1, Number.parseInt(page, 10) || 1)
  const l = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || defaultLimit))
  return { page: p, limit: l, skip: (p - 1) * l }
}

// 记录里已收藏的图片下标：优先取 collect_indexes；
// 兼容旧数据（只写了 is_collect 未记录下标时视为整组图片都已收藏）
const resolveCollectIndexes = (row, total) => {
  const raw = Array.isArray(row.collectIndexes) ? row.collectIndexes : []
  const indexes = raw
    .map((item) => Number(item))
    .filter((item) => Number.isInteger(item) && item >= 0 && item < total)
  if (indexes.length) return [...new Set(indexes)].sort((a, b) => a - b)
  return row.isCollect === 1 ? Array.from({ length: total }, (_, i) => i) : []
}

// 图像记录 → 对外结构（is_collect 表示是否有收藏，collect_indexes 表示具体收藏了哪几张）
const formatImageRecord = (row) => {
  const imageUrl = Array.isArray(row.imageUrl) ? row.imageUrl : []
  const collectIndexes = resolveCollectIndexes(row, imageUrl.length)
  return {
    id: row.id,
    image_id: row.generationId,
    session_id: row.sessionId,
    prompt: row.prompt,
    image_num: row.imageNum,
    size: row.size,
    image_url: imageUrl,
    collect_indexes: collectIndexes,
    style: row.style,
    model: row.model,
    is_collect: collectIndexes.length > 0,
    created_time: Number(row.createdTime),
    created_at: new Date(Number(row.createdTime)).toISOString()
  }
}

// 批量删除本地图片文件（仅处理 uploads 目录下的相对路径，失败忽略）
const removeLocalImages = async (urls) => {
  const targets = urls.filter((url) => typeof url === 'string' && url.startsWith('/uploads/'))
  await Promise.all(
    targets.map(async (url) => {
      try {
        await fs.unlink(path.join(UPLOAD_DIR, url.replace('/uploads/', '')))
      } catch (err) {
        if (err.code !== 'ENOENT') console.warn('[image] 删除本地文件失败：', url, err.message)
      }
    })
  )
}

/**
 * 生成图片：调用豆包 Seedream 出图 → 下载到 uploads/images/ → 写入 image_generation 表。
 * session_id 必须是当前用户已存在的 IMAGE 类型会话（图像记录归属该会话）。
 * @param {string} userId 由 requireAuth 中间件注入（req.user.user_id）
 * @param {object} body { session_id, prompt, model, size, numImage, watermark, image,
 *                        sequential_image_generation, sequential_image_generation_options }
 */
export const generateImage = async (userId, body = {}) => {
  const sessionId = String(body.session_id ?? '').trim()
  if (!sessionId) throw new ApiError('session_id为必填', 400)

  const prompt = String(body.prompt ?? '').trim()
  if (!prompt) throw new ApiError('prompt为必填', 400)
  if (prompt.length > 4000) throw new ApiError('prompt 长度不能超过 4000 个字符', 400)

  // 会话必须属于当前用户，且类型为 IMAGE
  const session = await findOwnedSession(userId, sessionId)
  if (session.sessionType !== 'image') {
    throw new ApiError('session_id 对应的会话类型必须为 IMAGE', 400)
  }

  // model 可选：不传走默认模型。调试工具常把字符串字段自动 mock 成占位文本，
  // 因此格式不合法时回退默认模型（记一条告警），避免无意义字符串透传到上游
  const modelInput = String(body.model ?? '').trim()
  const model = MODEL_ID_RE.test(modelInput) ? modelInput : env.image.modelId
  if (modelInput && model !== modelInput) {
    console.warn(`[image] model 格式不合法（${modelInput}），已回退默认模型 ${env.image.modelId}`)
  }
  const size = normalizeSize(body.size)

  // 生成张数：1-15，默认 1
  const numImage = body.numImage == null ? 1 : Number(body.numImage)
  if (!Number.isInteger(numImage) || numImage < 1 || numImage > 15) {
    throw new ApiError('numImage 需为 1-15 的整数', 400)
  }

  // 水印默认关闭，仅显式 true 才开启
  const watermark = body.watermark === true

  // 参考图必须能被上游下载；不可访问的直接剔除并告警（常见于调试工具 mock 的占位图）
  const rawImageList = normalizeImageList(body.image)
  const reachable = await runPool(rawImageList.length, 4, (index) =>
    isImageUrlReachable(rawImageList[index])
  )
  const imageList = rawImageList.filter((url, index) => {
    if (reachable[index]) return true
    console.warn(`[image] 参考图不可访问，已忽略：${url}`)
    return false
  })

  // 组图参数：仅在调用方显式传入时透传。调试工具可能把该字段 mock 成随机字符串，
  // 非法值直接忽略并告警，不让整次请求失败
  const sequentialInput = body.sequential_image_generation == null
    ? ''
    : String(body.sequential_image_generation).trim().toLowerCase()
  const sequential = SEQUENTIAL_MODES.has(sequentialInput) ? sequentialInput : null
  if (sequentialInput && !sequential) {
    console.warn(`[image] sequential_image_generation 非法（${sequentialInput}），已忽略该参数`)
  }

  let maxImages = numImage
  if (sequential === 'auto') {
    const opts = body.sequential_image_generation_options || {}
    maxImages = opts.max_images == null ? numImage : Number(opts.max_images)
    if (!Number.isInteger(maxImages) || maxImages < 1 || maxImages > 15) {
      throw new ApiError('sequential_image_generation_options.max_images 需为 1-15 的整数', 400)
    }
  }

  // 组装上游请求体；withSequential=false 去掉组图参数，withImage=false 去掉参考图
  const buildPayload = (withSequential, withImage) => {
    const payload = { model, prompt, size, response_format: 'url', watermark }
    if (withImage && imageList.length > 0) payload.image = imageList
    if (withSequential && sequential) {
      payload.sequential_image_generation = sequential
      if (sequential === 'auto') {
        payload.sequential_image_generation_options = { max_images: maxImages }
      }
    }
    return payload
  }

  // 上游 doubao-seedream-5-5 不支持 sequential（实测只返回 1 张），
  // 因此非 auto 模式由后端并发多次调用上游来满足张数
  const runGeneration = (withSequential, withImage) =>
    runPool(
      withSequential && sequential === 'auto' ? 1 : numImage,
      4,
      () => requestImageGeneration(buildPayload(withSequential, withImage))
    )

  // 上游对可选参数与参考图较严格（模型不支持组图、参考图下载失败等），
  // 遇到这两类问题逐级降级重试，避免整次请求因可选参数失败
  let withSequential = Boolean(sequential)
  let withImage = imageList.length > 0
  let results
  for (;;) {
    try {
      results = await runGeneration(withSequential, withImage)
      break
    } catch (err) {
      const upstreamMsg = String(err?.upstreamMessage || '')
      if (withSequential && upstreamMsg.includes('not supported by the current model')) {
        console.warn(`[image] 模型 ${model} 不支持 sequential_image_generation，已回退普通生图`)
        withSequential = false
        continue
      }
      if (withImage && /while downloading/i.test(upstreamMsg)) {
        console.warn('[image] 参考图下载失败，已回退为纯文生图')
        withImage = false
        continue
      }
      throw err
    }
  }

  const urls = results.flatMap((item) => item.urls)
  const usage = mergeUsage(results.map((item) => item.usage))
  const localPaths = await downloadImages(urls)

  // 同一批图片共用一个 generation_id（对外 image_id）
  const imageId = randomUUID()
  const now = Date.now()
  await prisma.imageGeneration.create({
    data: {
      userId,
      sessionId,
      generationId: imageId,
      prompt,
      imageNum: localPaths.length,
      size,
      imageUrl: localPaths,
      model,
      createdTime: BigInt(now)
    }
  })

  return {
    model,
    created: Math.floor(now / 1000),
    data: localPaths.map((localPath) => ({ localPath })),
    usage: usage ?? null,
    image_id: imageId,
    size,
    num_images: localPaths.length
  }
}

/**
 * 图像详情（列表）：按 session_id 分页查询该会话下的图像记录
 * @param {string} userId
 * @param {object} query { session_id, page, limit }
 */
export const listSessionImages = async (userId, { session_id: sessionId, page, limit } = {}) => {
  const sid = String(sessionId ?? '').trim()
  if (!sid) throw new ApiError('session_id为必填', 400)

  // 校验会话归属，避免越权查看他人图像
  await findOwnedSession(userId, sid)

  const { page: p, limit: l, skip } = normalizePaging(page, limit)
  const where = { sessionId: sid, userId }

  const [total, rows] = await Promise.all([
    prisma.imageGeneration.count({ where }),
    prisma.imageGeneration.findMany({
      where,
      orderBy: [{ createdTime: 'desc' }, { id: 'desc' }],
      skip,
      take: l
    })
  ])

  return {
    images: rows.map(formatImageRecord),
    pagination: { page: p, limit: l, total, total_pages: Math.ceil(total / l) || 0 }
  }
}

/**
 * 收藏 / 取消收藏：按 image_id（generation_id）定位记录，再按 image_index 定位单张图片。
 * image_index 不传时按整组处理（兼容只传 image_id 的旧调用）。
 * @param {string} userId
 * @param {string} imageId
 * @param {boolean} collect true 收藏 / false 取消收藏
 * @param {number|string} [imageIndex] 图片下标（对应 image_url 顺序，从 0 开始）
 */
export const setImageCollect = async (userId, imageId, collect, imageIndex) => {
  const id = String(imageId ?? '').trim()
  if (!id) throw new ApiError('image_id为必填', 400)

  const record = await prisma.imageGeneration.findFirst({
    where: { generationId: id, userId },
    select: { id: true, imageUrl: true, isCollect: true, collectIndexes: true }
  })
  if (!record) throw new ApiError('图像不存在', 404)

  const total = Array.isArray(record.imageUrl) ? record.imageUrl.length : 0
  if (!total) throw new ApiError('该记录没有可收藏的图片', 400)

  // 未指定下标：整组收藏 / 取消
  let targets
  if (imageIndex === undefined || imageIndex === null || imageIndex === '') {
    targets = Array.from({ length: total }, (_, i) => i)
  } else {
    const index = Number(imageIndex)
    if (!Number.isInteger(index) || index < 0 || index >= total) {
      throw new ApiError(`image_index 超出范围，应为 0-${total - 1}`, 400)
    }
    targets = [index]
  }

  const indexes = new Set(resolveCollectIndexes(record, total))
  targets.forEach((index) => (collect ? indexes.add(index) : indexes.delete(index)))
  const collectIndexes = [...indexes].sort((a, b) => a - b)

  // is_collect 与 collect_indexes 保持同步，收藏列表仍可按 is_collect 查询
  await prisma.imageGeneration.update({
    where: { id: record.id },
    data: { collectIndexes, isCollect: collectIndexes.length ? 1 : 0 }
  })

  return {
    image_id: id,
    image_index: targets.length === 1 ? targets[0] : null,
    collect_indexes: collectIndexes,
    is_collect: collectIndexes.length > 0
  }
}

/**
 * 获取收藏的图像：is_collect = 1，按当前用户分页查询
 */
export const listCollectedImages = async (userId, { page, limit } = {}) => {
  const { page: p, limit: l, skip } = normalizePaging(page, limit)
  const where = { userId, isCollect: 1 }

  const [total, rows] = await Promise.all([
    prisma.imageGeneration.count({ where }),
    prisma.imageGeneration.findMany({
      where,
      orderBy: [{ createdTime: 'desc' }, { id: 'desc' }],
      skip,
      take: l
    })
  ])

  return {
    images: rows.map(formatImageRecord),
    pagination: { page: p, limit: l, total, total_pages: Math.ceil(total / l) || 0 }
  }
}

/**
 * 删除绘画：删除该图像所属的 IMAGE 会话（级联删除会话下的图像记录），并清理本地图片文件
 */
export const deleteImage = async (userId, imageId) => {
  const id = String(imageId ?? '').trim()
  if (!id) throw new ApiError('image_id为必填', 400)

  const record = await prisma.imageGeneration.findFirst({
    where: { generationId: id, userId },
    select: { sessionId: true }
  })
  if (!record) throw new ApiError('图像不存在', 404)

  const sessionId = record.sessionId

  // 收集该会话下所有图片，删除记录后用它们清理磁盘
  const siblings = await prisma.imageGeneration.findMany({
    where: { sessionId },
    select: { imageUrl: true }
  })
  const files = siblings.flatMap((row) => (Array.isArray(row.imageUrl) ? row.imageUrl : []))

  // sessions 表删除，image_generation 通过外键 ON DELETE CASCADE 一并删除
  const session = await prisma.session.findFirst({ where: { sessionId, userId } })
  if (session) {
    await prisma.session.delete({ where: { sessionId } })
  } else {
    // 会话已不存在时兜底删除残留记录
    await prisma.imageGeneration.deleteMany({ where: { sessionId } })
  }

  await removeLocalImages(files)

  return { image_id: id, session_id: sessionId, deleted_images: siblings.length }
}
