<template>
  <div class="auth-page">
    <!-- 左侧品牌区 -->
    <aside class="auth-brand">
      <div class="brand-head">
        <img
          class="brand-logo"
          src="https://image-resource.mastergo.com/210325237110647/210325237110649/2f9c9e77f83667e375b3a95015fa2dc3.png"
          alt="智能汇 AI"
        />
        <span class="brand-name">智能汇 AI</span>
      </div>

      <div class="brand-hero">
        <p class="eyebrow">智能创作工作台</p>
        <h1 class="hero-title">把想法交给<br />更懂你的 AI</h1>
        <p class="hero-desc">对话、笔记与绘画集中在一处，登录后继续上次的进度。</p>
        <ul class="hero-points">
          <li>对话与提示词统一管理</li>
          <li>笔记实时保存，随取随用</li>
          <li>绘画记录按时间归档</li>
        </ul>
      </div>

      <p class="brand-footer">© 2025 智能汇 AI · 仅用于界面设计演示</p>
    </aside>

    <!-- 右侧表单区 -->
    <main class="auth-panel">
      <section class="auth-card">
        <h2 class="card-title">{{ isLogin ? '欢迎回来' : '创建你的账号' }}</h2>
        <p class="card-sub">
          {{ isLogin ? '使用账号继续进入智能汇 AI 工作台' : '注册后即可保存对话、笔记与绘画记录' }}
        </p>

        <!-- 登录 / 注册切换 -->
        <div class="auth-tabs" role="tablist">
          <button
            class="tab"
            :class="{ active: isLogin }"
            type="button"
            role="tab"
            :aria-selected="isLogin"
            @click="switchMode('login')"
          >
            登录
          </button>
          <button
            class="tab"
            :class="{ active: !isLogin }"
            type="button"
            role="tab"
            :aria-selected="!isLogin"
            @click="switchMode('register')"
          >
            注册
          </button>
        </div>

        <form class="auth-form" @submit.prevent="handleSubmit">
          <div v-if="!isLogin" class="avatar-upload">
            <button class="avatar-trigger" type="button" @click="fileInput?.click()">
              <img v-if="avatarPreview" :src="avatarPreview" alt="头像预览" />
              <span v-else class="avatar-plus">+</span>
            </button>
            <span class="avatar-tip">上传头像（可选，JPG/PNG，≤2MB）</span>
            <input
              ref="fileInput"
              class="avatar-input"
              type="file"
              accept="image/jpeg,image/png"
              @change="handleAvatarChange"
            />
          </div>

          <div class="field">
            <label for="username">账号</label>
            <div class="control">
              <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M4.5 20c1.6-3.4 4.1-5 7.5-5s5.9 1.6 7.5 5" stroke-linecap="round" />
              </svg>
              <input
                id="username"
                v-model="form.username"
                type="text"
                placeholder="用户名或邮箱"
                autocomplete="username"
              />
            </div>
          </div>

          <div class="field">
            <label for="password">密码</label>
            <div class="control">
              <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <rect x="5" y="10" width="14" height="10" rx="2.2" />
                <path d="M8 10V7.5a4 4 0 0 1 8 0V10" stroke-linecap="round" />
              </svg>
              <input
                id="password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                :placeholder="isLogin ? '请输入密码' : '请输入密码（6-30 位，含大小写字母和数字）'"
                autocomplete="current-password"
              />
              <button
                class="eye"
                type="button"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                @click="showPassword = !showPassword"
              >
                <svg v-if="showPassword" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" />
                  <circle cx="12" cy="12" r="2.6" />
                </svg>
                <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" />
                  <circle cx="12" cy="12" r="2.6" />
                  <path d="m4 20 16-16" stroke-linecap="round" />
                </svg>
              </button>
            </div>
          </div>

          <div v-if="!isLogin" class="field">
            <label for="confirm-password">确认密码</label>
            <div class="control">
              <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                <rect x="5" y="10" width="14" height="10" rx="2.2" />
                <path d="M8 10V7.5a4 4 0 0 1 8 0V10" stroke-linecap="round" />
                <path d="m9.5 14.5 1.8 1.8 3.4-3.4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <input
                id="confirm-password"
                v-model="form.confirmPassword"
                type="password"
                placeholder="请再次输入密码"
                autocomplete="new-password"
              />
            </div>
          </div>

          <div class="options">
            <label class="remember">
              <input v-model="form.remember" type="checkbox" />
              <span>记住密码</span>
            </label>
            <a v-if="isLogin" class="forgot" @click="handleForgot">忘记密码？</a>
          </div>

          <button class="submit" type="submit" :disabled="loading">
            <span>{{ loading ? '处理中...' : isLogin ? '登录' : '注册' }}</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M5 12h13M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </form>

        <p class="switch">
          {{ isLogin ? '还没有账号？' : '已有账号？' }}
          <a @click="switchMode(isLogin ? 'register' : 'login')">
            {{ isLogin ? '立即注册' : '直接登录' }}
          </a>
        </p>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { login, register } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'

const props = defineProps({
  mode: {
    type: String,
    default: 'login'
  }
})

const router = useRouter()
const authStore = useAuthStore()

const isLogin = computed(() => props.mode !== 'register')
const loading = ref(false)
const showPassword = ref(false)

// 注册头像：前端先校验类型与大小，提交时随表单一起上传
const MAX_AVATAR_SIZE = 2 * 1024 * 1024
const fileInput = ref(null)
const avatarFile = ref(null)
const avatarPreview = ref('')

const handleAvatarChange = (event) => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return

  if (!['image/jpeg', 'image/png'].includes(file.type)) {
    ElMessage.warning('头像仅支持 JPG / PNG 格式')
    return
  }
  if (file.size > MAX_AVATAR_SIZE) {
    ElMessage.warning('头像大小不能超过 2MB')
    return
  }

  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
  avatarFile.value = file
  avatarPreview.value = URL.createObjectURL(file)
}

onBeforeUnmount(() => {
  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
})

const REMEMBER_KEY = 'remembered_username'
const remembered = localStorage.getItem(REMEMBER_KEY) || ''

const form = reactive({
  username: remembered,
  password: '',
  confirmPassword: '',
  remember: Boolean(remembered)
})

// 与后端验证规则保持一致：2-20 位中文、字母或数字
const USERNAME_RE = /^[\u4e00-\u9fa5a-zA-Z0-9]+$/

const validate = () => {
  const username = form.username.trim()

  if (!username) return '请输入账号'
  if (username.length < 2 || username.length > 20 || !USERNAME_RE.test(username)) {
    return '账号需为 2-20 位中文、字母或数字'
  }
  if (!form.password) return '请输入密码'
  if (form.password.length < 6 || form.password.length > 30) return '密码长度需为 6-30 位'

  if (!isLogin.value) {
    if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(form.password)) {
      return '密码需同时包含大写字母、小写字母和数字'
    }
    if (form.password !== form.confirmPassword) return '两次输入的密码不一致'
  }
  return ''
}

const switchMode = (mode) => {
  if ((mode === 'login') === isLogin.value) return
  router.push(mode === 'register' ? '/register' : '/login')
}

const handleSubmit = async () => {
  const error = validate()
  if (error) {
    ElMessage.warning(error)
    return
  }

  loading.value = true
  try {
    const username = form.username.trim()
    let data

    if (isLogin.value) {
      data = await login({ username, password: form.password })
    } else {
      // 注册使用 multipart/form-data，头像为可选文件
      const payload = new FormData()
      payload.append('username', username)
      payload.append('password', form.password)
      if (avatarFile.value) payload.append('avatar', avatarFile.value)
      data = await register(payload)
    }

    // token 由后端通过 httpOnly Cookie 下发，前端不可读也无需存储
    if (data?.user) authStore.setUserInfo(data.user)
    authStore.setAuthenticated(true)

    // 只记住账号，不保存明文密码
    if (form.remember) {
      localStorage.setItem(REMEMBER_KEY, username)
    } else {
      localStorage.removeItem(REMEMBER_KEY)
    }

    ElMessage.success(isLogin.value ? '登录成功' : '注册成功')

    // 登录前被守卫拦截的页面，登录成功后原路返回
    const redirect = router.currentRoute.value.query.redirect
    router.push(typeof redirect === 'string' ? redirect : '/chat')
  } catch {
    // request.js 响应拦截器已统一弹出错误提示，这里不重复提示
  } finally {
    loading.value = false
  }
}

const handleForgot = () => {
  ElMessage.info('请联系管理员重置密码')
}
</script>

<style scoped lang="scss">
@use '@/styles/variables' as *;

.auth-page {
  display: flex;
  min-height: 100vh;
  background-color: $bg-page;
  font-family: 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
}

/* ---------------- 左侧品牌区 ---------------- */
.auth-brand {
  position: relative;
  display: flex;
  flex: 0 0 52.5%;
  flex-direction: column;
  padding: 44px 56px 36px;
  border-right: 1px solid $border-color;
  background-color: #fdfbf8;
  background-image:
    radial-gradient(57% 57% at 11% 10%, rgba(255, 127, 80, 0.34) 0%, rgba(255, 127, 80, 0) 100%),
    radial-gradient(60% 60% at 89% 92%, rgba(255, 127, 80, 0.34) 0%, rgba(255, 127, 80, 0) 100%);
}

.brand-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-logo {
  width: 32px;
  height: 32px;
  border: 1px solid $border-soft;
  border-radius: 9px;
  object-fit: cover;
}

.brand-name {
  font-size: 15px;
  font-weight: 600;
  color: $text-main;
}

.brand-hero {
  margin-top: 150px;
}

.eyebrow {
  margin: 0;
  font-size: 11px;
  line-height: 24.5px;
  letter-spacing: 1.98px;
  color: $text-muted;
}

.hero-title {
  margin: 14px 0 0;
  font-size: 38.79px;
  font-weight: 600;
  line-height: 47.33px;
  letter-spacing: -0.78px;
  color: $text-main;
}

.hero-desc {
  margin: 16px 0 0;
  font-size: 14px;
  line-height: 24px;
  color: $text-secondary;
}

.hero-points {
  margin: 22px 0 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    font-size: 12.5px;
    line-height: 20px;
    color: $text-secondary;

    & + li {
      margin-top: 12px;
    }

    &::before {
      width: 5px;
      height: 5px;
      margin-right: 10px;
      border-radius: 50%;
      background-color: $brand;
      content: '';
    }
  }
}

.brand-footer {
  margin: auto 0 0;
  font-size: 10.5px;
  line-height: 14.5px;
  color: $text-muted;
}

/* ---------------- 右侧表单区 ---------------- */
.auth-panel {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
  background-color: $bg-page;
}

.auth-card {
  width: 400px;
  max-width: 100%;
  padding: 31px 31px 30px;
  border-radius: 16px;
  background-color: $bg-card;
  box-shadow: 0 40px 80px -66px rgba(43, 39, 36, 0.8);
  text-align: center;
}

.card-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 26px;
  color: $text-main;
}

.card-sub {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 20.4px;
  color: $text-muted;
}

.auth-tabs {
  display: flex;
  gap: 4px;
  margin-top: 20px;
  padding: 4px;
  border-radius: 10px;
  background-color: #f6f2ed;
}

.tab {
  flex: 1;
  height: 34px;
  border: 0;
  border-radius: 8px;
  background-color: transparent;
  font-family: inherit;
  font-size: 12.5px;
  color: $text-muted;
  cursor: pointer;
  transition: color 0.15s ease;

  &.active {
    background-color: #fff;
    color: $brand;
    font-weight: 600;
    box-shadow: 0 0 14px -10px rgba(43, 39, 36, 0.6);
  }
}

.auth-form {
  margin-top: 20px;
  text-align: left;
}

.avatar-upload {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.avatar-trigger {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  padding: 0;
  overflow: hidden;
  border: 1px dashed $border-color;
  border-radius: 50%;
  background-color: #fcfbf9;
  color: $text-faint;
  cursor: pointer;
  transition: border-color 0.15s ease;

  &:hover {
    border-color: rgba(255, 127, 80, 0.6);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.avatar-plus {
  font-size: 20px;
  line-height: 1;
}

.avatar-tip {
  font-size: 11.5px;
  color: $text-muted;
}

.avatar-input {
  display: none;
}

.field {
  & + .field {
    margin-top: 13px;
  }

  label {
    display: block;
    font-size: 11.5px;
    line-height: 16px;
    letter-spacing: 0.23px;
    color: $text-muted;
  }
}

.control {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  margin-top: 6px;
  padding: 0 12px;
  border: 1px solid $border-color;
  border-radius: 10px;
  background-color: #fcfbf9;
  transition: border-color 0.15s ease;

  &:focus-within {
    border-color: rgba(255, 127, 80, 0.6);
  }

  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    font-family: inherit;
    font-size: 13.5px;
    color: $text-main;

    &::placeholder {
      color: $text-faint;
    }
  }
}

.icon {
  flex: none;
  width: 15px;
  height: 15px;
  color: $text-faint;
}

.eye {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: $text-faint;
  cursor: pointer;

  svg {
    width: 15px;
    height: 15px;
  }
}

.options {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 14px;
  font-size: 12px;
  color: $text-secondary;
}

.remember {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  cursor: pointer;

  input[type='checkbox'] {
    position: relative;
    width: 16px;
    height: 16px;
    margin: 0;
    border: 1px solid $border-color;
    border-radius: 5px;
    background-color: #fff;
    appearance: none;
    cursor: pointer;

    &:checked {
      border-color: $brand;
      background-color: $brand;

      &::after {
        position: absolute;
        top: 2px;
        left: 5px;
        width: 4px;
        height: 8px;
        border: solid #fff;
        border-width: 0 1.5px 1.5px 0;
        transform: rotate(45deg);
        content: '';
      }
    }
  }
}

.forgot {
  font-size: 11.5px;
  line-height: 16px;
  color: $brand;
  cursor: pointer;
}

.submit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 46px;
  margin-top: 18px;
  border: 0;
  border-radius: 10px;
  background-color: $brand;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.14px;
  color: #fff;
  cursor: pointer;
  transition: filter 0.15s ease, opacity 0.15s ease;

  svg {
    width: 15px;
    height: 15px;
  }

  &:hover:not(:disabled) {
    filter: brightness(0.96);
  }

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
}

.switch {
  margin: 20px 0 0;
  font-size: 11.5px;
  line-height: 16px;
  color: $text-muted;

  a {
    margin-left: 2px;
    color: $brand;
    cursor: pointer;
  }
}

@media (max-width: 960px) {
  .auth-brand {
    display: none;
  }

  .auth-panel {
    background-color: $bg-page;
  }
}
</style>
