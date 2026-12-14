# 01 登录注册与 JWT 认证

## 什么时候用

新项目需要一套完整的账号体系：注册、登录、密码加密、登录态保持、受保护接口鉴权。

---

## 📋 可直接复制的提示词

```text
请帮我实现一个【用户认证模块】，技术栈为【Node.js + Express + Prisma + MySQL】，要求如下：

一、数据库模型（Prisma）
- User 模型至少包含：id/userId（主键，字符串或自增）、username（唯一）、password、email（唯一、可空）、role、status（active/disabled）、avatar、createdTime、lastLoginTime、loginCount、deletedAt。
- 密码字段绝对不能明文存储。

二、注册接口 POST /api/v1/auth/register
1. 校验 username、email 唯一性，重复返回 409。
2. 密码用 bcrypt 哈希（cost 10~12）后再入库。
3. 注册成功后签发 JWT，并把用户对象返回。
4. 返回给前端的用户对象必须剔除 password 字段（写一个 toPublicUser 白名单函数，不要用展开运算符直接吐出整行）。

三、登录接口 POST /api/v1/auth/login
1. 支持用「用户名或邮箱」登录（一个字段 username 同时匹配 username 和 email）。
2. 先查用户 → 校验 status 为 active 且未软删除 → 再用 bcrypt 比对密码。
3. 密码错误统一返回「账号或密码错误」，不要泄露是账号不存在还是密码错。
4. 登录成功后更新 lastLoginTime 和 loginCount（increment +1）。

四、JWT 与登录态
1. JWT payload 只放 user_id、username、exp，绝不放大敏感信息（密码、密钥）。
2. 密钥 JWT_SECRET、有效期 JWT_EXPIRES_IN 从环境变量读取。
3. 登录/注册成功后，把 token 同时写入 HttpOnly Cookie（浏览器场景）和响应体（方便 Apifox/移动端用 Bearer）。
4. Cookie 选项：httpOnly:true、sameSite:'lax'、secure 仅生产环境开启、maxAge 与 JWT 有效期对齐。注意开发是 http，secure 必须为 false，否则浏览器拒收。

五、鉴权中间件 requireAuth
1. 取 token 顺序：优先读 Authorization: Bearer，没有再读 HttpOnly Cookie。
2. 验签失败/过期 → 返回 401「登录状态已失效，请重新登录」。
3. 验签成功后把 payload 挂到 req.user，后续业务一律用 req.user.user_id 作为用户身份，禁止信任前端传来的 userId。

六、配套接口
- POST /api/v1/auth/refresh-token：旧 token 有效时重新签发（注意说明这不是完整轮换机制）。
- POST /api/v1/auth/logout：清除 Cookie（过期态用户也能清除，接口不要加鉴权）。
- GET /api/v1/auth/user-info：读 req.user 返回当前用户信息。

七、工程要求
- 分层：routes（路由）→ controllers（收参/响应）→ services（业务逻辑）→ utils（jwt/password/cookie 工具）。
- 用统一的 ApiError 抛业务错误，全局 errorHandler 统一兜底。
- 密钥、有效期、CORS 来源全部走 .env，提供 .env.example，不提交真实密钥。

请先生成目录结构和核心代码，再说明每一步的设计原因和常见坑。
```

---

## 它会让 AI 做哪些事

- 建立 User 模型与 bcrypt 加盐哈希（不存明文）。
- 注册唯一性校验 + 登录双字段匹配 + 登录统计更新。
- JWT 签发 + HttpOnly Cookie 下发 + Bearer/Cookie 双通道读取。
- `requireAuth` 中间件验签并注入 `req.user`，建立"身份只信服务端"的边界。
- 统一错误处理与环境变量管理。

---

## 本项目落地参考

| 功能 | 文件 |
|---|---|
| 用户模型字段 | `prisma/schema.prisma` 的 `model User` |
| 注册/登录业务逻辑 | `src/services/auth.js` |
| 控制器（下发 Cookie） | `src/controllers/auth.js` |
| 路由 | `src/routes/api.js`（挂在 `/api/v1/auth`） |
| 鉴权中间件 | `src/middlewares/auth.js` 的 `requireAuth` |
| JWT 工具 | `src/utils/jwt.js` |
| 密码哈希 | `src/utils/password.js` |
| Cookie 统一管理 | `src/utils/cookie.js`（`COOKIE_NAME = 'ai_multimodal_token'`） |
| 环境变量 | `.env.example` 的 `JWT_SECRET`、`JWT_EXPIRES_IN` |

关键实现片段（本项目真实写法）：

```js
// services/auth.js —— 身份只信数据库查出的 user，返回对象走白名单
const toPublicUser = (user) => ({
  user_id: user.userId,
  username: user.username,
  email: user.email,
  role: user.role,
  status: user.status
  // 注意：绝不返回 password
})

// middlewares/auth.js —— Bearer 优先，兜底 Cookie，注入 req.user
export const requireAuth = (req, res, next) => {
  const token = readTokenFromRequest(req)
  if (!token) return failure(res, '未提供有效的登录凭证', 401)
  try {
    req.user = verifyToken(token)
    next()
  } catch {
    return failure(res, '登录状态已失效，请重新登录', 401)
  }
}
```

---

## 换项目时改哪里

- `COOKIE_NAME`：本项目是 `ai_multimodal_token`，新项目换成自己的名字。
- 主键类型：本项目 `userId` 是字符串；若用自增 `id`，所有 `user_id`/`req.user.user_id` 要同步改。
- 登录字段名：`username` 是否同时支持邮箱。
- `JWT_EXPIRES_IN`、`JWT_SECRET`、`CORS_ORIGIN`。
- 数据库：换 PostgreSQL 时 Prisma provider 与 `@db.*` 类型标注要调整。

---

## 验收清单

- [ ] 数据库里 password 是 bcrypt 哈希串，不是明文。
- [ ] 返回的用户对象里没有 password。
- [ ] 注册重复用户名返回 409。
- [ ] 用户名和邮箱都能登录，密码错误提示一致。
- [ ] 登录成功后 Cookie 里有 token，且 HttpOnly 为 true。
- [ ] 不带 token 访问受保护接口返回 401。
- [ ] 前端伪造 `userId` 字段无效，服务端只认 `req.user.user_id`。
- [ ] 退出登录能清除 Cookie，过期 token 也能退出。

---

## 面试提醒（生产级边界）

本项目这几处**尚未实现**，面试时主动说明，不要说成"已完成"：

- refresh-token 是"旧 token 有效就重签"，**不是完整轮换/撤销机制**。
- 退出只清浏览器 Cookie，**没有服务端 Token 黑名单**。
- 禁用用户后，旧 token 在过期前仍可能有效。
- 没有登录限流、验证码、邮箱验证、审计日志。
- `sameSite=lax` 不等于完整 CSRF 防护，生产还要 CSRF Token + Origin 校验。
