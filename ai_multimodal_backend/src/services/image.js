import { randomUUID } from 'node:crypto'
import { env } from '../config/env.js'
import { prisma } from '../config/prisma.js'
import { ApiError } from '../utils/ApiError.js'
import { requestImageGeneration } from '../utils/imageApi.js'
import { downloadImages, isImageUrlReachable } from '../utils/imageStorage.js'
import { findOwnedSession } from './session.js'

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
