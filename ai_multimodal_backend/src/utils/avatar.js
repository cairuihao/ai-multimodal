import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const AVATAR_DIR = path.join(__dirname, '../../uploads/avatars')
const AVATAR_URL_PREFIX = '/uploads/avatars/'

// 保存头像：multer 以内存方式接收，这里落盘并返回可访问的相对 URL
// 同时删除旧头像，避免 uploads 目录堆积无用文件
export const saveAvatar = async (file, oldAvatarUrl) => {
  await fs.mkdir(AVATAR_DIR, { recursive: true })

  const ext = file.mimetype === 'image/png' ? '.png' : '.jpg'
  const filename = `avatar-${Date.now()}-${randomUUID().slice(0, 8)}${ext}`

  await fs.writeFile(path.join(AVATAR_DIR, filename), file.buffer)
  await removeAvatar(oldAvatarUrl)

  return `${AVATAR_URL_PREFIX}${filename}`
}

// 删除旧头像：只处理本地上传目录下的文件，外部 URL 直接忽略
export const removeAvatar = async (avatarUrl) => {
  if (!avatarUrl || !avatarUrl.startsWith(AVATAR_URL_PREFIX)) return

  const filename = path.basename(avatarUrl)
  try {
    await fs.unlink(path.join(AVATAR_DIR, filename))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}
