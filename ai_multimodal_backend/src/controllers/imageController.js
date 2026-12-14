import { success } from '../utils/response.js'
import {
  generateImage as generateImageService,
  listSessionImages as listSessionImagesService,
  setImageCollect,
  listCollectedImages as listCollectedImagesService,
  deleteImage as deleteImageService
} from '../services/imageGenerationService.js'

// 图像记录均归属 req.user.user_id（由 requireAuth 中间件注入）

// POST /image/generate —— AI 画室出图
// 入参：session_id（必填，IMAGE 会话）、prompt（必填）、model?、size?、numImage?、
//       watermark?、image?、sequential_image_generation?、sequential_image_generation_options?
// 出参：image_id、data[]（本地相对路径）、size、num_images、created、usage
export const generateImage = async (req, res, next) => {
  try {
    const data = await generateImageService(req.user?.user_id, req.body)
    return success(res, data, '生成成功')
  } catch (err) {
    next(err)
  }
}

// GET /image?session_id=&page=&limit= —— 获取指定会话下的图像详情（分页）
export const listSessionImages = async (req, res, next) => {
  try {
    const data = await listSessionImagesService(req.user?.user_id, req.query)
    return success(res, data, '获取图像列表成功')
  } catch (err) {
    next(err)
  }
}

// POST /image/collect —— 收藏图像（body: image_id，可选 image_index 指定单张）
export const collectImage = async (req, res, next) => {
  try {
    const data = await setImageCollect(
      req.user?.user_id,
      req.body?.image_id,
      true,
      req.body?.image_index
    )
    return success(res, data, '收藏成功')
  } catch (err) {
    next(err)
  }
}

// DELETE /image/collect —— 取消收藏（body: image_id，可选 image_index 指定单张）
export const cancelCollectImage = async (req, res, next) => {
  try {
    const data = await setImageCollect(
      req.user?.user_id,
      req.body?.image_id,
      false,
      req.body?.image_index
    )
    return success(res, data, '已取消收藏')
  } catch (err) {
    next(err)
  }
}

// GET /image/collected?page=&limit= —— 获取收藏的图像（is_collect = 1，分页）
export const listCollectedImages = async (req, res, next) => {
  try {
    const data = await listCollectedImagesService(req.user?.user_id, req.query)
    return success(res, data, '获取收藏图像成功')
  } catch (err) {
    next(err)
  }
}

// DELETE /image/{image_id} —— 删除绘画：删除图像所属 IMAGE 会话（级联删除图像记录）并清理本地文件
export const deleteImage = async (req, res, next) => {
  try {
    const data = await deleteImageService(req.user?.user_id, req.params.image_id)
    return success(res, data, '删除成功')
  } catch (err) {
    next(err)
  }
}
