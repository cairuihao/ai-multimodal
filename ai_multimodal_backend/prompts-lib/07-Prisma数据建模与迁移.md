# 07 Prisma 数据建模与迁移

## 什么时候用

新项目用 Prisma 连接数据库，需要设计表结构、字段映射、索引、表关系，并且要知道怎么把 schema 变成真实的表。

---

## 📋 可直接复制的提示词

```text
请帮我设计【项目的 Prisma 数据模型】并说明迁移流程，数据库用【MySQL】，要求如下：

一、需要根据业务设计这些模型：【用户 User、会话 Session、聊天记录 ChatData、笔记 Note、图片生成 ImageGeneration、提示词 Prompt】（可按我的实际业务增删）。

二、字段设计规范
1. 每个模型有自增主键 id Int @id @default(autoincrement())。
2. 代码里用驼峰（requestText），数据库里用下划线（request_text），用 @map 映射；表名用 @@map。
3. 类型选对：字符串长度用 @db.VarChar(n)，长文本用 @db.Text/@db.MediumText，时间戳用 BigInt 存毫秒。
4. 可空字段加 ?，默认值用 @default（如 isDeleted Boolean @default(false)），唯一字段加 @unique。

三、关系
1. 业务记录要归属用户和会话，用 @relation(fields:[...], references:[...])。
2. 删除策略 onDelete: Cascade（用户/会话删除时级联删记录）。
3. 说明什么时候用软删除、什么时候用级联。

四、索引
按实际查询建索引，例如：
- @@index([userId])
- @@index([sessionId, createTime])   会话内按时间查历史
- @@index([userId, isCollect, collectionTime])  收藏列表
并解释联合索引的最左前缀原则。

五、迁移流程（要讲清楚三个命令的区别）
1. prisma generate：只生成客户端，不改数据库。
2. prisma migrate dev --name xxx：对比 schema 生成 SQL 迁移文件并执行（开发用）。
3. prisma db push：直接同步 schema 到数据库，不生成迁移文件（快速试验用）。
给出新增一个字段的完整步骤：改 schema → prisma format/validate → migrate dev → generate → 业务代码使用。

六、业务代码读写示例
给 prisma.model.create / findMany（where、orderBy、分页 skip/take）/ update / delete 的典型写法，并对应到 SQL。

请先给完整 schema.prisma，再讲迁移流程和命令区别，最后给读写示例。
```

---

## 它会让 AI 做哪些事

- 设计完整 schema（模型、字段类型、@map、@@map、@relation、@@index）。
- 讲清 migrate/generate/db push 的区别与新增字段流程。
- 给 Prisma CRUD 示例并对应 SQL。

---

## 本项目落地参考

- 完整模型：`prisma/schema.prisma`（7 个模型：User、Session、ChatData、PromptType、MyPrompt、Note、ImageGeneration）。
- 迁移记录：`prisma/migrations/`（如 `20261128093719_init_full_schema`、`20261208131305_add_chat_think_text`、`20261212074511_add_chat_collect_batch` 等）。
- 客户端实例：`src/config/prisma.js`。
- 脚本：`package.json` 的 `prisma:generate`、`prisma:migrate`、`prisma:studio`。

聊天表真实定义（节选）：

```prisma
model ChatData {
  id           Int     @id @default(autoincrement())
  userId       String  @map("user_id") @db.VarChar(30)
  sessionId    String  @map("session_id") @db.VarChar(50)
  requestText  String  @map("request_text") @db.MediumText
  responseText String  @map("response_text") @db.MediumText
  thinkText    String? @map("think_text") @db.MediumText
  model        String? @db.VarChar(100)
  responseId   String? @unique @map("response_id") @db.VarChar(100)
  isCollect    Boolean @default(false) @map("is_collect")
  collectionTime BigInt? @map("collection_time")
  createTime   BigInt  @map("create_time")

  user    User    @relation(fields: [userId], references: [userId], onDelete: Cascade)
  session Session @relation(fields: [sessionId], references: [sessionId], onDelete: Cascade)

  @@index([sessionId, createTime])
  @@index([userId, isCollect, collectionTime])
  @@map("chat_data")
}
```

读写示例对应关系：

```js
// prisma.chatData.create(...)      → INSERT INTO chat_data
// findMany({ where:{sessionId}, orderBy:{createTime:'asc'}, skip, take }) → SELECT ... WHERE session_id=? ORDER BY create_time LIMIT ? OFFSET ?
```

---

## 换项目时改哪里

- provider：MySQL → PostgreSQL 时 `@db.VarChar/MediumText` 等类型标注要调整。
- 主键：字符串 userId → 自增 id。
- 时间戳：BigInt 毫秒 → DateTime。
- 业务字段按你的模型增删。

---

## 验收清单

- [ ] schema 通过 `npx prisma validate`。
- [ ] 驼峰字段都有 @map 到下划线列名。
- [ ] 长文本用 MediumText/Text，不是 VarChar(255) 截断。
- [ ] 高频查询字段有索引，联合索引符合最左前缀。
- [ ] 关系都配了 onDelete 策略。
- [ ] 迁移文件能重现建表（`prisma migrate reset` 验证）。
- [ ] 能讲清 generate / migrate dev / db push 三者区别。

---

## 面试提醒

高频问法："这些字段是怎么来的？" → 答：根据业务需求在 schema.prisma 手动定义（不是数据库反向生成），再用 migrate dev 生成 SQL 执行迁移，用 generate 生成客户端。字段通过 @map 做驼峰/下划线映射，关系用 @relation，高频查询用 @@index。
