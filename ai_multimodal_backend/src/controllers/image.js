import { failure, success } from '../utils/response.js'
import { generateImage as createImageGeneration } from '../services/image.js'

// 说明：以下仅为接口骨架，不写业务逻辑，真正的实现放在 services 层。
// 图像记录均归属 req.user.user_id（由 requireAuth 中间件注入）。

// POST /image/generate —— AI 画室出图
// 入参：session_id（必填，IMAGE 会话）、prompt（必填）、model?、size?、numImage?、
//       watermark?、image?、sequential_image_generation?、sequential_image_generation_options?
// 出参：image_id、data[]（本地相对路径）、size、num_images、created、usage
export const generateImage = async (req, res, next) => {
  try {
    const data = await createImageGeneration(req.user?.user_id, req.body)
    return success(res, data, '生成成功')
  } catch (err) {
    next(err)
  }
}

// POST /image/collect —— 收藏图像
// 入参：generation_ids[]
// 出参：collected_count
export const collectImages = (req, res) => {
  // TODO: 校验图像记录归属当前用户 → 批量标记为收藏
  return failure(res, '接口待实现')
}

// DELETE /image/collect —— 取消图像收藏
// 入参：generation_ids[]
// 出参：cancelled_count
export const cancelCollectImages = (req, res) => {
  // TODO: 按 generation_ids 取消当前用户的图像收藏
  return failure(res, '接口待实现')
}

// GET /image —— 查询指定会话内的 AI 图像
// 入参（query）：session_id（必填）, page?, page_size?
// 出参：list[]（generation_id、local_url、origin_url、created_at）, total, page, page_size
export const listSessionImages = (req, res) => {
  // TODO: 校验 session_id 归属当前用户 → 分页查询图像记录
  return failure(res, '接口待实现')
}

// DELETE /image/:generation_id —— 删除指定图像记录
// 入参：generation_id（路径参数）
// 出参：generation_id
export const deleteImage = (req, res) => {
  // TODO: 校验记录归属当前用户 → 删除数据库记录 → 可选删除 uploads/ 下的本地文件
  return failure(res, '接口待实现')
}
