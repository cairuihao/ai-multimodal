// 账号相关参数校验，返回第一条错误信息；通过时返回空字符串
const USERNAME_RE = /^[\u4e00-\u9fa5a-zA-Z0-9]+$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const validateRegister = ({ username, password, email }) => {
  const name = typeof username === 'string' ? username.trim() : ''

  if (!name) return '请输入账号'
  if (name.length < 2 || name.length > 20 || !USERNAME_RE.test(name)) {
    return '账号需为 2-20 位中文、字母或数字'
  }

  if (!password || typeof password !== 'string') return '请输入密码'
  if (password.length < 6 || password.length > 30) return '密码长度需为 6-30 位'
  if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
    return '密码需同时包含大写字母、小写字母和数字'
  }

  if (email && !EMAIL_RE.test(String(email).trim())) return '邮箱格式不正确'

  return ''
}

export const validateLogin = ({ username, password }) => {
  if (!username || !String(username).trim()) return '请输入账号'
  if (!password || typeof password !== 'string') return '请输入密码'
  return ''
}
