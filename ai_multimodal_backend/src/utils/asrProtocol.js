import zlib from 'node:zlib'

// ---------------------------------------------------------------------------
// 火山引擎 实时语音识别（新版大模型 v3 / sauc）WebSocket 二进制协议编解码
//
// 报文结构（大端）：
//   Header(4B) [+ event(4B)] [+ sequence(4B)] [+ errorCode(4B)] payloadSize(4B) payload
//   - byte0: (version << 4) | headerSize（headerSize 单位为 4 字节，固定为 1）
//   - byte1: (messageType << 4) | flags
//   - byte2: (serialization << 4) | compression
//   - byte3: reserved(0)
//
// 注意：v3 引入了 event（事件）机制，不同事件帧在 header 之后可能附带
// event / sessionId / connectId 等字段。本模块实现通用骨架，事件相关字段的
// 精确布局请务必对照火山《实时语音识别 WebSocket 协议》最新文档核对后再上线。
// ---------------------------------------------------------------------------

export const PROTOCOL_VERSION = 0b0001
export const HEADER_SIZE_WORDS = 0b0001 // 4 字节头

// 消息类型
export const MSG = {
  CLIENT_FULL_REQUEST: 0b0001, // 客户端完整请求（首帧，JSON 配置）
  CLIENT_AUDIO_ONLY: 0b0010, // 客户端音频帧（PCM 原始字节）
  SERVER_FULL_RESPONSE: 0b1001, // 服务端完整响应（识别结果）
  SERVER_ACK: 0b1011, // 服务端确认
  SERVER_ERROR: 0b1111 // 服务端错误
}

// message type specific flags
export const FLAGS = {
  NO_SEQUENCE: 0b0000,
  POS_SEQUENCE: 0b0001, // 携带正序号
  NEG_SEQUENCE: 0b0011, // 携带负序号（表示末包）
  WITH_EVENT: 0b0100 // 携带事件号（v3）
}

// 序列化方式
export const SERIAL = { NONE: 0b0000, JSON: 0b0001 }
// 压缩方式
export const COMPRESS = { NONE: 0b0000, GZIP: 0b0001 }

// 构造 4 字节头
const buildHeader = (msgType, flags, serial, compress) => {
  const header = Buffer.alloc(4)
  header[0] = (PROTOCOL_VERSION << 4) | HEADER_SIZE_WORDS
  header[1] = (msgType << 4) | flags
  header[2] = (serial << 4) | compress
  header[3] = 0
  return header
}

const writeInt32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeInt32BE(n, 0)
  return b
}

const writeUInt32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n >>> 0, 0)
  return b
}

const maybeGzip = (buf, useGzip) => (useGzip ? zlib.gzipSync(buf) : buf)

/**
 * 编码首帧：完整客户端请求（JSON 配置）
 * 文档格式：Header(4B) + PayloadSize(4B) + Payload，**不携带 sequence**，flags=0000。
 * @param {object} payloadObj 配置对象（user / audio / request）
 * @param {object} opts { gzip = true }
 */
export const encodeFullClientRequest = (payloadObj, { gzip = true } = {}) => {
  const json = Buffer.from(JSON.stringify(payloadObj), 'utf8')
  const payload = maybeGzip(json, gzip)
  const header = buildHeader(
    MSG.CLIENT_FULL_REQUEST,
    FLAGS.NO_SEQUENCE,
    SERIAL.JSON,
    gzip ? COMPRESS.GZIP : COMPRESS.NONE
  )
  return Buffer.concat([header, writeUInt32(payload.length), payload])
}

/**
 * 编码音频帧：仅音频数据（PCM 原始字节）
 * @param {Buffer} pcm PCM 音频字节
 * @param {object} opts { sequence, last = false, gzip = true }
 *   last=true 时使用负序号标记末包，通知服务端音频结束
 */
export const encodeAudioOnly = (pcm, { sequence, last = false, gzip = true } = {}) => {
  const payload = maybeGzip(pcm, gzip)
  const header = buildHeader(
    MSG.CLIENT_AUDIO_ONLY,
    last ? FLAGS.NEG_SEQUENCE : FLAGS.POS_SEQUENCE,
    SERIAL.NONE,
    gzip ? COMPRESS.GZIP : COMPRESS.NONE
  )
  const seq = last ? -Math.abs(sequence) : sequence
  return Buffer.concat([header, writeInt32(seq), writeUInt32(payload.length), payload])
}

/**
 * 解码服务端下行报文
 * 解析失败时抛出错误，由上层捕获并记录原始报文用于排查。
 * @returns {{ msgType:number, flags:number, sequence:number|null,
 *             errorCode:number|null, data:object|null, text:string|null, raw:Buffer }}
 */
export const decodeServerMessage = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 8) {
    throw new Error('报文长度不足')
  }
  const headerWords = buf[0] & 0x0f
  const headerSize = headerWords * 4
  const msgType = buf[1] >> 4
  const flags = buf[1] & 0x0f
  const serial = buf[2] >> 4
  const compress = buf[2] & 0x0f

  let offset = headerSize
  let sequence = null
  let errorCode = null

  // 事件号（v3）：先跳过 4 字节 event，具体值含义以文档为准
  if (flags & FLAGS.WITH_EVENT) {
    offset += 4
  }
  // 序号：正/负序号帧均携带 4 字节 sequence
  if ((flags & FLAGS.POS_SEQUENCE) === FLAGS.POS_SEQUENCE) {
    sequence = buf.readInt32BE(offset)
    offset += 4
  }
  // 错误帧：4 字节错误码
  if (msgType === MSG.SERVER_ERROR) {
    errorCode = buf.readInt32BE(offset)
    offset += 4
  }

  const payloadSize = buf.readUInt32BE(offset)
  offset += 4
  let payload = buf.subarray(offset, offset + payloadSize)

  if (compress === COMPRESS.GZIP && payload.length) {
    payload = zlib.gunzipSync(payload)
  }

  let data = null
  if (serial === SERIAL.JSON && payload.length) {
    data = JSON.parse(payload.toString('utf8'))
  }

  return {
    msgType,
    flags,
    sequence,
    errorCode,
    data,
    text: data?.result?.text ?? null,
    raw: buf
  }
}
