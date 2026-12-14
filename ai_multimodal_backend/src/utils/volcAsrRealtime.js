import WebSocket from 'ws'
import { randomUUID } from 'node:crypto'
import { env } from '../config/env.js'
import {
  encodeFullClientRequest,
  encodeAudioOnly,
  decodeServerMessage,
  MSG
} from './asrProtocol.js'

// 统一错误码（与项目 API 规范一致）
export const ASR_ERROR_CODE = {
  PARAM: 1, // 参数错误
  API: 2, // 上游 ASR 服务异常或网络问题
  AUTH: 3, // 鉴权失败 / 权限不足 / 并发超限
  TIMEOUT: 4 // 请求超时
}

// 是否已配置新版 ASR 凭证（新版控制台只需 API Key + Resource ID）
export const isAsrConfigured = () => {
  const { apiKey, resourceId } = env.volcAsr
  return Boolean(apiKey && resourceId)
}

// 首帧配置：音频格式与识别请求参数（字段名以火山 v3 sauc 文档为准）
const buildStartPayload = (uid) => ({
  user: { uid },
  audio: {
    format: 'pcm',
    rate: 16000, // 采样率字段名为 rate，仅支持 16000
    bits: 16,
    channel: 1,
    codec: 'raw'
  },
  request: {
    model_name: 'bigmodel',
    enable_punc: true, // 标点
    enable_itn: true, // 数字智能转换
    show_utterances: true, // 返回分句信息
    result_type: 'full', // 全量返回，便于实时上屏
    // 静音 800ms 强制判停，输出 definite=true 的分句（用于成句插入）
    end_window_size: 800,
    force_to_speech_time: 1000
  }
})

/**
 * 火山实时语音识别 上游客户端（新版大模型 v3）。
 * 一个实例对应一路识别会话：connect → sendAudio* → finish → close。
 * 通过回调把识别结果以 partial / final / error / done 抛给上层。
 */
export class VolcAsrRealtime {
  /**
   * @param {object} handlers
   * @param {(text:string)=>void} [handlers.onPartial] 临时识别结果（边说边变）
   * @param {(text:string)=>void} [handlers.onFinal] 句子定稿
   * @param {(code:number,msg:string)=>void} [handlers.onError]
   * @param {()=>void} [handlers.onDone] 识别正常结束
   */
  constructor({ onPartial, onFinal, onError, onDone } = {}) {
    this.onPartial = onPartial
    this.onFinal = onFinal
    this.onError = onError
    this.onDone = onDone
    this.ws = null
    // 音频帧序号：首帧 full client request 被服务端记为第 1 包，故音频帧从 2 开始
    this.seq = 1
    this.closed = false
    this.finished = false // 是否已发送末帧
    this.lastText = '' // 最近一次识别文本（无分句时兜底用）
    // full 结果会重复携带已定稿分句，用时间范围 + 文本标识避免重复 onFinal
    this.finalizedUtteranceKeys = new Set()
  }

  // 建立上游连接并发送首帧配置
  connect(uid = 'anon') {
    return new Promise((resolve, reject) => {
      const { wsUrl, apiKey, resourceId } = env.volcAsr
      const ws = new WebSocket(wsUrl, {
        headers: {
          // 新版控制台：X-Api-Key（API Key）+ X-Api-Resource-Id（并发版用 *.sauc.concurrent）
          'X-Api-Key': apiKey,
          'X-Api-Resource-Id': resourceId,
          'X-Api-Connect-Id': randomUUID()
        },
        handshakeTimeout: 10000
      })
      this.ws = ws

      const onOpenError = (err) => {
        reject(this.mapError(err))
      }
      ws.once('error', onOpenError)

      ws.once('open', () => {
        ws.off('error', onOpenError)
        try {
          // 首帧：完整客户端请求（JSON 配置，gzip 压缩，不带 sequence）
          ws.send(encodeFullClientRequest(buildStartPayload(uid)))
          this.bindMessages()
          resolve()
        } catch (err) {
          reject(this.mapError(err))
        }
      })
    })
  }

  // 监听并解析服务端下行报文
  bindMessages() {
    this.ws.on('message', (buf) => {
      let msg
      try {
        msg = decodeServerMessage(buf)
      } catch (err) {
        // 解析失败多为协议字段未对齐，记录原始报文便于排查
        console.error('[volcAsr] 报文解析失败', err?.message)
        return
      }

      if (msg.msgType === MSG.SERVER_ERROR) {
        this.onError?.(ASR_ERROR_CODE.API, `识别服务错误（${msg.errorCode ?? '未知'}）`)
        return
      }

      const result = msg.data?.result
      if (!result) return

      // 优先按分句处理：definite=true 为定稿句，其余为临时句
      const utterances = Array.isArray(result.utterances) ? result.utterances : null
      if (utterances && utterances.length) {
        for (const u of utterances) {
          if (!u?.definite || !u?.text) continue

          const hasTiming = Number.isFinite(u.start_time) && Number.isFinite(u.end_time)
          const key = hasTiming
            ? `${u.start_time}:${u.end_time}:${u.text}`
            : `text:${u.text}`

          if (this.finalizedUtteranceKeys.has(key)) continue
          this.finalizedUtteranceKeys.add(key)
          this.onFinal?.(u.text)
        }
        const interim = utterances[utterances.length - 1]
        if (interim && !interim.definite && interim.text) this.onPartial?.(interim.text)
      } else if (typeof result.text === 'string' && result.text) {
        // 无分句信息时，整段作为临时结果，连接结束时再以最终文本定稿
        this.lastText = result.text
        this.onPartial?.(result.text)
      }
    })

    this.ws.on('close', () => {
      if (this.closed) return
      this.closed = true
      // 无分句模式下，用最终文本兜底定稿
      if (this.lastText) this.onFinal?.(this.lastText)
      this.onDone?.()
    })

    this.ws.on('error', (err) => {
      this.onError?.(ASR_ERROR_CODE.API, err?.message || '识别连接异常')
    })
  }

  // 发送一帧音频（PCM 字节）
  sendAudio(pcm) {
    if (!this.ws || this.closed || this.finished) return
    if (this.ws.readyState !== WebSocket.OPEN) return
    this.seq += 1
    this.ws.send(encodeAudioOnly(pcm, { sequence: this.seq }))
  }

  // 发送末帧（负序号），通知服务端音频结束
  finish() {
    if (!this.ws || this.closed || this.finished) return
    if (this.ws.readyState !== WebSocket.OPEN) return
    this.finished = true
    this.seq += 1
    // 空音频末帧，仅携带负序号标记结束
    this.ws.send(encodeAudioOnly(Buffer.alloc(0), { sequence: this.seq, last: true }))
  }

  close() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.close()
      } catch {
        // ignore
      }
    }
    this.closed = true
  }

  // 上游错误归一化
  mapError(err) {
    const msg = err?.message || '识别服务调用失败'
    if (/401|403|unauthor|forbidden|permission/i.test(msg)) {
      return { code: ASR_ERROR_CODE.AUTH, msg: 'ASR 鉴权失败或权限不足' }
    }
    if (/timeout|timed out/i.test(msg)) {
      return { code: ASR_ERROR_CODE.TIMEOUT, msg: '识别服务连接超时' }
    }
    return { code: ASR_ERROR_CODE.API, msg }
  }
}

export default VolcAsrRealtime
