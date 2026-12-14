import { del, get, post, patch } from '@/utils/request'

// 创建笔记：后端会在同一事务中创建 note 类型会话和笔记
export const createNote = (data) => post('/api/v1/notes', data)

// 根据 sessionId 获取笔记详情
export const getNoteDetail = (sessionId) => get(`/api/v1/notes/${sessionId}`)

// 更新笔记标题和内容
export const updateNote = (sessionId, data) => patch(`/api/v1/notes/${sessionId}`, data)

// 删除笔记（后端软删除，并从笔记会话列表中隐藏）
export const deleteNote = (sessionId) => del(`/api/v1/notes/${sessionId}`)
