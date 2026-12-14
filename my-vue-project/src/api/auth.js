import { get, post, put } from '@/utils/request'

// 登录
export const login = (data) => post('/api/v1/auth/login', data)

// 注册
export const register = (data) => post('/api/v1/auth/register', data)

// 退出登录
export const logout = () => post('/api/v1/auth/logout')

// 刷新 token
export const refreshToken = (data) => post('/api/v1/auth/refresh-token', data)

// 获取用户信息（旧版接口，路径保留 /auth 前缀）；config 可传 { silentAuth: true } 静默校验
export const getUserInfo = (config) => get('/auth/user-info', undefined, config)

// 更新用户信息
export const updateUserInfo = (data) => put('/auth/user-info', data)
