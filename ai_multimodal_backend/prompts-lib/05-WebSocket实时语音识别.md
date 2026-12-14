# 05 WebSocket 实时语音识别

## 什么时候用

新项目要做"边说边出字"的语音转文字（语音输入、实时字幕），对接火山/百度等流式 ASR，需要 WebSocket 双向流、握手鉴权、临时/定稿结果分流。

---

## 📋 可直接复制的提示词

```text
请帮我实现一个【实时语音识别（ASR）模块】，技术栈【Node.js + Express + ws】，上游用【火山引擎新版大模型流式语音识别 v3（双向流式 WebSocket）】，要求如下：

一、整体链路
浏览器录音 → PCM 音频通过 WebSocket 推给自己的后端 → 后端转接火山 ASR → 识别结果实时回推浏览器。

二、后端 WebSocket 网关（noServer 模式）
1. 用 WebSocketServer({ noServer: true })，在 HTTP server 的 upgrade 事件里按路径（/api/v1/asr/realtime）分发。
2. 握手鉴权（关键坑）：
   - upgrade 请求不经过 Express 中间件，不能用 req.cookies，必须手动解析原始 Cookie 头。
   - 鉴权规则要和 HTTP 接口一致：优先 Authorization Bearer，兜底 HttpOnly Cookie，Cookie 名与项目统一。
   - JWT payload 读 user_id（不是 id），验签失败直接拒绝握手（401）。
3. 握手成功后回 {type:'ready'}，前端收到才开始发音频。

三、音频上行
1. 前端按固定帧长（如 20ms）切 PCM，base64 后逐帧发送。
2. 后端维护到火山的双向流，把音频帧转成上游协议要求的数据帧（注意头部、序列号、版本号）。
3. 结束时发末帧，通知上游"说完了"。

四、识别结果下行（关键坑：定稿去重）
1. 上游以 result_type:'full' 返回时，每帧都带完整分句列表，已定稿句子会重复出现。
2. 后端只把"新定稿"的句子下发一次：用 finalizedUtteranceKeys（Set）按分句稳定标识去重：
   - 有时间戳：key = start_time:end_time:text
   - 无时间戳：key = text:text
3. 临时结果 partial 仍实时下发（用于"正在说的字"），定稿 final 只下发一次（用于写入结果）。
4. 两类结果用 type 区分：partial / final，前端分别渲染。

五、并发与资源
1. 限制后端到上游的最大并发路数（= 购买的并发配额），超出排队或拒绝。
2. 连接关闭时要关闭上游流、清理定时器、释放并发槽位，避免泄漏。

六、前端配合
1. 用 AudioContext + ScriptProcessor/AudioWorklet 采集 PCM（16k、单声道、16bit）。
2. WebSocket 带 Cookie 连接（同域自动带，跨域要 withCredentials）。
3. 收到 partial 更新临时文本，收到 final 追加到结果区。
4. 提供开始/停止按钮，停止时发末帧并关闭。

七、安全
- 密钥只在服务端；握手必须鉴权；不要把上游 Key 下发前端。

请先给 WebSocket 网关（含握手鉴权），再给定稿去重逻辑和前端采集代码，并解释为什么 full 模式会重复、为什么 upgrade 要手动解析 Cookie。
```

---

## 它会让 AI 做哪些事

- noServer 网关 + upgrade 分发 + 握手鉴权（手动解析 Cookie）。
- 音频帧转上游协议 + 双向流转发 + 并发控制。
- `finalizedUtteranceKeys` 定稿去重，partial/final 分流。
- 前端 PCM 采集 + WebSocket 连接 + 结果渲染。

---

## 本项目落地参考

| 功能 | 文件 |
|---|---|
| WebSocket 网关 + 握手鉴权 | `src/ws/asrGateway.js` |
| ASR 会话管理 | `src/services/asrRealtime.js` |
| 火山协议封装 | `src/utils/volcAsrRealtime.js`、`src/utils/asrProtocol.js` |
| 前端连接 | `my-vue-project/src/api/asr.js` |
| 前端录音 | `my-vue-project/src/utils/pcmRecorder.js` |
| 前端组件 | `my-vue-project/src/components/note/VoiceTranscribe.vue` |
| 环境变量 | `.env.example`：`VOLC_ASR_API_KEY`、`VOLC_ASR_RESOURCE_ID`、`VOLC_ASR_MAX_CONCURRENCY` |

关键实现片段（本项目真实写法）：

```js
// ws/asrGateway.js —— upgrade 不经过 cookie-parser，手动解析原始 Cookie 头
const getAccessToken = (req) => {
  const raw = req.headers.cookie || ''
  for (const part of raw.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === COOKIE_NAME) return decodeURIComponent(rest.join('='))
  }
  return readTokenFromRequest(req) // 兜底 Bearer
}
const payload = verifyToken(token)
const uid = String(payload?.user_id ?? 'anon') // 读 user_id，不是 id
```

```js
// utils/volcAsrRealtime.js —— 定稿去重：full 模式已定稿句子会重复返回
const hasTiming = Number.isFinite(u.start_time) && Number.isFinite(u.end_time)
const key = hasTiming ? `${u.start_time}:${u.end_time}:${u.text}` : `text:${u.text}`
if (this.finalizedUtteranceKeys.has(key)) continue
this.finalizedUtteranceKeys.add(key)
this.onFinal?.(u.text)
```

---

## 换项目时改哪里

- ASR 厂商：火山 → 百度/讯飞时，协议帧、Resource ID、鉴权头全改。
- 认证 Cookie 名与 JWT 字段：和你的 HTTP 接口保持一致。
- 音频参数：采样率、声道、位深按上游要求。
- 并发数 = 你的配额。

---

## 验收清单

- [ ] 已登录用户 WebSocket 握手成功，收到 ready。
- [ ] 未登录/过期 token 握手被拒。
- [ ] 说话时 partial 实时更新，final 每句只插入一次（重点验证重复问题）。
- [ ] 相同文本在不同时间段出现不会被误去重（靠时间戳区分）。
- [ ] 停止/断线时上游流和并发槽位被释放。
- [ ] 超过并发配额时有拒绝/排队策略。

---

## 面试提醒（踩坑复盘，含金量高）

这是本项目真实踩过的两个坑，讲出来很加分：

1. **握手 401**：原代码读了错误 Cookie 名（`access_token`）和错误 JWT 字段（`id`），且 upgrade 不经 cookie-parser。 → 统一认证工具 + 手动解析原始 Cookie 头。
2. **识别结果重复渲染**：`result_type=full` 会把已定稿句子反复返回，每帧都触发 `onFinal` 导致重复插入。 → 用 `finalizedUtteranceKeys` 按稳定标识去重。
3. **Vite 代理坑**：代理 rewrite 误删 `/api` 前缀，导致后端 404；WebSocket 也要走正确代理路径。
