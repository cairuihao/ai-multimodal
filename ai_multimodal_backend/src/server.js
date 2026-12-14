import http from 'node:http'
import app from './app.js'
import { env } from './config/env.js'
import { handleAsrUpgrade } from './ws/asrGateway.js'

const server = http.createServer(app)

// WebSocket 升级分发：实时语音识别走 ASR 网关，其余路径直接关闭
server.on('upgrade', (req, socket, head) => {
  if (req.url && req.url.startsWith('/api/v1/asr/realtime')) {
    handleAsrUpgrade(req, socket, head)
  } else {
    socket.destroy()
  }
})

server.listen(env.port, () => {
  console.log(`[server] http://localhost:${env.port}`)
  console.log(`[server] ws 实时语音识别：ws://localhost:${env.port}/api/v1/asr/realtime`)
})
