<template>
  <header class="app-header">
    <!-- 左侧：Logo 展示区 -->
    <div class="logo">
      <div class="logo__mark">
        <el-icon><MagicStick /></el-icon>
      </div>
      <span class="logo__text">智能汇 AI</span>
    </div>

    <!-- 中间：导航菜单区 -->
    <nav class="nav">
      <router-link
        v-for="item in menus"
        :key="item.path"
        :to="item.path"
        class="nav__item"
      >
        <el-icon class="nav__icon"><component :is="item.icon" /></el-icon>
        <span>{{ item.name }}</span>
      </router-link>
    </nav>

    <!-- 右侧：用户信息下拉菜单区 -->
    <el-dropdown trigger="click" @command="handleCommand">
      <div class="user">
        <div v-if="avatarUrl" class="user__avatar user__avatar--img">
          <img :src="avatarUrl" :alt="userName" @error="onAvatarError" />
        </div>
        <div v-else class="user__avatar">{{ avatarText }}</div>
        <span class="user__name">{{ userName }}</span>
        <el-icon class="user__arrow"><ArrowDown /></el-icon>
      </div>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item
            v-for="item in userMenus"
            :key="item.command"
            :command="item.command"
          >
            <el-icon><component :is="item.icon" /></el-icon>
            {{ item.label }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </header>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ChatDotRound,
  Notebook,
  Brush,
  ArrowDown,
  MagicStick,
  User,
  Setting,
  SwitchButton
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'

defineProps({
  // 导航菜单配置：名称 / 路由路径 / Element Plus 图标
  menus: {
    type: Array,
    default: () => [
      { name: '聊天室', path: '/chat', icon: ChatDotRound },
      { name: '笔记本', path: '/notebook', icon: Notebook },
      { name: 'AI画室', path: '/aiStudio', icon: Brush }
    ]
  }
})

const router = useRouter()
const authStore = useAuthStore()

// 用户名与头像均来自登录态（authStore.userInfo），登录/刷新后自动与后端同步
const userName = computed(() => authStore.userInfo?.username || '用户')
const avatarText = computed(() => (userName.value || '?').slice(0, 1))

// 头像加载失败时回退到首字母占位
const avatarFailed = ref(false)
const onAvatarError = () => {
  avatarFailed.value = true
}
// 后端返回相对路径（/uploads/...）：开发由 Vite 代理同源转发到后端，
// 生产同站部署时直接命中后端；若为绝对 http(s) URL 则原样使用
const avatarUrl = computed(() => {
  if (avatarFailed.value) return ''
  return authStore.userInfo?.avatar || ''
})

const userMenus = [
  { label: '个人资料', command: 'profile', icon: User },
  { label: '设置', command: 'settings', icon: Setting },
  { label: '退出登录', command: 'logout', icon: SwitchButton }
]

const handleCommand = async (command) => {
  if (command === 'logout') {
    await authStore.logout()
    ElMessage.success('已退出登录')
    router.push('/login')
    return
  }
  ElMessage.info(command === 'profile' ? '打开个人资料' : '打开设置')
}
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.app-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  height: 70px;
  padding: 0 24px;
  background-color: rgba(255, 255, 255, 0.9);
  border-bottom: 1px solid $border-color;
  backdrop-filter: blur(8px);
  box-sizing: border-box;

  // ---------- 左侧 Logo ----------
  .logo {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 216px;
    padding-left: 0;

    &__mark {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border-radius: 9px;
      color: #fff;
      font-size: 17px;
      background: linear-gradient(135deg, $brand, #ff9b78);
      border: 1px solid $border-soft;
    }

    &__text {
      font-size: 15.5px;
      font-weight: 600;
      letter-spacing: 0.16px;
      color: $text-main;
      white-space: nowrap;
    }
  }

  // ---------- 中间导航 ----------
  .nav {
    display: flex;
    align-items: center;
    flex: 1;
    gap: 4px;

    &__item {
      display: flex;
      align-items: center;
      gap: 7px;
      height: 38px;
      padding: 0 14px;
      border-radius: 10px;
      font-size: 13px;
      color: $text-muted;
      text-decoration: none;
      transition: background-color 0.2s, color 0.2s;

      &:hover {
        background-color: $bg-page;
      }

      // 当前路由匹配（激活态）
      &.router-link-active {
        background-color: $brand-soft;
        color: $brand;
        font-weight: 600;
      }
    }

    &__icon {
      font-size: 15px;
    }
  }

  // ---------- 右侧用户信息 ----------
  .user {
    display: flex;
    align-items: center;
    gap: 9px;
    height: 40px;
    padding: 0 12px 0 6px;
    border-radius: 999px;
    cursor: pointer;
    transition: background-color 0.2s;

    &:hover {
      background-color: $bg-page;
    }

    &__avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      font-size: 12px;
      font-weight: 600;
      color: #fff;
      background: linear-gradient(135deg, #ffb08f, $brand);
      border: 1px solid $border-soft;

      &--img {
        padding: 0;
        overflow: hidden;

        img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
      }
    }

    &__name {
      font-size: 12.5px;
      color: $text-secondary;
      white-space: nowrap;
    }

    &__arrow {
      font-size: 12px;
      color: $text-muted;
    }
  }
}
</style>
