# 03 AI 聊天 SSE 流式与打字机效果

## 什么时候用

新项目要接入大模型做对话，需要边生成边显示（打字机效果）、区分"思考过程"和"最终答案"、处理断连和错误、把对话存库。

---

## 📋 可直接复制的提示词

```text
请帮我实现一个【AI 聊天流式接口】，技术栈【Node.js + Express】，大模型用【OpenAI 兼容的 Chat Completions API（如豆包/DeepSeek/OpenAI）】，要求如下：

一、接口
- POST /api/v1/chat/quick-think  （快速模式：关闭思考，低延迟）
- POST /api/v1/chat/deep-think   （深度模式：开启思考，先出思维链再出答案）
- 两个入口共用同一套核心处理逻辑，只传一个 mode 参数区分。
- 注意：新版大模型常是"一个模型 ID + thinking 参数切换"，不是两个独立模型 ID。

二、SSE 协议
1. 响应头：Content-Type: text/event-stream; charset=utf-8、Cache-Control: no-cache、Connection: keep-alive，并加 X-Accel-Buffering: no 防止 Nginx 缓冲。
2. 先设置响应头再校验（因为错误也要用 SSE 帧返回，不能中途改状态码）。
3. 统一帧结构：
   - 正常帧：data: {"status":0,"data":{"content":"增量文字","type":"thinking"|"answer"}}\n\n
   - 完成帧：data: {"status":0,"data":{"status":"completed"}}\n\n
   - 错误帧：data: {"status":错误码,"msg":"错误说明"}\n\n
4. 每帧以 \n\n 结尾，这是 SSE 帧的分隔符。

三、后端调用链（顺序很重要）
1. setSseHeaders 建流
2. 参数校验（messages 必填且 role/content 合法、sessionId 必填）→ 失败发错误帧
3. 校验 sessionId 属于当前用户（防越权）
4. 按 mode 构建模型参数：
   - quick: thinking:{type:'disabled'}，用 max_tokens
   - deep:  thinking:{type:'enabled'}，用 max_completion_tokens
   - temperature 默认 0.7，instructions 注入为 system 消息
5. axios 以 responseType:'stream' 请求上游，用 node:readline 逐行解析
6. 解析 choices[0].delta：
   - delta.reasoning_content 有值 → 转 thinking 帧，同时累加 thinkText
   - delta.content 有值 → 转 answer 帧，同时累加 answer
   - 两个用独立 if，不要 else if（字段不保证互斥）
7. 发完成帧并 res.end()
8. 异步落库（用户提问 + AI 回答 + 思维链 + model + responseId），落库失败只记日志，不影响已推送内容

四、错误处理
- 错误码：1 参数错误、2 模型服务/网络异常、3 密钥无效或权限不足、4 超时。
- 上游返回 chunk.error 要 throw 出来并映射错误码。
- ECONNABORTED → 超时码；401/403 → 鉴权码；其余 → 服务异常码。
- 业务校验错误（如会话不归属）用 bizCode 标记，避免被错误映射成模型服务异常。

五、前端消费（Vue3 示例）
1. 用 fetch + ReadableStream 读取（因为要 POST + 请求体 + Cookie，EventSource 只能 GET，不合适）。
2. 用 TextDecoder 解码，维护 buffer，按 \n\n 拆完整帧，剩余半帧留到下次拼接。
3. 遇到 "data:" 开头的行，JSON.parse 后按 type 分别更新 thinkingText 和 answerText。
4. 提供 AbortController 支持"停止生成"（说明：这只取消前端请求，服务端取消上游是另一个话题）。
5. 打字机效果：内容到达即追加渲染即可（模型是流式增量返回的，天然就是打字机，不要用 setInterval 逐字播放）。
6. 频繁更新可用 requestAnimationFrame 合并渲染，Markdown 渲染做缓存。

六、安全
- 用户身份只取 req.user.user_id，不接受前端传的 userId。
- 密钥只在服务端环境变量，前端只请求自己的后端。

请先给后端工具类和控制器，再给前端流式消费代码，并解释半帧处理和双通道错误的原因。
```

---

## 它会让 AI 做哪些事

- 建 SSE 工具类（建流/发帧/错误帧/完成帧/错误映射）。
- 两个模式入口共用一套核心逻辑，`thinking` 参数切换。
- axios stream + readline 解析上游，思维链/答案分流。
- 落库与错误分层，前端 fetch + buffer 半帧处理 + AbortController。

---

## 本项目落地参考

| 功能 | 文件 |
|---|---|
| SSE 工具类（发帧/解析/错误映射） | `src/utils/modelApi.js` |
| 双模式核心逻辑 | `src/controllers/chat.js` 的 `handleChatStream` |
| 路由 | `src/routes/chat.js` |
| 前端流式消费 | `my-vue-project/src/api/chat.js` |
| 渲染与打字机 | `my-vue-project/src/stores/chat.js`、`components/chat/MarkdownContent.vue` |
| 环境变量 | `.env.example`：`MODEL_API_KEY`、`BASE_URL`、`MODEL_ID` |

关键实现片段（本项目真实写法）：

```js
// utils/modelApi.js —— 建流与发帧
static setSseHeaders(res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()
}
static sseSend(res, data) {
  res.write(`data: ${JSON.stringify({ status: 0, data })}\n\n`)
}
static sseError(res, code, msg) {
  res.write(`data: ${JSON.stringify({ status: code, msg })}\n\n`)
  res.end()
}

// 分流：两个独立 if，思维链和答案分别推
if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
  thinkText += delta.reasoning_content
  ModelApi.sseSend(res, { content: delta.reasoning_content, type: 'thinking' })
}
if (typeof delta.content === 'string' && delta.content) {
  answer += delta.content
  ModelApi.sseSend(res, { content: delta.content, type: 'answer' })
}
```

```js
// 前端 —— 半帧处理核心
buffer += decoder.decode(value, { stream: true })
const frames = buffer.split('\n\n')
buffer = frames.pop() || ''   // 剩余不完整部分留到下次，不能丢也不能解析
for (const frame of frames) { /* 解析 data: 行 */ }
```

---

## 换项目时改哪里

- 模型地址/密钥/ID：`BASE_URL`、`MODEL_API_KEY`、`MODEL_ID`、`chatPath`（本项目 `/chat/completions`）。
- 帧结构字段名：`thinking`/`answer`、`reasoning_content`/`content` 按你的模型协议改。
- 输出长度字段：有的模型是 `max_tokens`，有的是 `max_completion_tokens`，按文档对齐。
- 错误码语义按你的 API 规范统一。

---

## 验收清单

- [ ] 快速模式几乎立刻出字，深度模式先出思维链再出答案。
- [ ] 网络返回半帧/多帧时，前端不丢字不重复（压测：故意切碎 chunk）。
- [ ] 中文不会乱码（TextDecoder stream:true + 半字符缓存）。
- [ ] 上游报错/超时/密钥无效能收到对应错误码的 SSE 帧。
- [ ] 停止生成前端不再追加内容。
- [ ] 对话完整落库（提问、回答、思维链、model、responseId）。
- [ ] 换 sessionId 越权访问被拒绝。

---

## 面试提醒（生产级边界）

- **打字机效果的真相**：不是前端定时器逐字播放，而是模型流式增量返回、到达即渲染。
- 当前"停止生成"只做了**前端 AbortController 取消**，服务端取消上游请求尚未实现。
- SSE 是单向推送；若需要客户端边说边传（如语音）要考虑 WebSocket。
- 没有背压控制、没有生产级压测数据，面试不要编造并发量。
