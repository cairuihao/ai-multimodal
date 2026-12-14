// 旧版响应结构，与前端 request.js 约定保持一致：{ code, message, data }
// 仅保留给已上线的 GET /auth/user-info 使用
export const ok = (res, data, message = 'ok') => res.json({ code: 0, message, data })

export const fail = (res, status, message) => res.status(status).json({ code: status, message })

// 新版统一响应结构：{ status, message, data }，status: 0 成功 / 1 失败
// 注意：字段名用 message 而不是 msg，必须与 openapi.json 的 BaseSuccess、
// 前端 utils/request.js 的 res.message 保持一致
// 统一走 res.cc，由 middlewares/response.js 挂载
export const success = (res, data = null, message = 'ok') => res.cc(0, message, data)

// httpStatus 默认 200，业务失败靠 status: 1 表达；需要 HTTP 语义时显式传入（如 401、404）
export const failure = (res, message = '请求失败', httpStatus = 200) =>
  res.status(httpStatus).cc(1, message)
