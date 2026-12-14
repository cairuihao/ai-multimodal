import { getUserById } from '../services/user.js'
import { getPublicUserById, updateAvatar as updateUserAvatar } from '../services/auth.js'
import { ok, fail, success } from '../utils/response.js'
import { ApiError } from '../utils/ApiError.js'
import { removeAvatar, saveAvatar } from '../utils/avatar.js'

// GET /auth/user-info：返回当前登录用户的信息
export const getUserInfo = async (req, res, next) => {
  try {
    const user = await getUserById(req.user.user_id)
    if (!user) return fail(res, 404, '用户不存在')
    return ok(res, user)
  } catch (error) {
    next(error)
  }
}

// 说明：以下为新版 /user 接口骨架，不写业务逻辑，响应为 { status, message, data }。

// GET /user/info —— 查询当前用户信息与头像
// 入参：无（用户身份取自 req.user.user_id）
export const getCurrentUserInfo = async (req, res, next) => {
  try {
    const userInfo = await getPublicUserById(req.user.user_id)
    return success(res, { user_info: userInfo })
  } catch (error) {
    next(error)
  }
}

// POST /user/avatar —— 上传 / 更新头像
// 入参：multipart/form-data，字段 avatar
// 出参：avatar_url + 最新用户信息
export const uploadAvatar = async (req, res, next) => {
  let savedUrl = null

  try {
    if (!req.file) throw new ApiError('请选择要上传的头像', 400)

    savedUrl = await saveAvatar(req.file)
    const { oldAvatar, user } = await updateUserAvatar(req.user.user_id, savedUrl)

    // 数据库更新成功后再清理旧头像，避免更新失败导致图片丢失
    if (oldAvatar && oldAvatar !== savedUrl) await removeAvatar(oldAvatar).catch(() => {})

    return success(res, { avatar_url: savedUrl, user }, '头像上传成功')
  } catch (error) {
    if (savedUrl) await removeAvatar(savedUrl).catch(() => {})
    next(error)
  }
}
