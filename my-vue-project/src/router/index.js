import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes = [
  {
    path: '/',
    redirect: '/chat'
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/AuthView.vue'),
    props: { mode: 'login' },
    meta: { title: '登录', hideHeader: true, public: true }
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/AuthView.vue'),
    props: { mode: 'register' },
    meta: { title: '注册', hideHeader: true, public: true }
  },
  {
    path: '/home',
    name: 'home',
    component: () => import('@/views/HomeView.vue'),
    meta: { title: '首页' }
  },
  {
    path: '/chat',
    name: 'chat',
    component: () => import('@/views/ChatView.vue'),
    meta: { title: '聊天室' }
  },
  {
    path: '/notebook',
    name: 'notebook',
    component: () => import('@/views/NotesView.vue'),
    meta: { title: '笔记本' }
  },
  {
    path: '/notes',
    redirect: '/notebook'
  },
  {
    path: '/aiStudio',
    name: 'aiStudio',
    component: () => import('@/views/AiStudioView.vue'),
    meta: { title: 'AI画室' }
  },
  {
    path: '/studio',
    redirect: '/aiStudio'
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

// 全局路由守卫：
// 1. 未登录访问受保护页面 → 跳登录页，并记录来源地址，登录后可回跳
// 2. 已登录访问登录/注册页 → 直接进入聊天室，避免重复登录
// 登录态依据：cookie 中的 token，由 fetchUserInfo 校验（HttpOnly 前端不可读）
router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  // 首次导航（或页面刷新后）：先校验 cookie 登录态，再决定是否放行
  if (!authStore.checked) {
    await authStore.fetchUserInfo()
  }

  const isLoggedIn = authStore.isAuthenticated
  const isPublic = to.meta.public === true

  if (!isPublic && !isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }

  if (isPublic && isLoggedIn) {
    return { path: '/chat' }
  }

  return true
})

export default router
