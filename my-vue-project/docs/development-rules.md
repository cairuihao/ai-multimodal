# 开发规范

> 本文档基于当前项目代码整理，后续新增代码请遵循以下约定。

## 1. 技术栈基线

| 依赖 | 版本 | 约定 |
|---|---|---|
| Vue | ^3.5.0 | 统一使用 `<script setup>` + Composition API，不写 Options API |
| Vue Router | ^4.4.5 | History 模式，页面组件懒加载 |
| Pinia | ^2.3.1 | 统一 Setup Store 写法 |
| Element Plus | ~2.7.8 | 全量注册，中文语言包，版本不随意升级 |
| Vite | ^5.4.10 | 端口 3000，`/api` 代理 |

## 2. 目录约定

```text
src/
├── api/          # 接口层，按业务模块拆分（auth.js、index.js）
├── components/   # 公共组件（Header.vue 等）
├── router/       # 路由
├── stores/       # Pinia store，按业务模块拆分
├── styles/       # 全局样式（variables / reset / common）
├── utils/        # 工具函数（request、fileUtil、dateUtil、cookieUtil）
└── views/        # 页面级组件，与路由一一对应
```

规则：

- 页面放 `views/`，可复用 UI 放 `components/`，不要在 `views/` 间互相引用
- 新增工具函数放 `utils/`，按领域拆文件（如 `fileUtil.js` 只管文件相关）
- 不新增与业务无关的根级目录

## 3. 命名约定

| 类型 | 规范 | 示例 |
|---|---|---|
| 组件文件 | PascalCase | `Header.vue`、`UtilsTestView.vue` |
| 页面组件 | 以 `View` 结尾 | `TestView.vue`、`StyleTestView.vue` |
| 工具 / API / store 文件 | camelCase | `request.js`、`auth.js`、`fileUtil.js` |
| 路由 name | kebab-case | `style-test`、`utils-test` |
| 路由 path | kebab-case | `/utils-test` |
| 变量 / 函数 | camelCase | `formatDate`、`handleConfirm` |
| 常量 | UPPER_SNAKE_CASE | `TOKEN_KEY` |

## 4. 组件规范

- 一律使用 `<script setup>`，`defineProps` 声明外部参数并给默认值
- 组件私有样式必须加 `scoped`
- 需要主题变量时在 `<style lang="scss">` 内 `@use '@/styles/variables' as *`
- Element Plus 图标已全局注册，模板中可直接 `<el-icon><Promotion /></el-icon>`；需要 `:is` 动态渲染时显式 `import` 图标对象
- 公共组件必须支持数组/对象配置化，便于外部覆盖（参考 `Header.vue` 的 `menus` prop）

```vue
<script setup>
defineProps({
  menus: { type: Array, default: () => [] }
})
</script>
```

## 5. 路由规范

- 所有页面组件使用动态 `import()` 懒加载
- 需要标题的页面配置 `meta.title`
- 新增页面流程：`views/` 建页面 → `router/index.js` 注册 → 如属导航页同步 `Header.vue` 的 `menus`

```js
{
  path: '/notes',
  name: 'notes',
  component: () => import('@/views/NotesView.vue'),
  meta: { title: '笔记本' }
}
```

## 6. 状态管理规范

- 使用 Setup Store（`defineStore('name', () => { ... })`），返回 state 与 action
- 需要持久化的数据统一走 `localStorage`，key 加业务前缀（如 `ai_multimodal_token`）
- 不在组件里直接操作 `localStorage`，统一通过 store 的 action（如 `setToken` / `logout`）

```js
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('ai_multimodal_token') || '')
  const setToken = (value) => {
    token.value = value || ''
  }
  return { token, setToken }
})
```

## 7. 接口层规范

- 所有请求必须走 `@/utils/request`，禁止在组件内直接使用 axios
- 按业务模块建文件：`src/api/auth.js`、后续 `chat.js`、`notes.js`……
- 每个模块在 `src/api/index.js` 中统一导出，业务侧只从 `@/api` 引入
- 使用方法：`get(url, params, config)` / `post(url, data, config)` / `put(url, data, config)` / `del(url, params, config)`

```js
// src/api/notes.js
import { get, post } from '@/utils/request'

export const getNotes = (params) => get('/notes', params)
export const createNote = (data) => post('/notes', data)
```

```js
// 业务组件
import { getNotes } from '@/api'
const list = await getNotes({ page: 1, keyword: '' })
```

约定：

- 后端响应结构统一为 `{ code, data, message }`，`code` 为 `0`/`200` 时拦截器直接返回 `data`
- 空参数（`undefined`/`null`/`''`）由拦截器自动清理，业务层无需手动过滤
- 需要静默请求时传 `{ loading: false }`，loading 由计数器统一管理，无需业务层开关
- 错误提示已在拦截器统一处理，业务层只需 `try/catch` 处理业务后续逻辑，不要重复弹 `ElMessage`
- 401 会自动清 token 并跳 `/login`，业务层无需处理

## 8. 样式规范

- 主题色统一使用 `$primary`（珊瑚橙 `#FF7F50`），禁止在组件里硬编码主题色（`#FF7F50` / `#FFF1EA` 仅用于该色系的展示态）
- 全局样式仅放在 `styles/` 下，并在 `main.js` 中引入 `common.scss`
- Element Plus 组件覆盖统一写在 `common.scss`，不要在页面里散落全局覆盖
- 使用 SCSS 嵌套，命名参考 BEM（`.block__element--modifier`）
- 慎用 `!important`，优先提高选择器精确度

```scss
@use '@/styles/variables' as *;

.card {
  &__title {
    color: $primary;
  }
}
```

## 9. 环境变量规范

- 只有 `VITE_` 前缀变量会暴露给客户端
- 新增变量必须同时写入 `.env.development` 与 `.env.production`
- 请求地址：开发用 `VITE_API_PREFIX=/api` 走代理，生产用 `VITE_API_BASE_URL` 直连
- 不提交任何密钥类变量到 `.env`，敏感信息走后端

## 10. 工具函数规范

- 纯函数优先，不依赖组件上下文
- 必须有 JSDoc 注释：参数类型、默认值、返回值
- 异常要有明确返回（如 `formatDate` 非法值返回 `''`，`copyToClipboard` 返回 `boolean`）
- 文件内函数聚合同一领域，避免建 `common.js` 大杂烩

## 11. 调试页面约定

- 新增能力验证统一建 `XxxTestView.vue`，路由 `/xxx-test`，不污染业务页面
- 验证页保留在项目中作为回归入口，不随意删除

## 12. 提交前检查

```bash
npm run build   # 必须无报错
npm run dev     # 页面无控制台 error
```

检查项：

- [ ] 无未使用的 `import` 与变量
- [ ] 接口走 `@/api`，未直接使用 axios
- [ ] 样式使用 `$primary`，无重复全局覆盖
- [ ] 新增路由已注册且懒加载
- [ ] 新增环境变量已同步 dev / prod 两份文件
- [ ] 新增页面在浏览器中实际打开验证过

## 13. 当前待补齐项

| 事项 | 说明 |
|---|---|
| `/login` 页面 | 401 已跳转该路径，但页面尚未创建 |
| 分类 API 模块 | 后续 `chat.js` / `notes.js` 按第 7 节规范新增 |
| 路由守卫 | 登录态拦截尚未实现，需在 `router` 中补充 `beforeEach` |
