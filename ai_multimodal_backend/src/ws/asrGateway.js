import { WebSocketServer } from 'ws'
import { verifyToken } from '../utils/jwt.js'
import { COOKIE_NAME, readTokenFromRequest } from '../utils/cookie.js'
import { AsrSession } from '../services/asrRealtime.js'

// noServer 模式：由 server.js 在 upgrade 事件中按路径分发到这里
const wss = new WebSocketServer({ noServer: true })

// upgrade 不经过 Express 中间件，req.cookies 不会被 cookie-parser 填充。
// 先复用标准读取规则（支持 Bearer / 已解析 Cookie），再手动解析原始 Cookie 头。
const getAccessToken = (req) => {
  const token = readTokenFromRequest(req)
  if (token) return token

  const raw = req.headers.cookie || ''
  for (const part of raw.split(';')) {
    const separator = part.indexOf('=')
    if (separator === -1) continue

    const key = part.slice(0, separator).trim()
    if (key !== COOKIE_NAME) continue

    try {
      return decodeURIComponent(part.slice(separator + 1).trim())
    } catch {
      return part.slice(separator + 1).trim()
    }
  }

  return null
}

// 握手阶段直接拒绝（HTTP 状态 + 关闭 socket）
const rejectUpgrade = (socket, status, reason) => {
  socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\n\r\n`)
  socket.destroy()
}

/**
 * 处理 /api/v1/asr/realtime 的 WebSocket 升级请求。
 * 鉴权通过后建立前端连接，并创建一路识别会话。
 */
export const handleAsrUpgrade = (req, socket, head) => {
  let uid = 'anon'
  try {
    const token = getAccessToken(req)
    if (!token) return rejectUpgrade(socket, '401', 'Unauthorized')
    const payload = verifyToken(token)
    uid = String(payload?.user_id ?? 'anon')
  } catch {
    return rejectUpgrade(socket, '401', 'Unauthorized')
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    const session = new AsrSession(ws, uid)
    ws.on('message', (data, isBinary) => session.handleClientMessage(data, isBinary))
    ws.on('close', () => session.destroy())
    ws.on('error', () => session.destroy())
    // 异步启动：配置校验 → 抢占并发槽位 → 连上游 → 下发 ready
    session.start()
  })
}

export default handleAsrUpgrade
