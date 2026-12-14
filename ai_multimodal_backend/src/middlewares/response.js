// 为每个响应挂载 res.cc(code, message, data)，统一响应格式
// status: 0 成功 / 1 失败
export const responseHelper = (req, res, next) => {
  res.cc = (status = 1, message = '请求失败', data = null) =>
    res.json({ status, message, data })
  next()
}
