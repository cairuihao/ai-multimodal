import { failure } from '../utils/response.js'

// 说明：以下仅为接口骨架，不写业务逻辑，真正的实现放在 services 层。
// 所有字段统一 snake_case；除语音 / 流式接口外，响应为 { status, message, data }。

// POST /ai/text-query —— 同步文本生成
// 入参：session_id?, prompt, model?, history?
// 出参：reply, prompt_tokens, completion_tokens, total_tokens, message_id
export const textQuery = (req, res) => {
  // TODO: 组装上下文 → 调用大模型 → 落库聊天记录 → 返回回复与 token 用量
  return failure(res, '接口待实现')
}

// POST /ai/image-generate —— 生成 AI 图像
// 入参：session_id?, prompt, size?, style?
// 出参：generation_id, local_url, origin_url
export const imageGenerate = (req, res) => {
  // TODO: 调用图像模型 → 下载结果落盘 uploads/ → 记录本地 URL 与原始 URL
  return failure(res, '接口待实现')
}

// GET /ai/speech-recognition —— 建立 WebSocket 实时语音识别
// 入参（query）：session_id?, token（WS 无法带自定义头，token 走 query 或首帧）
// 出参：非 HTTP JSON，而是 WebSocket 双向消息流
export const speechRecognition = (req, res) => {
  // TODO: 在 server.js 用 server.on('upgrade') 接管该路径 → 校验 token → 转发音频帧到识别服务
  return failure(res, '该接口为 WebSocket 通道，请通过 ws 连接')
}

// POST /ai/speech-synthesis —— 文本转语音，返回 mp3 音频流
// 入参：text, voice?, speed?
// 出参：audio/mpeg 二进制流（不套 JSON 响应结构）
export const speechSynthesis = (req, res) => {
  // TODO: 调用 TTS → 设置 Content-Type: audio/mpeg → res.pipe 音频流
  return failure(res, '接口待实现')
}
