import 'dotenv/config'

export const env = {
  port: Number(process.env.PORT) || 8080,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  // 豆包模型（火山方舟）
  modelApiKey: process.env.MODEL_API_KEY,
  baseUrl: process.env.BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3',
  chatPath: process.env.CHAT || '/chat/completions',
  modelId: process.env.MODEL_ID || 'doubao-seed-2-1-lite-260915',
  // 豆包图片生成（方舟 Seedream）：与对话模型共用 BASE_URL / MODEL_API_KEY
  image: {
    modelId: process.env.IMAGE_MODEL_ID || 'doubao-seedream-5-5-261028',
    path: process.env.IMAGE_PATH || '/images/generations',
    timeout: Number(process.env.IMAGE_TIMEOUT) || 120000 // 出图较慢，默认 2 分钟
  },
  // 火山引擎实时语音识别（新版大模型 v3，按并发路数计费）。
  // 可选配置：未配置时不影响其他接口，ASR 网关会在建连前校验并返回"未开启"。
  volcAsr: {
    // 新版控制台：只需 API Key（请求头 X-Api-Key）+ Resource ID
    apiKey: process.env.VOLC_ASR_API_KEY || '',
    // 资源 ID：模型2.0 小时版 volc.seedasr.sauc.duration（已实测跑通）；并发版 *.concurrent 需账号有并发配额
    resourceId: process.env.VOLC_ASR_RESOURCE_ID || 'volc.seedasr.sauc.duration',
    // 实时识别大模型 WebSocket 接入地址（双向流式）
    wsUrl: process.env.VOLC_ASR_WS_URL || 'wss://openspeech.bytedance.com/api/v3/sauc/bigmodel',
    // 后端允许同时建立的上游识别路数上限 = 你购买的并发路数
    maxConcurrency: Number(process.env.VOLC_ASR_MAX_CONCURRENCY) || 2
  }
}
