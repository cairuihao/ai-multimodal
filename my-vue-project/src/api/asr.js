// 实时语音识别 前端 WebSocket 封装
// ------------------------------------------------------------------
// 只与本项目后端通信（凭证不下发前端）：后端再代理到火山引擎。
// 帧协议（后端 → 前端）：ready / partial / final / error / done
// 帧协议（前端 → 后端）：二进制 PCM 音频帧；JSON { type:'stop' } 结束
// ------------------------------------------------------------------

const resolveWsUrl = () => {
  const custom = import.meta.env.VITE_ASR_WS_URL
  if (custom) return `${custom}/api/v1/asr/realtime`
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  // 同源连接：经 vite 代理 / 生产反向代理转发到后端，确保登录 cookie 随握手携带。
  // （不要直连 8080：跨域 WebSocket 下 cookie 可能不发送，导致后端 401）
  return `${proto}://${location.host}/api/v1/asr/realtime`
}

export class RealtimeAsr {
  /**
   * @param {object} handlers
   * @param {()=>void} [handlers.onReady] 上游已就绪，可开始推流
   * @param {(text:string)=>void} [handlers.onPartial] 临时识别结果
   * @param {(text:string)=>void} [handlers.onFinal] 句子定稿
   * @param {(code:number,msg:string)=>void} [handlers.onError]
   * @param {()=>void} [handlers.onDone] 识别正常结束
   * @param {()=>void} [handlers.onClose] 连接关闭
   */
  constructor(handlers = {}) {
    this.h = handlers
    this.ws = null
  }

  connect() {
    const ws = new WebSocket(resolveWsUrl())
    this.ws = ws
    ws.onmessage = (e) => {
      let msg
      try {
        msg = JSON.parse(e.data)
      } catch {
        return
      }
      switch (msg.type) {
        case 'ready':
          this.h.onReady?.()
          break
        case 'partial':
          this.h.onPartial?.(msg.text || '')
          break
        case 'final':
          this.h.onFinal?.(msg.text || '')
          break
        case 'error':
          this.h.onError?.(msg.code, msg.msg || '识别失败')
          break
        case 'done':
          this.h.onDone?.()
          break
      }
    }
    ws.onerror = () => this.h.onError?.(2, '语音识别连接失败')
    ws.onclose = () => this.h.onClose?.()
  }

  // 推送一帧 PCM 音频（ArrayBuffer）
  sendPcm(arrayBuffer) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(arrayBuffer)
  }

  // 通知后端结束说话（上游会返回最终结果后 done）
  stop() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'stop' }))
    }
  }

  close() {
    try {
      this.ws?.close()
    } catch {
      // ignore
    }
    this.ws = null
  }
}

export default RealtimeAsr
