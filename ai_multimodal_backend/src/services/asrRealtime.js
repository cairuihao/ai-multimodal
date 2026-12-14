import { env } from '../config/env.js'
import {
  VolcAsrRealtime,
  isAsrConfigured,
  ASR_ERROR_CODE
} from '../utils/volcAsrRealtime.js'

// ---------------------------------------------------------------------------
// 并发闸门：火山按"并发路数"计费，超过购买路数上游会拒绝新连接。
// 这里在后端限制同时持有的上游识别路数，超限直接拒绝（不去连火山）。
// 注意：这是火山资源规格的硬约束，与"是否做用户配额"无关，必须保留。
// ---------------------------------------------------------------------------
let inflight = 0
export const acquireSlot = () => {
  if (inflight >= env.volcAsr.maxConcurrency) return false
  inflight += 1
  return true
}
export const releaseSlot = () => {
  inflight = Math.max(0, inflight - 1)
}
export const getInflight = () => inflight

// 会话治理参数
const IDLE_TIMEOUT_MS = 90 * 1000 // 空闲超时：长时间无消息自动回收
const MAX_SESSION_MS = 5 * 60 * 1000 // 单会话最长时长，避免长期占用一路并发

// 安全地下发 JSON 帧给前端
const safeSend = (clientWs, obj) => {
  if (clientWs && clientWs.readyState === clientWs.OPEN) {
    clientWs.send(JSON.stringify(obj))
  }
}

/**
 * 一路实时识别会话：前端 WS ⇄ 本会话 ⇄ 火山上游 WS。
 * 负责把前端帧翻译成上游调用、把上游结果翻译成前端帧，并治理生命周期。
 */
export class AsrSession {
  constructor(clientWs, uid = 'anon') {
    this.clientWs = clientWs
    this.uid = uid
    this.upstream = null
    this.acquired = false
    this.closed = false
    this.idleTimer = null
    this.maxTimer = null
  }

  // 启动会话：配置校验 → 抢占并发槽位 → 连上游 → 通知前端就绪
  async start() {
    if (!isAsrConfigured()) {
      safeSend(this.clientWs, {
        type: 'error',
        code: ASR_ERROR_CODE.API,
        msg: '语音识别未配置，请联系管理员'
      })
      this.clientWs.close()
      return false
    }
    if (!acquireSlot()) {
      safeSend(this.clientWs, {
        type: 'error',
        code: ASR_ERROR_CODE.AUTH,
        msg: '当前语音转写繁忙，请稍后重试'
      })
      this.clientWs.close()
      return false
    }
    this.acquired = true

    this.upstream = new VolcAsrRealtime({
      onPartial: (text) => safeSend(this.clientWs, { type: 'partial', text }),
      onFinal: (text) => safeSend(this.clientWs, { type: 'final', text }),
      onError: (code, msg) => safeSend(this.clientWs, { type: 'error', code, msg }),
      onDone: () => {
        safeSend(this.clientWs, { type: 'done' })
        this.destroy()
      }
    })

    try {
      await this.upstream.connect(this.uid)
    } catch (err) {
      safeSend(this.clientWs, {
        type: 'error',
        code: err?.code ?? ASR_ERROR_CODE.API,
        msg: err?.msg || '识别服务连接失败'
      })
      this.destroy()
      this.clientWs.close()
      return false
    }

    safeSend(this.clientWs, { type: 'ready' })
    this.armTimers()
    return true
  }

  // 处理前端消息：二进制=PCM 音频；文本=JSON 控制帧
  handleClientMessage(data, isBinary) {
    if (this.closed) return
    this.armIdleTimer()
    if (isBinary) {
      // 背压：前端发送缓冲过高时丢弃，避免内存膨胀
      if (this.clientWs.bufferedAmount > 4 * 1024 * 1024) return
      this.upstream?.sendAudio(Buffer.isBuffer(data) ? data : Buffer.from(data))
      return
    }
    let msg
    try {
      msg = JSON.parse(data.toString())
    } catch {
      return
    }
    if (msg?.type === 'stop') {
      this.upstream?.finish()
    } else if (msg?.type === 'ping') {
      safeSend(this.clientWs, { type: 'pong' })
    }
  }

  // 空闲 / 最长时长定时器
  armTimers() {
    this.armIdleTimer()
    this.maxTimer = setTimeout(() => {
      safeSend(this.clientWs, { type: 'error', code: ASR_ERROR_CODE.TIMEOUT, msg: '会话超时已结束' })
      this.destroy()
      this.clientWs.close()
    }, MAX_SESSION_MS)
  }

  armIdleTimer() {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = setTimeout(() => {
      this.destroy()
      this.clientWs.close()
    }, IDLE_TIMEOUT_MS)
  }

  // 清理：关上游、清定时器、释放并发槽位（务必释放，否则路数会越用越少）
  destroy() {
    if (this.closed) return
    this.closed = true
    if (this.idleTimer) clearTimeout(this.idleTimer)
    if (this.maxTimer) clearTimeout(this.maxTimer)
    this.upstream?.close()
    if (this.acquired) {
      releaseSlot()
      this.acquired = false
    }
  }
}

export default AsrSession
