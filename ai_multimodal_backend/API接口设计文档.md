# 多模态 AI 项目 API 接口设计文档

## 概述

本文档描述了多模态 AI 项目的完整 API 接口设计，遵循 RESTful 设计原则，使用统一的响应格式。

## API 版本管理

-   **当前版本**: v1
-   **基础路径**: `http://localhost:3000/api/v1`
-   **版本策略**: 所有 API 接口统一使用 `/api/v1` 前缀，便于后续版本管理和向后兼容

## 响应格式规范

所有 API 响应统一使用以下格式：

```json
{
    "status": 0, // 业务状态码，0表示成功，1表示失败
    "message": "操作成功", // 操作结果描述
    "data": {} // 具体数据，失败时为null
}
```

### 响应格式说明

-   **status**: 业务状态码
    -   `0`: 操作成功
    -   `1`: 操作失败（业务逻辑错误、参数验证失败等）
-   **message**: 操作结果描述信息，成功时显示友好提示，失败时显示具体错误原因
-   **data**: 响应数据，成功时包含具体业务数据，失败时为 `null`

### 控制器调用方式

所有控制器统一使用 `res.cc()` 方法处理响应：

```javascript
// 成功响应
res.cc(0, '操作成功', data)

// 失败响应
res.cc(1, '操作失败原因')
```

### 错误处理规范

-   所有控制器统一使用 `res.cc()` 方法处理响应
-   错误响应包含详细的错误日志记录（`console.error()`）
-   参数验证失败时返回具体的验证错误信息
-   业务逻辑错误时返回友好的用户提示信息

## 接口列表

### 1. 认证模块 (/auth)

#### 1.1 用户注册

-   **路径**: `POST /auth/register`
-   **功能**: 新用户创建账号，支持同时上传头像
-   **Content-Type**: `multipart/form-data`
-   **请求体**:

    ```form-data
    username: "张三abc123" (必填)
    password: "Password123" (必填)
    avatar: [文件] (可选，支持JPG/PNG/GIF，最大2MB)
    ```

-   **验证规则**:

    -   `username`: 2-20 位字符，可包含中文、字母和数字
    -   `password`: 6-30 位字符，必须包含大小写字母和数字
    -   `avatar`: 支持 JPG、PNG、GIF 格式的文件，最大 2MB

-   **响应**: 通过 `Set-Cookie` 下发 httpOnly 认证 Cookie（`ai_multimodal_token`），并返回脱敏用户信息；token 不在响应体中返回
    ```json
    {
        "status": 0,
        "message": "注册成功",
        "data": {
            "user": {
                "id": 1,
                "user_id": "cmft4vau90000bv2cd3pddro0",
                "username": "testuser",
                "avatar": "http://localhost:3000/uploads/avatars/avatar_xxx.png",
                "role": "USER",
                "status": "active",
                "created_at": "2025-09-21T03:24:03.105Z"
            }
        }
    }
    ```
    -   响应头：`Set-Cookie: ai_multimodal_token=<jwt>; HttpOnly; SameSite=Lax; Path=/; Max-Age=<有效期秒>`

#### 1.2 用户登录

-   **路径**: `POST /auth/login`
-   **功能**: 用户名密码登录，通过 httpOnly Cookie 下发 token 并返回用户信息，支持登录时更新头像
-   **Content-Type**: `multipart/form-data`
-   **请求体**:

    ```form-data
    username: "张三abc123" (必填)
    password: "Password123" (必填)
    avatar: [文件] (可选，支持JPG/PNG/GIF，最大2MB，会替换旧头像)
    ```

-   **验证规则**:

    -   `username`: 2-20 位字符，可包含中文、字母和数字
    -   `password`: 6-30 位字符

-   **响应**: 通过 `Set-Cookie` 下发 httpOnly 认证 Cookie（`ai_multimodal_token`），并返回脱敏用户信息；token 不在响应体中返回
    ```json
    {
        "status": 0,
        "message": "登录成功",
        "data": {
            "user": {
                "id": 1,
                "user_id": "cmft4vau90000bv2cd3pddro0",
                "username": "testuser",
                "avatar": "http://localhost:3000/uploads/avatars/avatar_xxx.jpg",
                "role": "USER",
                "status": "active",
                "login_count": 2,
                "last_login_time": 1758425043104,
                "created_at": "2025-09-21T03:24:03.105Z"
            }
        }
    }
    ```
    -   响应头：`Set-Cookie: ai_multimodal_token=<jwt>; HttpOnly; SameSite=Lax; Path=/; Max-Age=<有效期秒>`

#### 1.3 Token 续签

-   **路径**: `POST /auth/refresh-token`
-   **认证**: 需要当前登录态（httpOnly Cookie 自动携带，或 `Authorization: Bearer <token>` 头）
-   **功能**: 校验当前 token 有效后签发新 token，通过 `Set-Cookie` 写回 Cookie；无需请求体，token 不在响应体中返回
-   **响应**:
    ```json
    {
        "status": 0,
        "message": "Token刷新成功",
        "data": null
    }
    ```
    -   响应头：`Set-Cookie: ai_multimodal_token=<jwt>; HttpOnly; SameSite=Lax; Path=/; Max-Age=<有效期秒>`
-   **失败**: token 缺失或已过期 → 401 `登录状态已失效，请重新登录`

#### 1.4 用户登出

-   **路径**: `POST /auth/logout`
-   **功能**: 清除 httpOnly 认证 Cookie（`ai_multimodal_token`）；无需登录态，token 已过期的用户也可调用以清理本地 Cookie
-   **响应**: 登出成功确认（响应头 `Set-Cookie` 将 Cookie 过期时间设为过去，完成清除）
    ```json
    {
        "status": 0,
        "message": "登出成功",
        "data": null
    }
    ```

### 2. 会话管理模块 (/sessions)

#### 2.1 创建会话

-   **路径**: `POST /sessions`
-   **功能**: 创建聊天/图像/笔记会话
-   **请求体**:
    ```json
    {
        "name": "会话名称",
        "type": "CHAT" // CHAT, IMAGE, NOTE
    }
    ```
-   **响应**: 返回会话信息
    ```json
    {
        "status": 0,
        "message": "会话创建成功",
        "data": {
            "session_id": "sess_1703123456789_abc123def",
            "name": "会话名称",
            "type": "CHAT",
            "create_time": 1703123456789,
            "created_at": "2025-01-21T10:30:00.000Z"
        }
    }
    ```

#### 2.2 更新会话名

-   **路径**: `PATCH /sessions/{session_id}`
-   **功能**: 修改指定会话名称
-   **请求体**:
    ```json
    {
        "name": "新会话名称"
    }
    ```
-   **响应**: 返回更新后的会话信息
    ```json
    {
        "status": 0,
        "message": "会话更新成功",
        "data": {
            "session_id": "cmft4vau90000bv2cd3pddro1",
            "name": "新会话名称",
            "type": "CHAT",
            "model": "doubao-seed-1-6-flash",
            "create_time": 1703123456789,
            "created_at": "2025-01-21T10:30:00.000Z"
        }
    }
    ```

#### 2.3 会话列表

-   **路径**: `GET /sessions`
-   **功能**: 查询当前用户会话，支持类型筛选
-   **查询参数**:
    -   `type`: 会话类型筛选 (可选)
    -   `page`: 页码 (默认 1)
    -   `limit`: 每页数量 (默认 20)
-   **响应**: 返回会话列表和分页信息
    ```json
    {
        "status": 0,
        "message": "获取会话列表成功",
        "data": {
            "sessions": [
                {
                    "session_id": "cmft4vau90000bv2cd3pddro1",
                    "name": "会话名称",
                    "type": "CHAT", // CHAT, IMAGE, NOTE
                    "create_time": 1703123456789,
                    "created_at": "2025-01-21T10:30:00.000Z",
                    "message_count": 5,
                    "note_count": 0
                }
            ],
            "pagination": {
                "page": 1,
                "limit": 20,
                "total": 1,
                "total_pages": 1
            }
        }
    }
    ```

#### 2.4 获取会话详情

-   **路径**: `GET /sessions/{session_id}`
-   **功能**: 获取指定会话的详细信息和聊天记录（支持 asc/desc 分页，desc 用于先取「最新一页」再向上加载历史）
-   **路径参数**:
    -   `session_id`: 会话 ID
-   **查询参数**:
    -   `page`: 页码 (默认 1)
    -   `limit`: 每页数量 (默认 50，按聊天记录计)
    -   `order`: 排序方向，`asc` 时间正序（默认）/ `desc` 时间倒序（第 1 页为最新一页）
-   **响应**: 返回聊天记录信息
    ```json
    {
        "status": 0,
        "message": "获取会话详情成功",
        "data": {
            "session": {
                "session_id": "cmft4vau90000bv2cd3pddro1",
                "name": "会话名称",
                "type": "CHAT",
                "model": "doubao-seed-1-6-flash",
                "create_time": 1703123456789,
                "created_at": "2025-01-21T10:30:00.000Z"
            },
            "chat_records": [
                {
                    "id": 1,
                    "request_text": "请解释什么是区块链",
                    "response_text": "区块链是一种分布式账本技术...",
                    "think_text": null,
                    "model": "doubao-seed-1-6-flash",
                    "response_id": "resp_123456789",
                    "is_collect": 0,
                    "collection_time": null,
                    "create_time": 1703123456789,
                    "created_at": "2025-01-21T10:30:00.000Z"
                }
            ],
            "pagination": {
                "page": 1,
                "limit": 50,
                "total": 1,
                "total_pages": 1,
                "has_next": false,
                "has_prev": false
            }
        }
    }
    ```

#### 2.5 删除会话

-   **路径**: `DELETE /sessions/{session_id}`
-   **功能**: 删除会话，并同时删除该会话下的全部聊天记录（同一事务内完成，不可只删会话）
-   **响应**: 删除成功确认
    ```json
    {
        "status": 0,
        "message": "会话删除成功",
        "data": {
            "session_id": "sess_1703123456789_abc123def",
            "deleted_at": "2025-01-21T12:30:56.789Z"
        }
    }
    ```

### 3. 聊天记录模块 (/chat)

> **注意**: 聊天记录的创建和获取已整合到会话管理模块——对话接口会自动落库，获取聊天记录请使用 `GET /sessions/{session_id}`；不再提供独立的 `POST /chat` 与 `GET /chat` 接口。

#### 3.1 快速思考模型

-   **路径**: `POST /chat/quick-think`
-   **功能**: 调用快速思考模型进行 AI 对话，支持流式响应
-   **认证**: 需要 JWT Token 认证
-   **请求体**:
    ```json
    {
        "messages": [
            {
                "role": "user",
                "content": "请解释什么是区块链"
            }
        ],
        "temperature": 0.6,
        "max_tokens": 500,
        "userId": "user123456"
    }
    ```
-   **请求参数说明**:
    | 参数名 | 类型 | 是否必填 | 默认值 | 说明 |
    | ----------- | ------- | -------- | ------ | ------------------------------------------- |
    | messages | Array | 是 | - | 对话历史数组，每个元素包含`role`和`content` |
    | temperature | Float | 否 | 0.7 | 0-2 之间，控制输出随机性，值越高越随机 |
    | max_tokens | Integer | 否 | 1000 | 最大生成 token 数，范围 1-4096 |
    | userId | String | 否 | - | 用户 ID，用于关联聊天记录 |

-   **响应格式**: 采用 SSE（Server-Sent Events）流式响应

    ```
    data: {"status":0,"data":{"content":"区块链是一种分布式","type":"answer"}}

    data: {"status":0,"data":{"content":"账本技术，它具有去中心化、","type":"answer"}}

    data: {"status":0,"data":{"content":"不可篡改等特性","type":"answer"}}

    data: {"status":0,"data":{"status":"completed"}}
    ```

-   **错误响应**:

    ```
    data: {"status":1,"msg":"缺少必需参数：messages"}
    ```

-   **错误码说明**:
    | 错误码 | 描述 | 可能原因 |
    | ------ | ------------ | ---------------------------- |
    | 1 | 参数错误 | 缺少必填参数或参数格式不正确 |
    | 2 | API 调用失败 | 豆包 API 服务异常或网络问题 |
    | 3 | 权限错误 | API 密钥无效或权限不足 |
    | 4 | 超时错误 | 请求超过 30 秒未完成 |

#### 3.2 深度思考模型

-   **路径**: `POST /chat/deep-think`
-   **功能**: 调用深度思考模型进行复杂推理，先展示思维链，再返回最终结果
-   **认证**: 需要 JWT Token 认证
-   **请求体**:
    ```json
    {
        "messages": [
            {
                "role": "user",
                "content": "解方程：3x + 15 = 30"
            }
        ],
        "temperature": 0.5,
        "max_output_tokens": 2000,
        "thinking": {
            "type": "enabled"
        },
        "instructions": "请用详细步骤解释",
        "userId": "user123456"
    }
    ```
-   **请求参数说明**:
    | 参数名 | 类型 | 是否必填 | 默认值 | 说明 |
    | ----------------- | ------- | -------- | ----------------- | ----------------------------------------------------------------------------- |
    | messages | Array | 是 | - | 对话历史数组，每个元素包含`role`和`content` |
    | temperature | Float | 否 | 0.7 | 0-2 之间，控制输出随机性 |
    | max_output_tokens | Integer | 否 | 4096 | 最大生成 token 数（含思维链），范围 1-65536 |
    | thinking | Object | 否 | `{"type":"auto"}` | 思考模式配置 |
    | thinking.type | String | 否 | "auto" | 思考模式，可选值：`enabled`(强制思考)、`disabled`(关闭思考)、`auto`(自动判断) |
    | instructions | String | 否 | - | 临时指令，用于调整回答风格 |
    | userId | String | 否 | - | 用户 ID，用于关联聊天记录 |

-   **响应格式**: 采用 SSE（Server-Sent Events）流式响应，包含思维链内容和类型标识

    ```
    data: {"status":0,"data":{"content":"我需要解这个方程：3x + 15 = 30。","type":"thinking"}}

    data: {"status":0,"data":{"content":"首先，我应该把常数项移到等号另一边，","type":"thinking"}}

    data: {"status":0,"data":{"content":"3x + 15 = 30","type":"answer"}}

    data: {"status":0,"data":{"content":"3x = 30 - 15 = 15","type":"answer"}}

    data: {"status":0,"data":{"content":"x = 5","type":"answer"}}

    data: {"status":0,"data":{"status":"completed"}}
    ```

-   **响应字段说明**:
    | 字段 | 类型 | 说明 |
    | ------------ | ------- | ---------------------------------------------- |
    | status | Integer | 状态码，0 表示成功，1 表示错误 |
    | data.content | String | 生成的文本内容（增量返回） |
    | data.type | String | 内容类型：`thinking`(思维链) 或 `answer`(回答) |
    | data.status | String | 结束标识，`completed`表示生成完成 |

-   **错误响应**:

    ```
    data: {"status":1,"msg":"缺少必需参数：messages"}
    ```

-   **错误码说明**: 与快速思考模型相同

-   **使用注意事项**:
    1. 流式响应需要前端使用`EventSource`或自定义 SSE 客户端接收
    2. 大模型调用有频率限制，建议控制并发请求数
    3. `max_output_tokens`设置过小时可能导致内容截断，建议根据实际场景调整
    4. 深度思考模型因需要生成思维链，响应时间会比快速思考模型长
    5. 生产环境中建议实现请求重试机制，应对临时网络波动
    6. 聊天记录会自动保存到数据库，包含用户消息和 AI 响应

#### 3.3 批量收藏

-   **路径**: `POST /chat/collect`
-   **功能**: 批量把当前用户的聊天记录标记为收藏，并生成统一的收藏批次 ID
-   **认证**: 需要 JWT Token 认证（用户身份取自 `req.user.user_id`，不接受前端传 userId）
-   **请求体**:
    ```json
    {
        "chat_ids": ["resp_123456", "resp_789012"]
    }
    ```
-   **请求参数说明**:
    | 参数名 | 类型 | 是否必填 | 说明 |
    | -------- | ------------- | -------- | -------------------------------------------------------- |
    | chat_ids | Array<String> | 是 | 聊天记录唯一标识数组，每项为 `chat_data.response_id`；自动去重，单次最多 100 条 |

-   **处理逻辑**:
    1. 校验 `chat_ids` 为非空数组，去空、去重、限制最多 100 条
    2. 生成一个 UUID 作为本次批量收藏的 `collect_batch_id`
    3. 按 `user_id + response_id IN (...)` 批量更新
    4. 写入 `is_collect = 1`、`collection_time = 当前毫秒时间戳`、`collect_batch_id`
    5. 不属于当前用户的 `response_id` 会被自动忽略
    6. 若一条都没有匹配到（`collected_count = 0`），返回 `400`，不会以「收藏成功」返回，避免前端误以为已收藏

-   **响应**: 返回收藏结果
    ```json
    {
        "status": 0,
        "message": "收藏成功",
        "data": {
            "batch_id": "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
            "collected_count": 2,
            "requested_count": 2
        }
    }
    ```
    | 字段 | 类型 | 说明 |
    | -------- | ------- | ---------------------------------------- |
    | batch_id | String | 本次批量收藏的统一批次 ID（UUID） |
    | collected_count | Integer | 实际收藏成功的条数 |
    | requested_count | Integer | 去重后的请求条数 |

-   **错误响应**:
    -   `400`：`chat_ids` 为空、非数组、超过 100 条，或没有匹配到任何聊天记录
    -   `401`：未登录或 token 失效

#### 3.4 批量取消收藏

-   **路径**: `DELETE /chat/collect`
-   **功能**: 批量取消当前用户的聊天记录收藏
-   **认证**: 需要 JWT Token 认证
-   **请求体**:
    ```json
    {
        "chat_ids": ["resp_123456", "resp_789012"]
    }
    ```
    > 也支持通过 query 传参：`DELETE /chat/collect?chat_ids=resp_123456,resp_789012`
-   **请求参数说明**:
    | 参数名 | 类型 | 是否必填 | 说明 |
    | -------- | ------------- | -------- | -------------------------------------------------------- |
    | chat_ids | Array<String> | 是 | 聊天记录唯一标识数组（response_id）；自动去重，单次最多 100 条 |

-   **处理逻辑**:
    1. 参数归一化（去空、去重、限制 100 条）
    2. 按 `user_id + response_id IN (...)` 批量更新
    3. 将 `is_collect` 设为 0，同时清空 `collection_time` 与 `collect_batch_id`

-   **响应**: 返回取消收藏结果
    ```json
    {
        "status": 0,
        "message": "取消收藏成功",
        "data": {
            "cancelled_count": 2,
            "requested_count": 2
        }
    }
    ```
    | 字段 | 类型 | 说明 |
    | -------- | ------- | -------------------- |
    | cancelled_count | Integer | 实际取消收藏的条数 |
    | requested_count | Integer | 去重后的请求条数 |

-   **错误响应**:
    -   `400`：`chat_ids` 为空、非数组、或超过 100 条
    -   `401`：未登录或 token 失效

#### 3.5 获取收藏列表

-   **路径**: `GET /chat/collect`
-   **功能**: 查询当前用户的收藏记录，按收藏时间降序分页
-   **认证**: 需要 JWT Token 认证（只返回 `user_id` 为当前用户且 `is_collect = 1` 的记录）
-   **查询参数**:
    | 参数名 | 类型 | 是否必填 | 默认值 | 说明 |
    | ----- | ------- | -------- | ------ | ------------ |
    | page | Integer | 否 | 1 | 页码 |
    | limit | Integer | 否 | 20 | 每页记录数量，最大 100 |

-   **排序规则**: `collection_time DESC, id DESC`（收藏时间相同用 id 兜底，保证分页稳定）

-   **响应**: 返回收藏记录列表和分页信息
    ```json
    {
        "status": 0,
        "message": "获取收藏列表成功",
        "data": {
            "collections": [
                {
                    "id": 123,
                    "session_id": "sess_abc123",
                    "session_name": "会话主题",
                    "request_text": "用户的问题内容",
                    "response_text": "AI的回复内容",
                    "think_text": "深度思考内容（如果有）",
                    "model": "doubao-seed-1-6-flash-250828",
                    "response_id": "resp_123456",
                    "is_collect": 1,
                    "collect_batch_id": "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
                    "collection_time": 1703123456789,
                    "create_time": 1703123456789,
                    "created_at": "2023-12-21T03:37:36.789Z"
                }
            ],
            "pagination": {
                "page": 1,
                "limit": 20,
                "total": 50,
                "total_pages": 3
            }
        }
    }
    ```
-   **业务说明**:
    -   `chat_ids` 中的每一项是聊天记录的 `response_id`（唯一标识）
    -   一次批量收藏共用一个 `collect_batch_id`（UUID）
    -   收藏列表按 `collection_time` 降序，最新收藏的在前
    -   取消收藏会清空 `collection_time` 和 `collect_batch_id`
    -   收藏记录额外返回所属会话的 `session_id` 与 `session_name`，方便前端展示来源
    -   接口层 `is_collect` 统一返回 `0/1`：`0` 未收藏，`1` 已收藏（数据库为布尔类型，服务层完成转换）

### 4. AI 功能模块 (/ai)

#### 4.1 文本生成（同步）

-   **路径**: `POST /ai/text-query`
-   **功能**: 同步获取 AI 回复和 token 用量
-   **请求体**:
    ```json
    {
        "prompt": "用户输入",
        "session_id": "session_id"
    }
    ```
-   **响应**: 返回 AI 回复和 token 用量信息
    ```json
    {
        "status": 0,
        "message": "文本生成成功",
        "data": {
            "response": "AI生成的文本内容",
            "tokens_used": 100,
            "cost": 0.01,
            "request_id": "request_id_placeholder"
        }
    }
    ```

#### 4.3 语音识别（WebSocket）

-   **路径**: `GET /ai/speech-recognition`
-   **功能**: 建立 WebSocket 实时语音识别连接
-   **认证**: 需要 JWT Token 认证（Cookie 自动传递）
-   **说明**: 基于火山引擎语音识别服务，支持实时语音转文字

**参数** (Query 参数):

-   `sampleRate` (number, 选填，默认: `16000`): 音频采样率，支持 8000/16000/44100
-   `model` (string, 选填，默认: `bigmodel`): 识别模型类型，支持 bigmodel/smallmodel

**请求示例**:

```
GET /ai/speech-recognition?sampleRate=16000&model=bigmodel
```

**WebSocket 连接地址**:

```
ws://localhost:3000/api/v1/ai/speech-recognition?sampleRate=16000&model=bigmodel
```

**客户端发送**:

-   音频数据：直接发送 PCM 格式的音频数据 (ArrayBuffer)
-   格式要求：16 位 PCM，单声道，采样率与参数一致

**服务端响应** (JSON 格式):

1. **服务就绪消息**:

```json
{
    "type": "ready",
    "message": "语音识别服务已就绪"
}
```

2. **增量识别结果**:

```json
{
    "type": "incremental_result",
    "text": "识别到的文字片段",
    "words": [
        {
            "text": "词",
            "start_time": 0.1,
            "end_time": 0.3
        }
    ],
    "timestamp": 1640995200000
}
```

3. **错误消息**:

```json
{
    "type": "error",
    "message": "错误描述",
    "error": "详细错误信息"
}
```

4. **警告消息**:

```json
{
    "type": "warning",
    "message": "警告信息"
}
```

5. **服务断开消息**:

```json
{
    "type": "service_disconnected",
    "message": "语音识别服务连接已关闭",
    "code": 1000,
    "reason": "正常关闭"
}
```

**前端使用示例**:

```javascript
// 使用项目内置的 SimpleSpeech 类
import { SimpleSpeech } from '@/utils/simpleSpeech'

const speechRecognition = new SimpleSpeech({
    sampleRate: 16000,
    model: 'bigmodel',

    onReady: () => {
        console.log('语音识别服务已就绪')
    },

    onPartial: (result) => {
        console.log('增量识别结果:', result.text)
        // 处理增量识别结果
    },

    onFinal: (result) => {
        console.log('最终识别结果:', result.text)
        // 处理最终识别结果
    },

    onError: (error) => {
        console.error('语音识别错误:', error)
        // 处理错误
    },
})

// 连接并开始录音
await speechRecognition.connect()
await speechRecognition.startRecording()
```

**技术特性**:

-   ⚡ **实时识别**: 支持增量文字识别，实时返回识别结果
-   🎯 **高精度**: 基于火山引擎大模型，识别准确率高
-   🔄 **智能重连**: 自动处理连接断开和重连
-   💾 **资源管理**: 自动清理音频资源和连接
-   🛡️ **安全认证**: 基于 JWT Token 的安全认证

**环境变量要求**:

```
ARK_APP_ID=你的火山引擎应用ID
ARK_ACCESS_TOKEN=你的火山引擎访问密钥
```

**注意事项**:

-   必须使用 PCM 格式音频，不支持 WebM 或 MP4 格式
-   推荐使用 16kHz 采样率，兼容性最好
-   生产环境需要 HTTPS 连接才能访问麦克风
-   音频数据通过 WebSocket 实时传输，无需等待完整录音

#### 4.4 语音合成（TTS - Text to Speech）

-   **路径**: `GET /ai/speech-synthesis`
-   **功能**: 文本转语音，基于 WebSocket，流式返回音频
-   **认证**: JWT 认证（Cookie 自动传递）
-   **说明**: 使用 GET 请求 + Audio 元素实现流式播放，播放延迟 0.5-1 秒

**参数** (Query 参数):

-   `text` (string, 必填，1-1000 字符): 要合成的内容
-   `speaker` (string, 选填，默认: `zh_female_tianmeitaozi_mars_bigtts`): 发音人
-   `encoding` (string, 选填，默认: `mp3`): 音频格式（mp3/opus/pcm16）
-   `speed_ratio` (number, 选填，默认: 1.2): 语速 0.5-2.0
-   `volume_ratio` (number, 选填，默认: 1.2): 音量 0.1-3.0

**请求示例**:

```
GET /ai/speech-synthesis?text=你好，这是一段测试语音&encoding=mp3&speed_ratio=1.2
```

**前端使用** (推荐方式):

```javascript
// ✅ 推荐：使用 aiVoiceManager（自动流式播放）
import aiVoiceManager from '@/utils/aiVoiceManager'
await aiVoiceManager.playVoice(message)

// 内部原理：Audio src 直接指向 API，浏览器自动处理流式加载
// audio.src = '/ai/speech-synthesis?text=xxx&encoding=mp3'
```

**成功返回**:

-   状态码: `200`
-   Content-Type: `audio/mpeg`（或其他音频格式）
-   Transfer-Encoding: `chunked`（流式传输）
-   Body: 音频流数据

**失败返回**:

-   Content-Type: `application/json`
-   示例：

```json
{
    "code": 1,
    "message": "文本参数不能为空",
    "data": null
}
```

**技术优势** (v2.1):

-   ⚡ **极速响应**: 播放延迟 5-15 秒 → 0.5-1 秒（10 倍提升）
-   🎵 **流式播放**: 边下载边播放，无需等待完整下载
-   💾 **自动缓存**: 浏览器自动缓存，相同内容秒播
-   🔧 **简单易用**: 一行代码实现语音播放

**发音人可选**:

| 代码                                 | 说明          |
| ------------------------------------ | ------------- |
| zh_female_tianmeitaozi_mars_bigtts   | 女声-甜美桃子 |
| zh_male_wennuanahu_mars_bigtts       | 男声-温暖阿虎 |
| zh_female_shuangkuaisisi_mars_bigtts | 女声-爽快思思 |
| zh_male_chunhouzhengjun_mars_bigtts  | 男声-淳厚正君 |

**常见错误**:

-   文本不能为空 / 长度超限
-   语速/音量超出范围
-   不支持的音频格式
-   配置缺失

**环境变量**:

```
TTS_APP_ID=你的火山引擎应用ID
TTS_ACCESS_KEY=你的火山引擎访问密钥
```

**特点**:

-   支持流式传输，边生成边返回
-   JWT 安全认证，错误日志完善

**性能参考**:

-   首次生成 2-4s，缓存下 <100ms
-   文本上限 1000 字

### 5. 图像管理模块 (/image)

#### 5.1 生成图片

-   **路径**: `POST /image/generate`
-   **功能**: 封装豆包 Seedream 4.0 图像生成接口，自动下载图片到本地并保存到数据库
-   **认证**: 需要 JWT Token 认证
-   **请求体**:
    ```json
    {
        "session_id": "sess_1703123456789_abc123",
        "prompt": "A futuristic city skyline at sunset，ultra-detailed",
        "model": "doubao-seedream-4-0-250828",
        "size": "1024x1024",
        "numImage": 1,
        "watermark": false,
        "image": ["https://example.com/reference1.jpg", "https://example.com/reference2.jpg"],
        "sequential_image_generation": "auto",
        "sequential_image_generation_options": {
            "max_images": 4
        }
    }
    ```
-   **请求参数说明**:
    | 参数名 | 类型 | 是否必填 | 默认值 | 说明 |
    | ---------------------------- | ------ | -------- | ----------------------- | ------------------------------------------------------------------------- |
    | session_id | String | 是 | - | 会话 ID，必须是已存在的 IMAGE 类型会话 |
    | prompt | String | 是 | - | 图像生成提示词 |
    | model | String | 否 | doubao-seedream-4-0-250828 | 模型名称 |
    | size | String | 否 | 1024x1024 | 图像尺寸，如 1024x1024, 1024x768 等 |
    | numImage | Integer | 否 | 1 | 生成图片数量，范围 1-15 |
    | watermark | Boolean | 否 | false | 是否添加水印 |
    | image | Array<String> | 否 | - | 参考图 URL 数组，用于图像到图像生成 |
    | sequential_image_generation | String | 否 | - | 顺序生成配置，可选值：auto、disabled |
    | sequential_image_generation_options | Object | 否 | - | 顺序生成选项配置 |
    | sequential_image_generation_options.max_images | Integer | 否 | - | 最大顺序生成数量，范围 1-15 |

-   **响应**: 返回图像生成结果

    ```json
    {
        "status": 0,
        "message": "生成图片成功",
        "data": {
            "model": "doubao-seedream-4-0-250828",
            "created": 1757321139,
            "data": [
                {
                    "localPath": "/uploads/images/88b06338-6fcc-4d77-8d3a-55f44148c1fb_1.png"
                }
            ],
            "usage": {
                "generated_images": 1,
                "output_tokens": 0,
                "total_tokens": 0
            },
            "image_id": "a1b2c3d4-xxxx-xxxx-xxxx-eeeeffff1111",
            "size": "1024x1024",
            "num_images": 1
        }
    }
    ```

-   **响应字段说明**:
    | 字段 | 类型 | 说明 |
    | ----------------- | ------ | ----------------------------------------------------------------------- |
    | model | String | 使用的模型名称 |
    | created | Integer | 创建时间戳（秒） |
    | data | Array | 生成的图片数组 |
    | data[].localPath | String | 本地存储路径（相对路径），可用于前端直接访问 |
    | usage | Object | 使用统计信息 |
    | usage.generated_images | Integer | 生成的图片数量 |
    | image_id | String | 图像唯一 ID，用于后续查询和删除 |
    | size | String | 图像尺寸 |
    | num_images | Integer | 实际生成的图片数量 |

-   **错误响应**:

    ```json
    {
        "status": 1,
        "message": "session_id为必填",
        "data": null
    }
    ```

    ```json
    {
        "status": 1,
        "message": "prompt为必填",
        "data": null
    }
    ```

    ```json
    {
        "status": 1,
        "message": "Foreign key constraint violated on the fields: (`session_id`)",
        "data": null
    }
    ```

-   **业务说明**:

    -   接口会自动下载生成的图片到本地 `uploads/images/` 目录
    -   图片文件命名格式：`{image_id}_{序号}.{扩展名}`
    -   生成的图片信息会保存到数据库 `image_data` 表中
    -   `session_id` 必须是已存在且属于当前用户的 IMAGE 类型会话
    -   如果会话不存在，会触发外键约束错误，提示需要先创建会话
    -   本地图片可通过 `localPath` 字段中的路径直接访问，如：`http://localhost:3000/uploads/images/xxx.png`

-   **使用注意事项**:
    1.  调用接口前需要先创建 IMAGE 类型的会话（使用 `/sessions` 接口）
    2.  图片会自动保存到服务器本地，建议定期清理不需要的图片
    3.  生成的图片数量受 API 限制，建议 `numImage` 不要设置过大
    4.  支持并发下载多张图片，下载完成后统一保存到数据库

#### 5.2 收藏图像

-   **路径**: `POST /image/collect`
-   **功能**: 收藏单张 AI 图像（`image_index` 不传时整批收藏）
-   **认证**: 需要 JWT Token 认证
-   **请求体**:
    ```json
    {
        "image_id": "88b06338-6fcc-4d77-8d3a-55f44148c1fb",
        "image_index": 0
    }
    ```
    -   `image_index`: 图片下标（对应 `image_url` 顺序，从 0 开始），可选
-   **响应**: 返回收藏结果（`collect_indexes` 为该批次已收藏的图片下标）
    ```json
    {
        "status": 0,
        "message": "收藏成功",
        "data": {
            "image_id": "88b06338-6fcc-4d77-8d3a-55f44148c1fb",
            "image_index": 0,
            "collect_indexes": [0],
            "is_collect": true
        }
    }
    ```

#### 5.3 取消收藏图像

-   **路径**: `DELETE /image/collect`
-   **功能**: 取消单张图像收藏（`image_index` 不传时整批取消）
-   **认证**: 需要 JWT Token 认证
-   **请求体**:
    ```json
    {
        "image_id": "88b06338-6fcc-4d77-8d3a-55f44148c1fb",
        "image_index": 0
    }
    ```
-   **响应**: 返回取消收藏结果
    ```json
    {
        "status": 0,
        "message": "已取消收藏",
        "data": {
            "image_id": "88b06338-6fcc-4d77-8d3a-55f44148c1fb",
            "image_index": 0,
            "collect_indexes": [],
            "is_collect": false
        }
    }
    ```

#### 5.4 会话内图像

-   **路径**: `GET /image`
-   **功能**: 查询指定会话 AI 图像
-   **认证**: 需要 JWT Token 认证
-   **查询参数**:
    -   `session_id`: 会话 ID (必填)
    -   `page`: 页码 (默认 1)
    -   `limit`: 每页数量 (默认 20)
-   **响应**: 返回图像列表和分页信息
    ```json
    {
        "status": 0,
        "message": "获取会话图像成功",
        "data": {
            "images": [
                {
                    "id": 1,
                    "image_id": "88b06338-6fcc-4d77-8d3a-55f44148c1fb",
                    "prompt": "A futuristic city skyline at sunset",
                    "image_num": 1,
                    "size": "1024x1024",
                    "image_url": ["/uploads/images/88b06338-6fcc-4d77-8d3a-55f44148c1fb_1.png"],
                    "collect_indexes": [0],
                    "style": null,
                    "model": "doubao-seedream-4-0-250828",
                    "is_collect": true,
                    "created_time": 1757321139000,
                    "created_at": "2025-01-21T10:30:00.000Z"
                }
            ],
            "pagination": {
                "page": 1,
                "limit": 20,
                "total": 1,
                "total_pages": 1,
                "has_next": false,
                "has_prev": false
            }
        }
    }
    ```

#### 5.5 获取收藏图像列表

-   **路径**: `GET /image/collected`
-   **功能**: 获取当前用户收藏的所有图像（`is_collect = 1` 表示该批次至少有一张已收藏，具体收藏了哪几张看 `collect_indexes`）
-   **认证**: 需要 JWT Token 认证
-   **查询参数**:
    -   `page`: 页码 (默认 1)
    -   `limit`: 每页数量 (默认 20)
-   **响应**: 返回收藏图像列表和分页信息
    ```json
    {
        "status": 0,
        "message": "获取收藏图像成功",
        "data": {
            "images": [
                {
                    "id": 1,
                    "image_id": "88b06338-6fcc-4d77-8d3a-55f44148c1fb",
                    "session_id": "sess_1703123456789_abc123",
                    "prompt": "A futuristic city skyline at sunset",
                    "image_num": 1,
                    "size": "1024x1024",
                    "image_url": ["/uploads/images/88b06338-6fcc-4d77-8d3a-55f44148c1fb_1.png"],
                    "collect_indexes": [0],
                    "style": null,
                    "model": "doubao-seedream-4-0-250828",
                    "is_collect": true,
                    "created_time": 1757321139000,
                    "created_at": "2025-01-21T10:30:00.000Z"
                }
            ],
            "pagination": {
                "page": 1,
                "limit": 20,
                "total": 1,
                "total_pages": 1,
                "has_next": false,
                "has_prev": false
            }
        }
    }
    ```

#### 5.6 删除图像记录

-   **路径**: `DELETE /image/{image_id}`
-   **功能**: 删除指定 AI 图像记录
-   **认证**: 需要 JWT Token 认证
-   **路径参数**:
    -   `image_id`: 图像唯一 ID
-   **响应**: 返回删除结果
    ```json
    {
        "status": 0,
        "message": "图像删除成功",
        "data": null
    }
    ```

### 6. 用户管理模块 (/user)

#### 6.1 用户信息

-   **路径**: `GET /user/info`
-   **功能**: 获取当前用户详细信息，包括头像
-   **响应**: 返回用户详细信息

#### 6.2 上传头像

-   **路径**: `POST /user/avatar`
-   **功能**: 上传/更新用户头像，支持 JPG、PNG、GIF 格式，最大 2MB
-   **请求**: multipart/form-data 文件上传
-   **响应**: 返回头像 URL

### 7. 笔记管理模块 (/notes)

#### 7.1 创建笔记

-   **路径**: `POST /notes`
-   **功能**: 创建笔记关联笔记会话
-   **请求体**:
    ```json
    {
        "session_id": "session_id",
        "title": "笔记标题",
        "content": "笔记内容"
    }
    ```
-   **响应**: 返回笔记信息
    ```json
    {
        "status": 0,
        "message": "笔记创建成功",
        "data": {
            "note_id": "note_id_placeholder",
            "session_id": "session_id",
            "title": "笔记标题",
            "content": "笔记内容",
            "created_at": "2025-01-21T10:30:00.000Z"
        }
    }
    ```

#### 7.2 笔记详情

-   **路径**: `GET /notes/{session_id}`
-   **功能**: 查询指定会话笔记
-   **响应**: 返回笔记详情
    ```json
    {
        "status": 0,
        "message": "获取笔记详情成功",
        "data": {
            "note_id": "note_id_placeholder",
            "session_id": "session_id",
            "title": "笔记标题",
            "content": "笔记内容",
            "created_at": "2025-01-21T10:30:00.000Z",
            "updated_at": "2025-01-21T10:35:00.000Z"
        }
    }
    ```

#### 7.3 AI 辅助写作（流式）

-   **路径**: `POST /notes/ai-assist/stream`
-   **功能**: SSE 获取 AI 写作内容，支持 4 种文本处理功能
-   **认证**: 需要 JWT Token 认证
-   **请求体**:
    ```json
    {
        "operation_type": "polish|summary|translate|continue",
        "content": "待处理的文本内容"
    }
    ```
-   **参数说明**:
    -   `operation_type`: 操作类型，必填
        -   `polish`: 润色文本
        -   `summary`: 生成摘要
        -   `translate`: 翻译文本
        -   `continue`: 续写文本
    -   `content`: 待处理的文本内容，必填，最大 10000 字符
-   **响应**: Server-Sent Events 流式响应
    ```json
    data: {"status": 0, "data": {"content": "AI生成的内容片段", "type": "answer"}}
    data: {"status": 0, "data": {"status": "completed"}}
    ```

#### 7.4 更新笔记

-   **路径**: `POST /notes/{session_id}`
-   **功能**: 修改笔记标题/内容
-   **请求体**:
    ```json
    {
        "title": "新标题",
        "content": "新内容"
    }
    ```
-   **响应**: 返回更新后的笔记信息

### 8. 提示词管理模块 (/prompt)

#### 8.1 添加提示词分类

-   **路径**: `POST /prompt/types`
-   **功能**: 为当前登录用户新增提示词分类，返回分类信息
-   **认证**: 需要 JWT Token 认证（`user_id` 取自 JWT，不接受前端传入）
-   **请求体**:
    ```json
    {
        "type": "分类名称",
        "prompt_type_id": "可选，不传由后端生成 CUID"
    }
    ```
-   **验证规则**:
    -   `type`: 必填，1-255 个字符，不能为空
    -   `prompt_type_id`: 可选，传了则校验全局唯一
    -   同一用户下分类名不可重复
-   **响应**: 返回分类信息
    ```json
    {
        "status": 0,
        "message": "分类添加成功",
        "data": {
            "prompt_type_id": "cmxk7n107000158ysule181kf",
            "type_name": "分类名称",
            "prompt_count": 0,
            "create_time": 1797067582423
        }
    }
    ```
-   **错误响应**: `400` 分类名称为空 / 超长；`409` 分类名称已存在或 `prompt_type_id` 已被占用

#### 8.2 获取提示词分类

-   **路径**: `GET /prompt/types`
-   **功能**: 查询当前用户的全部提示词分类，并返回每个分类下的提示词数量
-   **认证**: 需要 JWT Token 认证
-   **响应**: 返回分类数组（按创建时间正序）
    ```json
    {
        "status": 0,
        "message": "获取分类列表成功",
        "data": {
            "list": [
                {
                    "prompt_type_id": "cmxk7n107000158ysule181kf",
                    "type_name": "分类名称",
                    "prompt_count": 5,
                    "create_time": 1703123456789
                }
            ]
        }
    }
    ```

#### 8.3 删除提示词分类

-   **路径**: `DELETE /prompt/types/{prompt_type_id}`
-   **功能**: 删除指定分类，并级联删除该分类下的所有提示词（数据库外键 `onDelete: Cascade`）
-   **认证**: 需要 JWT Token 认证
-   **路径参数**:
    -   `prompt_type_id`: 分类唯一 ID
-   **响应**: 返回删除结果
    ```json
    {
        "status": 0,
        "message": "分类删除成功",
        "data": {
            "prompt_type_id": "cmxk7n107000158ysule181kf",
            "deleted_prompt_count": 1
        }
    }
    ```
-   **错误响应**: `404` 分类不存在或不属于当前用户

#### 8.4 批量添加提示词

-   **路径**: `POST /prompt`
-   **功能**: 批量向指定分类写入提示词，单次最多 100 条
-   **认证**: 需要 JWT Token 认证
-   **请求体**:
    ```json
    {
        "formArr": [
            {
                "prompt_type_id": "cmxk7n107000158ysule181kf",
                "prompt_id": "可选，不传由后端生成 UUID",
                "title": "提示词标题",
                "prompt": "提示词正文内容"
            },
            {
                "prompt_type_id": "cmxk7n107000158ysule181kf",
                "title": "另一个提示词标题",
                "prompt": "另一个提示词正文"
            }
        ]
    }
    ```
-   **验证规则**:
    -   `formArr`: 必填数组，1-100 条
    -   每项 `prompt_type_id` 必填，且分类必须存在并属于当前用户
    -   每项 `title` 必填，最多 255 字符
    -   每项 `prompt` 必填，最多 5000 字符（兼容 `content` 字段名）
    -   批次内 `prompt_id` 不允许重复
-   **响应**: 返回创建结果
    ```json
    {
        "status": 0,
        "message": "提示词添加成功",
        "data": {
            "created_count": 2,
            "requested_count": 2,
            "prompt_ids": [
                "e617b607-8059-4a32-8fe8-1660e48459c9",
                "169c349b-a410-4629-9435-a8c014a5f63b"
            ]
        }
    }
    ```
-   **错误响应**: `400` 数组为空 / 超过 100 条 / 字段缺失 / 分类不存在 / `prompt_id` 重复

#### 8.5 获取提示词

-   **路径**: `GET /prompt`
-   **功能**: 查询当前用户提示词，可按分类筛选，按创建时间倒序
-   **认证**: 需要 JWT Token 认证
-   **查询参数**:
    -   `prompt_type_id`: 分类 ID 筛选（可选，不传返回全部）
-   **响应**: 返回提示词数组
    ```json
    {
        "status": 0,
        "message": "获取提示词列表成功",
        "data": {
            "list": [
                {
                    "prompt_id": "169c349b-a410-4629-9435-a8c014a5f63b",
                    "prompt_type_id": "cmxk7n107000158ysule181kf",
                    "type_name": "分类名称",
                    "title": "提示词标题",
                    "prompt": "提示词正文",
                    "usage_count": 0,
                    "create_time": 1797067582434,
                    "update_time": null
                }
            ]
        }
    }
    ```

#### 8.6 更新提示词

-   **路径**: `PATCH /prompt/{prompt_id}`
-   **功能**: 修改指定提示词的标题 / 正文，未传字段保持原值，成功后刷新 `update_time`
-   **认证**: 需要 JWT Token 认证
-   **路径参数**:
    -   `prompt_id`: 提示词唯一 ID
-   **请求体**:
    ```json
    {
        "title": "新标题",
        "prompt": "新正文"
    }
    ```
-   **验证规则**:
    -   `title` / `prompt` 至少传一个，传了则不能为空
    -   只能更新当前用户自己的提示词
-   **响应**: 返回更新后的提示词
    ```json
    {
        "status": 0,
        "message": "提示词更新成功",
        "data": {
            "prompt_id": "e617b607-8059-4a32-8fe8-1660e48459c9",
            "prompt_type_id": "cmxk7n107000158ysule181kf",
            "type_name": "分类名称",
            "title": "改造后的标题",
            "prompt": "改造后的正文",
            "usage_count": 0,
            "create_time": 1797067582434,
            "update_time": 1797067582449
        }
    }
    ```
-   **错误响应**: `400` 字段为空或超长；`404` 提示词不存在或不属于当前用户

#### 8.7 删除提示词

-   **路径**: `DELETE /prompt/{prompt_id}`
-   **功能**: 删除当前用户下的指定提示词（按 `prompt_id + user_id` 双条件删除）
-   **认证**: 需要 JWT Token 认证
-   **路径参数**:
    -   `prompt_id`: 提示词唯一 ID
-   **响应**: 返回删除结果
    ```json
    {
        "status": 0,
        "message": "提示词删除成功",
        "data": {
            "prompt_id": "e617b607-8059-4a32-8fe8-1660e48459c9"
        }
    }
    ```
-   **错误响应**: `404` 提示词不存在或不属于当前用户

# 豆包模型 API 接口文档

## 接口概述

本文档描述快速思考模型和深度思考模型的 API 接口规范，包括请求参数、响应格式、错误码等信息，用于前后端对接开发。

## 基础信息

-   基础 URL：`https://ark.cn-beijing.volces.com/api/v3`
-   内容类型：`application/json`
-   通信方式：支持流式响应（Server-Sent Events）

## 1. 快速思考模型接口

### 1.1 接口信息

-   接口路径：`/chat/quick-think`
-   请求方法：`POST`
-   模型 ID：`doubao-seed-1-6-flash-250828`
-   功能描述：用于快速响应的基础对话场景，直接返回结果，无思维链展示
-   认证要求：需要 JWT Token 认证

### 1.2 请求参数

| 参数名      | 类型    | 是否必填 | 默认值 | 说明                                        |
| ----------- | ------- | -------- | ------ | ------------------------------------------- |
| messages    | Array   | 是       | -      | 对话历史数组，每个元素包含`role`和`content` |
| temperature | Float   | 否       | 0.7    | 0-2 之间，控制输出随机性，值越高越随机      |
| max_tokens  | Integer | 否       | 1000   | 最大生成 token 数，范围 1-4096              |
| userId      | String  | 否       | -      | 用户 ID，用于关联聊天记录                   |

#### 请求示例

```json
{
    "messages": [
        {
            "role": "user",
            "content": "请解释什么是区块链"
        }
    ],
    "temperature": 0.6,
    "max_tokens": 500,
    "userId": "user123456"
}
```

#### 请求头示例

```http
POST /chat/quick-think
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 1.3 响应格式

采用 SSE（Server-Sent Events）流式响应，每次返回一段生成内容：

| 字段         | 类型    | 说明                              |
| ------------ | ------- | --------------------------------- |
| status       | Integer | 状态码，0 表示成功，1 表示错误    |
| data         | Object  | 响应数据对象                      |
| data.content | String  | 生成的文本内容（增量返回）        |
| data.status  | String  | 结束标识，`completed`表示生成完成 |

#### 响应示例（流式片段）

```
data: {"status":0,"data":{"content":"区块链是一种分布式"}}

data: {"status":0,"data":{"content":"账本技术，它具有去中心化、"}}

data: {"status":0,"data":{"content":"不可篡改等特性"}}

data: {"status":0,"data":{"status":"completed"}}
```

## 2. 深度思考模型接口

### 2.1 接口信息

-   接口路径：`/chat/deep-think`
-   请求方法：`POST`
-   模型 ID：`doubao-seed-1-6-thinking`
-   功能描述：用于复杂推理场景，先展示思维链，再返回最终结果
-   认证要求：需要 JWT Token 认证

### 2.2 请求参数

| 参数名            | 类型    | 是否必填 | 默认值            | 说明                                                                             |
| ----------------- | ------- | -------- | ----------------- | -------------------------------------------------------------------------------- |
| messages          | Array   | 是       | -                 | 对话历史数组，每个元素包含`role`和`content`                                      |
| temperature       | Float   | 否       | 0.7               | 0-2 之间，控制输出随机性                                                         |
| max_output_tokens | Integer | 否       | 4096              | 最大生成 token 数（含思维链），范围 1-65536，对应 API 参数 max_completion_tokens |
| thinking          | Object  | 否       | `{"type":"auto"}` | 思考模式配置                                                                     |
| thinking.type     | String  | 否       | "auto"            | 思考模式，可选值：`enabled`(强制思考)、`disabled`(关闭思考)、`auto`(自动判断)    |
| instructions      | String  | 否       | -                 | 临时指令，用于调整回答风格                                                       |
| userId            | String  | 否       | -                 | 用户 ID，用于关联聊天记录                                                        |

#### 请求示例

```json
{
    "messages": [
        {
            "role": "user",
            "content": "解方程：3x + 15 = 30"
        }
    ],
    "temperature": 0.5,
    "max_output_tokens": 2000,
    "thinking": {
        "type": "enabled"
    },
    "instructions": "请用详细步骤解释",
    "userId": "user123456"
}
```

#### 请求头示例

```http
POST /chat/deep-think
Content-Type: application/json
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 2.3 响应格式

采用 SSE（Server-Sent Events）流式响应，格式与快速思考模型一致，但内容会先返回思维链相关内容，再返回最终答案：

#### 响应示例（流式片段）

```
data: {"status":0,"data":{"content":"我需要解这个方程：3x + 15 = 30。首先，我应该把常数项移到等号另一边，"}}

data: {"status":0,"data":{"content":"也就是两边同时减去 15，得到 3x = 15。然后，两边同时除以 3，"}}

data: {"status":0,"data":{"content":"得到 x = 5。所以方程的解是 x=5"}}

data: {"status":0,"data":{"status":"completed"}}
```

## 3. 错误码说明

| 错误码 | 描述         | 可能原因                     |
| ------ | ------------ | ---------------------------- |
| 1      | 参数错误     | 缺少必填参数或参数格式不正确 |
| 2      | API 调用失败 | 豆包 API 服务异常或网络问题  |
| 3      | 权限错误     | API 密钥无效或权限不足       |
| 4      | 超时错误     | 请求超过 30 秒未完成         |

#### 错误响应示例

```
data: {"status":1,"msg":"缺少必需参数：messages"}
```

## 4. 调用注意事项

1. 流式响应需要前端使用`EventSource`或自定义 SSE 客户端接收
2. 大模型调用有频率限制，建议控制并发请求数
3. `max_tokens`设置过小时可能导致内容截断，建议根据实际场景调整
4. 深度思考模型因需要生成思维链，响应时间会比快速思考模型长
5. 生产环境中建议实现请求重试机制，应对临时网络波动

## 数据库模型

### 核心模型

-   **User**: 用户模型
    -   `id`: 数据库自增 ID（内部使用）
    -   `user_id`: 业务唯一标识符（cuid，对外使用）
    -   所有关联关系使用 `user_id` 字段
-   **Session**: 会话模型（支持 CHAT、IMAGE、NOTE 类型）
-   **ChatRecord**: 聊天记录模型
-   **Note**: 笔记模型
-   **PromptType**: 提示词分类模型
-   **MyPrompt**: 提示词模型

### 关系设计

-   用户与所有其他模型都是一对多关系
-   会话与聊天记录、笔记是一对多关系
-   提示词分类与提示词是一对多关系

## 认证机制

### JWT Token 认证

-   使用 JWT token 进行身份验证
-   JWT payload 包含用户的 `user_id`（业务唯一标识符）而非数据库自增 ID
-   认证中间件通过 `user_id` 查找和验证用户身份
-   所有业务逻辑统一使用 `user_id` 作为用户标识符，提高安全性

### httpOnly Cookie 存储

-   **Token 存储**: JWT token 存储在 httpOnly Cookie（名称 `ai_multimodal_token`）中，防止 XSS 攻击；前端 JS 无法读取
-   **Cookie 配置**:
-   `httpOnly: true` - 防止 JavaScript 访问
-   `secure`: 仅生产环境（`NODE_ENV=production`）设为 `true`，开发环境（http）不设，否则浏览器会拒收 Cookie
-   `sameSite: 'lax'` - CSRF 防护（适用于同站部署；若前后端完全跨站需改为 `none` 并配合 `secure`）
-   `path: '/'`
-   `maxAge`: 与 `JWT_EXPIRES_IN` 对齐（当前 7 天）
-   **自动传输**: 浏览器自动在请求中携带 Cookie，前端无需手动设置 `Authorization` 头；鉴权中间件仍兼容 `Authorization: Bearer` 头，便于非浏览器客户端（如 Apifox）调试
-   **跨域支持**: 前端 axios 配置 `withCredentials: true`，后端 CORS 需开启 `credentials: true` 且 `origin` 指定具体域名（不能用 `*`）

### 认证流程

1. 用户登录成功后，服务器设置 httpOnly cookie
2. 后续请求浏览器自动携带 cookie
3. 服务器验证 cookie 中的 JWT token
4. 登出时服务器清除 cookie

## 错误处理

-   统一的错误响应格式
-   详细的错误信息描述
-   适当的 HTTP 状态码

## 验证规则详细说明

### 用户认证相关验证

#### 用户名验证规则

-   **长度**: 2-20 个字符
-   **格式**: 可包含中文、字母和数字的任意组合
-   **正则表达式**: `^[\u4e00-\u9fa5a-zA-Z0-9]+$`
-   **示例**: `张三abc123`, `abc123`, `123张三`, `王小明`, `user123`
-   **错误示例**: `张@明`, `user_name`, `user-name`

#### 密码验证规则

-   **注册时密码**:

    -   **长度**: 6-30 个字符
    -   **复杂度**: 必须同时包含小写字母、大写字母和数字
    -   **正则表达式**: `^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)`
    -   **示例**: `Password123`, `TestPass456`
    -   **错误示例**: `password123`, `PASSWORD123`, `Pass123!`

-   **登录时密码**:
    -   **长度**: 6-30 个字符
    -   **格式**: 无复杂度要求，仅验证长度

#### 头像验证规则

-   **文件格式**: 支持 JPG、PNG、GIF 格式，最大 2MB
-   **可选字段**: 可以不提供头像文件

### 错误消息说明

#### 用户名相关错误

-   `用户名只能包含中文、字母和数字`
-   `用户名至少2个字符`
-   `用户名不能超过20个字符`
-   `用户名是必填项`

#### 密码相关错误

-   `密码至少6个字符`
-   `密码不能超过30个字符`
-   `密码必须包含大小写字母和数字` (仅注册时)
-   `密码是必填项`

#### 头像相关错误

-   `只支持 JPG、PNG、GIF 格式的图片`
-   `文件大小不能超过2MB`

### 验证中间件特性

-   **错误收集**: 返回所有验证错误，不中断验证流程
-   **未知字段**: 不允许未知字段，会返回错误
-   **字段清理**: 自动移除未知字段
-   **数据替换**: 验证通过后将清理后的数据替换原始请求数据

## 注意事项

### API 设计规范

1. **统一响应格式**: 所有接口都使用统一的 JSON 响应格式
2. **RESTful 设计**: 资源路径使用名词复数形式，HTTP 方法严格对应操作语义
3. **版本管理**: 所有接口使用基础路径 `http://localhost:3000/api/v1`，便于后续版本升级
4. **认证要求**: 除登录、注册、登出外，所有接口都需要有效的 JWT token（通过 httpOnly Cookie 自动携带，或 `Authorization: Bearer` 头）

### 数据处理规范

5. **分页参数**: 统一使用 `page` 和 `limit` 参数
6. **时间格式**: 统一使用 ISO 8601 标准时间格式
7. **文件上传**: 支持 `multipart/form-data` 格式，最大 2MB
8. **流式响应**: 使用 Server-Sent Events (SSE) 技术

### 安全与验证

9. **输入验证**: 所有用户输入都经过严格的验证和清理
10. **错误处理**: 验证失败时返回详细的错误信息，便于前端处理
11. **安全传输**: 生产环境强制使用 HTTPS
12. **CORS 配置**: 严格控制跨域访问，只允许授权的前端域名

### 开发环境配置

13. **本地开发**: 后端服务运行在 `http://localhost:3000`
14. **前端开发**: 支持多端口开发（5173, 5174 等）
15. **代理配置**: Vite 开发服务器自动代理 API 请求到后端

## 提示词管理接口详细说明

提示词分类与提示词的 7 个接口（添加 / 获取 / 删除分类，批量添加、获取、更新、删除提示词）已在第 8 节「提示词管理模块 (/prompt)」完整说明，包含请求体、校验规则、响应结构与错误码，此节不再重复。

## 响应格式统一性说明

### 控制器响应处理规范

本项目所有控制器统一使用 `res.cc()` 方法处理响应，确保响应格式的一致性：

```javascript
// 成功响应
res.cc(0, '操作成功', data)

// 失败响应
res.cc(1, error.message || '操作失败，请稍后重试')

// 参数验证失败
return res.cc(1, '参数错误信息')
```

### 错误处理规范

-   **统一错误日志**: 所有错误都包含 `console.error()` 日志记录
-   **友好错误提示**: 错误消息对用户友好，便于理解和处理
-   **详细错误信息**: 开发环境下提供详细的错误堆栈信息
-   **业务错误处理**: 区分业务逻辑错误和系统错误

### 响应格式优势

1. **一致性**: 所有 API 接口使用相同的响应格式
2. **可维护性**: 统一的响应处理便于维护和扩展
3. **用户体验**: 统一的错误提示格式提升用户体验
4. **开发效率**: 前端可以统一处理响应格式，提高开发效率


### 接口设计提示词：
设计API接口，要求如下:
1.核心模块与接口(功能+路径+HTTP方法):
/api:
用户登录:/api/login(PoST，账号密码换 token+用户信息);用户注册:/api/register(PoST，新用户创账号);Token 刷新:/api/refresh-token (PoST，刷新令牌换新 token);
/sessions:创建会话:/sessions(PoST，创聊天/图像/笔记会话);更新会话名:/sessions/{session_id}(PATCH，改指定会话名);会话列表:/sessions(GET，查当前用户会话，支持类型筛选);删除会话:/sessions/{session_id}(DELETE，删会话+可选删关联数据)
/chat:新增聊天记录:/chat(POsT，存用户与 AI 聊天内容);会话内记录:/chat(GET，查指定会话聊天记录);批量收藏:/chat/collect(PoST，标聊天记录为收藏，生成批次 ID);取消收藏:/chat/collect(DELETE，取消聊天记录收藏);收藏列表:/chat/collect(GET，查当前用户收藏记录);

/ai:文本生成(同步):/ai/text-query(PoST，同步获AI 回复+token 用
图像生成:/ai/image-generate(POST，生 AI 图像，返本地+原始 URL)语音识别(WebSocket):/ai/speech-recognition(GET,建 WS 实时识
语音合成:/ai/speech-synthesis(POST，生mp3音频流);
/image:收藏图像:/image/collect(PoST，标AI 图像为收藏);取消收藏图像:/image/collect(DELETE，取消图像收藏);会话内图像:/image(GET，查指定会话AI图像);删除图像记录:/image/{generation_id}(DELETE，删指定 AI 图像记
/user:
用户信息:/user/info(GET，查当前用户信息+头像)
上传头像:/user/avatar(PosT，传/更头像，返访问 URL);
/notes:创建笔记:/notes(PosT，创笔记关联笔记会话);笔记详情:/notes/{session_id}(GET，查指定会话笔记)更新笔记:/notes/{session_id}(PATCH，改笔记标题/内容):AI 辅助写作(流式):/notes/ai-assist/stream (POST,SSE 获 AI 写
容)删除笔记:/notes/{session_id}(DELETE，删指定会话笔记);
/prompt:添提示词分类:/prompt/types(PoST，创分类返分类ID);批量添提示词:/prompt(POST，批量添提示词到指定分类)提示词列表:/prompt(GET，查当前用户提示词，支持分类筛选)更新提示词:/prompt/{prompt_id}(PATCH，改指定提示词标题/内容);删除提示词:/prompt/{prompt_id}(DELETE，删指定提示词);
2.设计规范:
路径:资源用名词复数(如/sessions)，禁动词:HTTP方法:GET 查、POST 增、PATCH 部分更、DELETE删,严配语义;响应格式:统一"status":0/1,"msg”:"提示","data”:}}(o 成功、1失
败)
字段:全量snake case，禁驼峰。
3.输出要求:
这些接口先不编写业务逻辑，只需要编写接口整体设计框架，再添加上简略的注
释描述业务逻辑即可。