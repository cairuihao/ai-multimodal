<template>
  <div class="workspace">
    <ChatSidebar />

    <section class="workspace__main">
      <header class="workspace__head">
        <div>
          <h1 class="workspace__title">{{ activeItem?.title || title }}</h1>
          <p class="workspace__sub">{{ description }}</p>
        </div>
      </header>

      <div class="workspace__body">
        <p class="workspace__placeholder">{{ placeholder }}</p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import ChatSidebar from '@/components/chat/ChatSidebar.vue'
import { useWorkspaceStore } from '@/stores/workspace'

const workspaceStore = useWorkspaceStore()
const activeItem = computed(() => workspaceStore.activeItem)

defineProps({
  title: {
    type: String,
    default: '笔记本'
  },
  description: {
    type: String,
    default: '记录与整理你的多模态素材'
  },
  placeholder: {
    type: String,
    default: '笔记本功能开发中'
  }
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.workspace {
  display: flex;
  height: calc(100vh - 70px);
  background-color: $bg-page;
  overflow: hidden;

  &__main {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  &__head {
    display: flex;
    align-items: center;
    flex: none;
    height: 69px;
    padding: 16px 28px 12px;
    border-bottom: 1px solid $border-soft;
    box-sizing: border-box;
  }

  &__title {
    font-size: 15px;
    font-weight: 600;
    color: $text-main;
    line-height: 21px;
  }

  &__sub {
    margin-top: 4px;
    font-size: 11px;
    color: $text-muted;
  }

  &__body {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1;
  }

  &__placeholder {
    font-size: 14px;
    color: $text-faint;
  }
}
</style>
