import { get, post, patch, del } from '@/utils/request'

// 会话列表（支持 type 筛选与分页）
export const getSessionList = (params) => get('/api/v1/sessions', params)

// 会话详情：会话信息 + 该会话下的聊天记录
export const getSessionDetail = (sessionId, params) =>
  get(`/api/v1/sessions/${sessionId}`, params)

// 创建会话
export const createSession = (data) => post('/api/v1/sessions', data)

// 更新会话主题名称
export const updateSessionName = (sessionId, name) =>
  patch(`/api/v1/sessions/${sessionId}`, { name })

// 删除会话（同时删除其聊天记录）
export const deleteSession = (sessionId) => del(`/api/v1/sessions/${sessionId}`)
