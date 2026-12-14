// 业务异常：携带 HTTP 状态码，交给全局错误处理中间件统一输出
export class ApiError extends Error {
  constructor(message, httpStatus = 400) {
    super(message)
    this.name = 'ApiError'
    this.httpStatus = httpStatus
  }
}
