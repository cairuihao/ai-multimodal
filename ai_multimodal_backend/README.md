# ai_multimodal_backend

AI 多模态后端服务，规划功能：用户管理、AI 聊天 / 写作 / 图像生成。

技术栈：Express + Prisma + MySQL，配套 cors / helmet / morgan / dotenv / bcryptjs / jsonwebtoken / multer / cookie-parser。

各依赖用途：

| 依赖 | 作用 |
| --- | --- |
| Express | Node.js Web 框架，负责路由注册、中间件装配与 HTTP 请求/响应处理 |
| Prisma | ORM，用 `schema.prisma` 定义数据模型，生成类型安全的数据库客户端并管理迁移 |
| MySQL | 关系型数据库，存储用户、会话、消息、图片任务等业务数据 |
| cors | 跨域中间件，允许前端（默认 `http://localhost:3000`）访问后端接口 |
| helmet | 安全中间件，自动设置防 XSS、点击劫持等安全相关的 HTTP 响应头 |
| morgan | HTTP 请求日志中间件，输出请求方法、路径、状态码与耗时 |
| dotenv | 读取 `.env` 文件并注入 `process.env`，用于管理端口、数据库连接、JWT 密钥等配置 |
| bcryptjs | 密码哈希与校验，注册时加密存储、登录时比对密码 |
| jsonwebtoken | 签发与校验 JWT，用于登录后的身份鉴权 |
| multer | 处理 `multipart/form-data`，接收用户上传的文件并落盘到 `uploads/` 目录 |
| cookie-parser | 解析请求 Cookie，鉴权中间件从 `req.cookies.ai_multimodal_token` 读取 httpOnly token |

> 当前已实现账号体系：注册、登录、`GET /api/v1/user/info`、头像上传，以及旧版 `GET /auth/user-info`；会话管理（创建 / 列表 / 详情 / 改名 / 删除）已实现；聊天、写作、图像生成待开发。

## 一、环境要求

| 依赖 | 版本要求 |
| --- | --- |
| Node.js | >= 20.19（推荐 22 LTS） |
| npm | >= 9 |
| MySQL | >= 8.0 |

## 二、操作步骤

### 1. 安装依赖（已完成）

```bash
cd ai_multimodal_backend
npm install
```

对应依赖：

```bash
# 运行时
npm install express cors helmet morgan dotenv bcryptjs jsonwebtoken multer cookie-parser @prisma/client
# 开发时
npm install -D prisma nodemon
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env`（已生成，含本地默认值），按实际 MySQL 账号修改：

```bash
cp .env.example .env
```

```properties
PORT=8080
# 本机 MySQL root 无密码；按实际账号修改
DATABASE_URL="mysql://root@localhost:3306/ai_multimodal"
JWT_SECRET="replace-with-your-own-secret"
JWT_EXPIRES_IN="7d"
CORS_ORIGIN="http://localhost:3000"
```

创建数据库（Prisma 不会自动建库）：

```sql
CREATE DATABASE ai_multimodal DEFAULT CHARACTER SET utf8mb4;
```

### 3. 初始化 Prisma（已完成）

当前使用 Prisma `6.12.0`（与 `npm audit` 的 0 漏洞锁版本一致），连接串仍写在 `prisma/schema.prisma` 的 `datasource.url`，值来自 `.env` 的 `DATABASE_URL`。

```bash
npx prisma init --datasource-provider mysql   # 生成 prisma/schema.prisma 与 .env
npx prisma generate                           # 生成 Prisma Client
```

`User` 模型已定义并完成首次迁移；修改模型后执行：

```bash
npx prisma migrate dev --name <变更说明>
```

### 4. 启动服务

```bash
npm run dev     # 开发模式（nodemon 热重载）
npm start       # 生产模式
```

健康检查：

```bash
curl http://localhost:8080/health
# {"status":"ok","timestamp":1795434420721}
```

### 5. 与前端联调

前端 `vite.config.js` 将 `/api` 代理到 `VITE_API_BASE_URL=http://localhost:8080`，且代理会移除 `/api` 前缀。

后端新接口统一挂载在 `/api/v1/...`（与 [openapi.json](./openapi.json) 的 `servers` 对齐），旧的 `GET /auth/user-info` 仍保留在 `/auth` 下。

> 注意：由于代理会剥掉 `/api`，前端请求 `/api/v1/auth/login` 实际会被转发为 `/v1/auth/login`。联调时需要把 rewrite 改成只去掉开头 `/api`、保留 `/v1`，或直接不重写路径。

## 三、目录结构

```text
ai_multimodal_backend/
├── prisma/
│   ├── schema.prisma          # 数据源与 6 张表模型（users / sessions / chat_data / prompt_type / my_prompt / notes）
│   └── migrations/            # 迁移记录（由 prisma migrate 生成）
├── src/
│   ├── config/
│   │   ├── env.js             # 读取并集中导出环境变量
│   │   └── prisma.js          # PrismaClient 单例
│   ├── controllers/
│   │   ├── ai.js              # 文本生成 / 语音识别 / 语音合成
│   │   ├── auth.js            # 注册 / 登录 / 刷新 Token / 登出
│   │   ├── chat.js            # 流式对话与收藏
│   │   ├── image.js           # AI 图像查询与收藏
│   │   ├── notes.js           # 笔记与 AI 辅助写作
│   │   ├── prompt.js          # 提示词分类与提示词
│   │   ├── session.js         # 会话管理
│   │   └── user.js            # 用户信息（含旧版 /auth/user-info）
│   ├── routes/
│   │   ├── ai.js              # /api/v1/ai
│   │   ├── api.js             # /api/v1/auth
│   │   ├── auth.js            # 旧版 /auth
│   │   ├── chat.js            # /api/v1/chat
│   │   ├── image.js           # /api/v1/image
│   │   ├── notes.js           # /api/v1/notes
│   │   ├── prompt.js          # /api/v1/prompt
│   │   ├── sessions.js        # /api/v1/sessions
│   │   └── user.js            # /api/v1/user
│   ├── services/
│   │   └── user.js            # 用户查询与字段裁剪
│   ├── middlewares/
│   │   └── auth.js            # JWT 鉴权（auth / requireAuth）
│   ├── validators/            # 参数校验规则（待补充）
│   ├── utils/
│   │   ├── jwt.js             # JWT 签发 / 校验
│   │   └── response.js        # 统一响应结构（新旧两套）
│   ├── app.js                 # Express 实例：中间件装配与路由挂载
│   └── server.js              # 启动入口：监听端口
├── uploads/                   # 本地文件存储（multer 落盘），已加入 .gitignore
├── logs/                      # morgan 访问日志（access.log）
├── openapi.json               # OpenAPI 3.0 接口文档
├── API接口设计文档.md         # 产品侧接口设计文档
├── .env                       # 本地环境变量（不提交）
├── .env.example               # 环境变量模板
├── .gitignore
├── package.json
└── README.md
```

各目录职责：

| 路径 | 用途 |
| --- | --- |
| `src/config` | 环境配置与数据库客户端，避免各处重复初始化 |
| `src/controllers` | 只做参数接收与响应输出，保持轻薄 |
| `src/routes` | 按业务域拆分（auth / sessions / chat / ai / image / notes / user / prompt） |
| `src/services` | 核心业务逻辑，便于单测与复用 |
| `src/middlewares` | `auth.js` 校验 JWT、`upload.js` 处理 multer、`errorHandler.js` 统一异常 |
| `src/validators` | 请求体 / 查询参数校验规则 |
| `src/utils` | JWT 签发校验、密码哈希、统一响应结构 |
| `uploads` | 图片生成结果、用户上传文件的本地目录 |
| `prisma` | Schema、迁移文件与生成产物 |

## 四、可用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | nodemon 启动，代码变更自动重启 |
| `npm start` | 生产模式启动 |
| `npm run prisma:generate` | 重新生成 Prisma Client |
| `npm run prisma:migrate` | 创建并应用迁移 |
| `npm run prisma:studio` | 打开 Prisma Studio 可视化数据 |

## 五、建议的后续开发顺序

1. `prisma/schema.prisma`：`users`、`sessions`、`chat_data`、`prompt_type`、`my_prompt`、`notes` 六张表已完成建模与首次迁移。
2. JWT 工具与鉴权中间件已完成；待补 `bcryptjs` 密码哈希工具。
3. `auth` 域已实现注册、登录（bcrypt 加密 + JWT 签发）、头像上传；退出、刷新 token 待实现。
4. `multer` 上传中间件与 `uploads` 静态访问对接。

## 六、后端架构设计

整体架构：Express 4（ESM）+ Prisma 6 + MySQL 的四层单体应用，依赖方向单向向下，不存在循环引用。账号体系与会话管理（`/api/v1/sessions`）已打通数据库，其余模块控制器仍返回占位响应 `{ "status": 1, "message": "接口待实现", "data": null }`。

路由挂载（与 `openapi.json` 的 `/api/v1` 前缀对齐）：

| 前缀 | 模块 |
| --- | --- |
| `/api/v1/auth` | 注册、登录、刷新 Token、登出 |
| `/api/v1/sessions` | 会话增删改查 |
| `/api/v1/chat` | 流式对话（快速/深度）、聊天记录收藏 |
| `/api/v1/ai` | 文本生成、语音识别、语音合成 |
| `/api/v1/image` | 图像生成、查询、收藏、删除 |
| `/api/v1/notes` | 笔记与 AI 辅助写作 |
| `/api/v1/user` | 用户信息与头像 |
| `/api/v1/prompt` | 提示词分类与提示词 |
| `/auth` | 旧版接口 `GET /auth/user-info`（前端仍在使用） |

### 1. 一次请求经过哪些文件

```text
前端 axios（withCredentials 自动携带 httpOnly Cookie，无需手动注入 token）
  → server.js             启动入口，监听端口
  → app.js                helmet / cors / morgan / body 解析 / 路由挂载
  → routes/auth.js        URL → 中间件 + 控制器
  → middlewares/auth.js   从 Cookie 或 Authorization 头取 token 校验，失败返回 401
  → controllers/user.js   取 req.user.id，组织响应
  → services/user.js      查询用户、裁剪字段
  → config/prisma.js      PrismaClient 单例
  → MySQL
  → utils/response.js     包装 { code, message, data } 返回前端
```

每一步在做什么：

| # | 文件 | 关键动作 | 说明 |
| --- | --- | --- | --- |
| 1 | 前端 `src/utils/request.js` | `get('/auth/user-info')` | axios 配置 `withCredentials`，浏览器自动携带 httpOnly Cookie，业务代码不用关心 token |
| 2 | `src/server.js` | `app.listen(env.port)` | 只负责启动与端口，不写业务逻辑 |
| 3 | `src/app.js` | 全局中间件 + `app.use('/auth', authRouter)` | 先做安全头、跨域、日志、body 解析，再进入路由 |
| 4 | `src/routes/auth.js` | `router.get('/user-info', auth, getUserInfo)` | 声明该 URL “先鉴权、再进控制器” |
| 5 | `src/middlewares/auth.js` | 取 Cookie/Authorization 中的 token → `verifyToken` → 挂 `req.user` | 校验失败直接 401，请求不会进入 controller |
| 6 | `src/controllers/user.js` | `getUserById(req.user.id)` → `ok(...)` | 只做编排与响应，不写查询细节 |
| 7 | `src/services/user.js` | `prisma.user.findUnique({ select })` | 业务查询与字段裁剪集中在此，避免返回 `password` |
| 8 | `src/config/prisma.js` | 复用 `PrismaClient` 单例 | 避免每次请求新建连接，防止热重载连接数暴涨 |
| 9 | `src/utils/response.js` | 输出 `{ code, message, data }` | 前端拦截器据此统一解包或报错 |

不同分支的走向：

- 正常：`5 → 6 → 7 → 8 → 9`，前端拦截器在 `code === 0` 时直接返回 `data`。
- 缺少或伪造 token：第 5 步直接返回 `401`，第 6–8 步不会执行。
- token 有效但用户已被删除：第 6 步返回 `404 用户不存在`。
- 数据库异常：controller 捕获后交给 `next(error)`，由 Express 默认错误处理；后续可补 `middlewares/errorHandler.js`。

### 2. 调用时序（含失败分支）

```mermaid
sequenceDiagram
    autonumber
    participant FE as 前端 axios
    participant APP as server.js / app.js
    participant R as routes/auth.js
    participant M as middlewares/auth.js
    participant C as controllers/user.js
    participant S as services/user.js
    participant P as config/prisma.js
    participant DB as MySQL User 表

    FE->>APP: GET /auth/user-info（Cookie: ai_multimodal_token=...）
    APP->>R: helmet / cors / morgan / json 后进入路由
    R->>M: 先执行 auth 中间件
    alt token 无效或缺失
        M-->>FE: 401 { code: 401, message }
    else token 有效
        M->>C: next()，req.user = token 载荷
        C->>S: getUserById(req.user.id)
        S->>P: prisma.user.findUnique（只 select 公开字段）
        P->>DB: SELECT ... FROM User WHERE id = ?
        DB-->>P: 用户记录
        P-->>S: user
        S-->>C: user
        C-->>FE: 200 { code: 0, message: "ok", data: user }
    end
```

> 图中编号与上表 `#` 一一对应；若阅读器不支持 Mermaid，直接看上面的文字链路即可，顺序一致。

### 3. 单个接口的文件查看流程（以 GET /auth/user-info 为例）

这是目前唯一打通数据库的真实接口，适合用来理解全流程。下表按请求实际经过的顺序排列，编号与 6.1 的 `#` 一致：

| # | 打开的文件 | 关键位置 | 这一步做什么 | 数据形态 |
| --- | --- | --- | --- | --- |
| 1 | 前端 `src/api/auth.js` → `src/utils/request.js` | `getUserInfo()` | 发起 `GET /auth/user-info`，axios `withCredentials` 自动携带 httpOnly Cookie | HTTP 请求 |
| 2 | `src/server.js` | L4 `app.listen(env.port)` | 进程启动并监听 8080（服务启动时执行一次，不是每个请求） | — |
| 3 | `src/app.js` | L16-40 全局中间件；L48 挂载 `/auth` | helmet / cors / morgan / json / urlencoded 依次执行，按前缀进入路由 | 解析后的 `req` |
| 4 | `src/routes/auth.js` | L7 `router.get('/user-info', auth, getUserInfo)` | 只做声明：先跑 `auth`，通过后再进 `getUserInfo` | 路由匹配结果 |
| 5 | `src/middlewares/auth.js` → `src/utils/jwt.js` | 取 Cookie/Authorization token → `jwt.verify` | 取 token → 验签 → 成功挂 `req.user` 并 `next()`；失败直接 401 结束 | `req.user = { user_id, username }` |
| 6 | `src/controllers/user.js` | L5-13 | 取 `req.user.id` 调 service，查不到返回 404，查到用 `ok()` 输出 | `user` 对象 |
| 7 | `src/services/user.js` | L4-14 | `prisma.user.findUnique`，`select` 只保留公开字段（不含 password） | 查询条件 + 字段白名单 |
| 8 | `src/config/prisma.js` | L4 | 复用全局 `PrismaClient` 单例执行查询 | SQL：`SELECT id, username, ... FROM User WHERE id = ?` |
| 9 | `src/utils/response.js` | L3 | 包装为 `{ code: 0, message: "ok", data: user }` 返回前端 | JSON 响应 |

失败时停在哪一步：

| 现象 | 停在哪 | 排查方向 |
| --- | --- | --- |
| 401 未提供有效的登录凭证 / 登录状态已失效 | 第 5 步 | 浏览器是否携带 `ai_multimodal_token` Cookie（或 `Authorization` 头）、`JWT_SECRET`、token 是否过期、CORS 是否开启 `credentials` |
| 404 用户不存在 | 第 6 步 | token 里的 `id` 在 `User` 表中是否还存在 |
| 200 但字段缺失 | 第 7 步 | `services/user.js` 的 `select` 白名单 |
| 500 / 连接错误 | 第 8 步 | `DATABASE_URL`、MySQL 是否启动，看 `logs/access.log` 与终端堆栈 |

文件之间的 import 关系（左边依赖右边）：

```text
src/server.js
└── src/app.js
    ├── src/config/env.js
    └── src/routes/auth.js
        ├── src/middlewares/auth.js
        │   ├── src/utils/jwt.js ── src/config/env.js
        │   └── src/utils/response.js
        └── src/controllers/user.js
            ├── src/services/user.js ── src/config/prisma.js
            └── src/utils/response.js
```

推荐的打开顺序（先建立整体印象，再逐层深入）：

1. `src/app.js` —— 全局中间件顺序、业务路由挂载点。
2. `src/routes/auth.js` —— 某个 URL 对应哪个中间件和 controller。
3. `src/middlewares/auth.js` —— 登录态如何校验、401 从哪里返回。
4. `src/controllers/user.js` —— 请求参数如何取出、响应如何组织。
5. `src/services/user.js` —— 业务查询与字段裁剪。
6. `src/config/prisma.js` —— 数据库客户端如何初始化。
7. `prisma/schema.prisma` —— 表结构与模型定义。
8. 附：`src/utils/*`、`src/config/env.js` —— 横切依赖，按需查看。

> `/api/v1` 下的新接口骨架与此相同，区别是 controller 目前直接返回 `failure(res, '接口待实现')`，还没有 service 与数据库调用；实现时按同样的文件顺序补齐即可。

一句话记忆：**app.js 找入口，routes 找出口，middleware 看拦截，controller 看编排，service 看业务，prisma 看数据。**

### 4. 分层职责

依赖方向自上而下是单向的，不存在循环引用。

| 文件 | 职责 | 直接依赖 |
| --- | --- | --- |
| `src/server.js` | 启动入口、监听 8080 | `app.js`、`config/env.js` |
| `src/app.js` | 装配全局中间件、挂载 `/auth` 与 `/api/v1/*` 各模块 | `config/env.js`、`routes/*.js` |
| `src/routes/auth.js` | URL 映射到中间件与控制器 | `middlewares/auth.js`、`controllers/user.js` |
| `src/middlewares/auth.js` | 解析并校验 token，拦截未登录 | `utils/jwt.js`、`utils/response.js` |
| `src/controllers/user.js` | 取 `req.user.id`、组织响应 | `services/user.js`、`utils/response.js` |
| `src/services/user.js` | 查询用户、裁剪字段 | `config/prisma.js` |
| `src/utils/jwt.js` | 签发 / 校验 JWT | `config/env.js`、`jsonwebtoken` |
| `src/utils/response.js` | 统一响应结构 | 无 |
| `src/config/env.js` | 集中读取环境变量 | `dotenv`、`.env` |
| `src/config/prisma.js` | PrismaClient 单例 | `@prisma/client` |
| `prisma/schema.prisma` | 定义 6 张表模型与数据源 | `DATABASE_URL` |
| `.env` | 端口、数据库、JWT 配置 | 无 |

### 5. 新增接口的固定步骤

1. `services/` 写业务逻辑与查询（只在这里碰 Prisma）。
2. `controllers/` 接收 `req`、调用 service、用 `utils/response.js` 输出。
3. `routes/` 注册路径；需要登录态的接口挂 `requireAuth`（旧接口仍用 `auth`）。
4. 若是新的业务前缀，在 `app.js` 挂载 router，例如 `app.use('/api/v1/chat', chatRouter)`。

约定与禁止项：

- 只有 `services`、`controllers`、`config/prisma` 涉及数据库；`middlewares` 只做校验，不查库。
- 不允许在 controller / service 里重复 `new PrismaClient()`，统一用 `config/prisma.js` 的单例。
- 响应格式只在 `utils/response.js` 里维护，避免各接口各写一套。

### 6. 设计原则

1. **单一职责**：controller 只做「取参数 + 编排 + 响应」，业务规则和查询集中在 service。
2. **依赖单向**：`server → app → routes → middlewares/controllers → services → config → prisma`，下层不反向 import 上层。
3. **统一出口**：所有响应由 `utils/response.js` 包装；新接口用 `{ status, message, data }`，旧接口 `GET /auth/user-info` 保留 `{ code, message, data }`。
4. **统一鉴权**：`middlewares/auth.js` 内共用一套 token 解析逻辑，`auth` 输出旧格式、`requireAuth` 输出新格式。
5. **配置集中**：环境变量统一经 `config/env.js` 导出，业务代码不直接读 `process.env`。
6. **连接复用**：`PrismaClient` 全局单例，避免热重载导致连接数暴涨。
7. **REST 语义**：资源用名词复数，GET 查 / POST 增 / PATCH 改 / DELETE 删；固定路径（`/collect`、`/types`）必须注册在 `/:param` 之前。
8. **字段风格**：对外字段与路径参数统一 snake_case（`session_id`、`chat_ids`），JS 内部变量用 camelCase。
9. **例外显式化**：SSE、WebSocket、音频流不套 JSON 结构，需在注释与 `openapi.json` 中单独声明。
10. **骨架期约定**：未实现的接口统一返回 `failure(res, '接口待实现')`，不返回伪造的成功数据。

### 7. 文件命名规范

| 类别 | 规范 | 示例 |
| --- | --- | --- |
| 目录 | 小写复数，按技术分层 | `routes/`、`controllers/`、`services/`、`middlewares/`、`validators/`、`utils/`、`config/` |
| 路由文件 | 一个业务域一个文件，复数命名 | `routes/sessions.js`、`routes/chat.js`、`routes/notes.js` |
| 控制器 / 服务文件 | 与路由域名一一对应，跨层同名 | `controllers/session.js` ↔ `services/session.js` |
| 导出方式 | 控制器具名导出处理函数，路由 `export default Router` | `export const login = ...`、`export default router` |
| 处理函数名 | 动词 + 资源 | `login`、`register`、`createSession`、`listSessions`、`renameSession`、`deleteImage` |
| 对外字段 | snake_case | `session_id`、`chat_ids`、`image_id`、`refresh_token` |
| 内部变量 | camelCase | `authRouter`、`publicFields`、`logStream` |
| 环境变量 | UPPER_SNAKE | `DATABASE_URL`、`JWT_SECRET`、`CORS_ORIGIN` |
| 文档 | README + 设计文档 + 机器可读规范 | `README.md`、`API接口设计文档.md`、`openapi.json` |

### 8. 当前架构缺口

- `validators/` 目录尚未落地，参数校验还没接入。
- 只有 `services/user.js`，其余业务域还没有 service 层。
- 缺 `middlewares/errorHandler.js` 与 `middlewares/upload.js`（multer）。
- 部分路由与设计文档不一致：文档为 `POST /prompt/batch`、`POST /prompt/update`、`DELETE /prompt/delete`，代码为 `POST /prompt`、`PATCH /prompt/:prompt_id`；笔记更新文档用 `POST`，代码是 `PATCH`。
- `openapi.json` 的 `servers` 是 `http://localhost:3000/api/v1`，本机服务实际监听 `8080`。

## 七、接口规范

### 1. 统一响应

新接口（`/api/v1` 下）：

```json
{ "status": 0, "message": "ok", "data": {} }
```

- `status`：`0` 成功、`1` 失败，失败时 `data` 为 `null`。
- 字段名是 `message` 而不是 `msg`，与 `openapi.json` 的 `BaseSuccess` 保持一致。
- HTTP 状态码默认 `200`，需要语义时显式传入（如 `401`、`404`）。

旧接口（仅 `GET /auth/user-info`）：

```json
{ "code": 0, "message": "ok", "data": {} }
```

- `code`：`0` 表示成功；失败时使用 HTTP 状态码（如 `401`、`404`）。
- 前端 `src/utils/request.js` 在 `code === 0` 时直接返回 `data`，否则弹出 `message`。
- `401` 会触发前端“登录已过期”提示并跳转登录页。

### 2. 鉴权方式

- 默认通过 httpOnly Cookie（`ai_multimodal_token`）由浏览器自动携带：前端 axios 需配 `withCredentials: true`，后端 CORS 需开启 `credentials: true` 且指定具体 origin；鉴权中间件同时兼容 `Authorization: Bearer <token>` 头，便于非浏览器客户端（如 Apifox）调试。
- token 由 `jsonwebtoken` 签发，密钥来自 `JWT_SECRET`，有效期来自 `JWT_EXPIRES_IN`。
- 校验逻辑在 `src/middlewares/auth.js`，通过后把 token 载荷挂到 `req.user`。

### 3. 旧版接口：GET /auth/user-info

```bash
# 方式一：httpOnly Cookie（浏览器自动携带；curl 用 -b 指定 cookie）
curl -b "ai_multimodal_token=<token>" http://localhost:8080/auth/user-info
# 方式二：Authorization 头（鉴权中间件兼容，便于调试）
curl -H "Authorization: Bearer <token>" http://localhost:8080/auth/user-info
```

成功响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "user_id": "cmx07vqv6000058tjrub44w4k",
    "username": "testuser",
    "email": "test@example.com",
    "role": "user",
    "avatar": null,
    "status": "active",
    "created_time": 1795858665626,
    "last_login_time": null,
    "login_count": 0
  }
}
```

失败场景：

| 场景 | HTTP | message |
| --- | --- | --- |
| 未携带 token | 401 | 未提供有效的登录凭证 |
| token 无效或过期 | 401 | 登录状态已失效，请重新登录 |
| 用户不存在 | 404 | 用户不存在 |
