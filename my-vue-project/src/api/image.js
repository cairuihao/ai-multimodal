import { get, post, del } from '@/utils/request'

// 生成图像：prompt 需包含风格前缀，size 形如 1024x1024，numImage 为 1-15
// 上游出图耗时较长，单独放宽超时；loading: false 由页面自己做占位加载，避免全屏遮罩
export const generateImages = (data) =>
  post('/api/v1/image/generate', data, { timeout: 120000, loading: false })

// 会话内图像详情（按创建时间倒序分页，第 1 页为最新）
export const getSessionImages = (params) =>
  get('/api/v1/image', params, { loading: false })

// 收藏 / 取消收藏：image_id（generation_id）+ image_index（单张图片下标）
export const collectImage = (imageId, imageIndex) =>
  post('/api/v1/image/collect', { image_id: imageId, image_index: imageIndex }, { loading: false })

export const cancelCollectImage = (imageId, imageIndex) =>
  del('/api/v1/image/collect', null, {
    data: { image_id: imageId, image_index: imageIndex },
    loading: false
  })

// 收藏图像列表：is_collect = 1 的记录，具体收藏了哪几张看 collect_indexes
export const getCollectedImages = (params) =>
  get('/api/v1/image/collected', params, { loading: false })
