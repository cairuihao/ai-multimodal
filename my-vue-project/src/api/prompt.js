import { get, post, patch, del } from '@/utils/request'

// ---------------------------------------------------------------------------
// 提示词分类
// ---------------------------------------------------------------------------

// 分类列表：返回 { list: [{ prompt_type_id, type_name, prompt_count, create_time }] }
export const getPromptTypes = () => get('/api/v1/prompt/types')

// 新增分类：重名或 ID 被占用返回 409
export const addPromptType = (type) => post('/api/v1/prompt/types', { type })

// 删除分类：后端级联删除该分类下所有提示词
export const deletePromptType = (promptTypeId) =>
  del(`/api/v1/prompt/types/${promptTypeId}`)

// ---------------------------------------------------------------------------
// 提示词
// ---------------------------------------------------------------------------

// 提示词列表：不传 promptTypeId = 全部，按创建时间倒序
export const getPrompts = (promptTypeId, config = {}) =>
  get('/api/v1/prompt', { prompt_type_id: promptTypeId }, config)

// 批量新增提示词：接口按 formArr 接收，单次最多 100 条
export const addPrompts = (items = []) =>
  post('/api/v1/prompt', {
    formArr: items.map(({ promptTypeId, title, prompt }) => ({
      prompt_type_id: promptTypeId,
      title,
      prompt
    }))
  })

// 更新提示词标题/正文（接口不支持修改所属分类）
export const updatePrompt = (promptId, { title, prompt }) =>
  patch(`/api/v1/prompt/${promptId}`, { title, prompt })

// 删除提示词
export const deletePrompt = (promptId) => del(`/api/v1/prompt/${promptId}`)
