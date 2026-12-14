import fs from 'node:fs/promises'
import path from 'node:path'
import axios from 'axios'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { ApiError } from './ApiError.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const IMAGE_DIR = path.join(__dirname, '../../uploads/images')
const IMAGE_URL_PREFIX = '/uploads/images/'

// 仅允许 jpg / jpeg / png / webp
const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
}
const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

// 依次从 Content-Type、URL 后缀推断扩展名，最终兜底 .jpg
const resolveExt = (contentType, url) => {
  const mime = String(contentType || '').split(';')[0].trim().toLowerCase()
  if (MIME_EXT[mime]) return MIME_EXT[mime]

  const urlExt = path.extname(new URL(url).pathname).toLowerCase()
  if (ALLOWED_EXTS.has(urlExt)) return urlExt === '.jpeg' ? '.jpg' : urlExt

  return '.jpg'
}

/**
 * 探测参考图是否可被公网访问（上游需要自行下载该 URL）
 * data:base64 直接视为可用；其余做一次 GET，拿到响应头即断开
 */
export const isImageUrlReachable = async (url, timeout = 5000) => {
  if (String(url).startsWith('data:')) return true

  try {
    const response = await axios.get(url, {
      responseType: 'stream',
      timeout,
      maxRedirects: 3,
      validateStatus: (status) => status >= 200 && status < 400
    })
    // 只关心能否访问，拿到响应后立即释放连接
    response.data?.destroy?.()
    return true
  } catch {
    return false
  }
}

/**
 * 下载单张图片到 uploads/images/，返回可访问的本地相对路径
 */
export const downloadImage = async (url, index = 0) => {
  let data
  let contentType
  try {
    const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 60000 })
    data = response.data
    contentType = response.headers['content-type']
  } catch (err) {
    throw new ApiError(`图片下载失败：${err.message}`, 502)
  }

  await fs.mkdir(IMAGE_DIR, { recursive: true })

  const ext = resolveExt(contentType, url)
  const filename = `img-${Date.now()}-${randomUUID().slice(0, 8)}-${index}${ext}`
  await fs.writeFile(path.join(IMAGE_DIR, filename), Buffer.from(data))

  return `${IMAGE_URL_PREFIX}${filename}`
}

/**
 * 并发下载多张图片（默认并发 4），保持与入参 URL 的顺序一致
 * @param {string[]} urls
 * @param {number} concurrency
 * @returns {Promise<string[]>} 本地相对路径数组
 */
export const downloadImages = async (urls, concurrency = 4) => {
  const results = new Array(urls.length)
  let cursor = 0

  const worker = async () => {
    while (cursor < urls.length) {
      const index = cursor++
      results[index] = await downloadImage(urls[index], index)
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, urls.length) }, worker)
  await Promise.all(workers)
  return results
}
