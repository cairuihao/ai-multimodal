<template>
  <Header v-if="!route.meta.hideHeader" />
  <main
    class="app-main"
    :class="{ 'no-header': route.meta.hideHeader, 'app-main--fixed': isFixedLayout }"
  >
    <router-view />
  </main>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import Header from '@/components/Header.vue'

const route = useRoute()

// 聊天 / 工作台是整屏定高布局：锁定页面高度，避免滚轮滚动侧栏时带动整页上下位移
const FIXED_LAYOUTS = ['/chat', '/notebook', '/aiStudio']
const isFixedLayout = computed(() => FIXED_LAYOUTS.includes(route.path))
</script>

<style scoped>
.app-main {
  padding-top: 70px;
  min-height: 100vh;
  background-color: #faf8f5;
}

.app-main.no-header {
  padding-top: 0;
}

.app-main--fixed {
  height: 100vh;
  min-height: 0;
  overflow: hidden;
}
</style>
