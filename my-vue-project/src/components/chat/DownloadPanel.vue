<template>
  <aside class="action-panel">
    <p class="action-panel__count">
      已选 <strong>{{ count }}</strong> 条回答
    </p>
    <p class="action-panel__tip">{{ tip }}</p>
    <div class="action-panel__actions">
      <el-button
        type="primary"
        size="small"
        :disabled="!count"
        :loading="loading"
        @click="$emit('confirm')"
      >
        {{ confirmText }}
      </el-button>
      <el-button size="small" @click="$emit('cancel')">取消</el-button>
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue'

// 右侧固定浮窗：批量下载 / 批量收藏共用
// mode=download：下载预览；mode=collect：确认收藏
const props = defineProps({
  mode: {
    type: String,
    default: 'download',
    validator: (value) => ['download', 'collect'].includes(value)
  },
  count: {
    type: Number,
    default: 0
  },
  loading: {
    type: Boolean,
    default: false
  }
})

defineEmits(['confirm', 'cancel'])

const isCollect = computed(() => props.mode === 'collect')
const tip = computed(() =>
  isCollect.value ? '勾选中的回答将批量加入收藏' : '可导出为图片或 text 文档'
)
const confirmText = computed(() => (isCollect.value ? '确认收藏' : '下载预览'))
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.action-panel {
  position: fixed;
  right: 24px;
  bottom: 140px;
  z-index: 30;
  width: 200px;
  padding: 14px;
  background-color: $bg-card;
  border: 1px solid $border-color;
  border-radius: 12px;
  box-shadow: 0 16px 40px -24px rgba(43, 39, 36, 0.55);

  &__count {
    font-size: 12.5px;
    color: $text-secondary;

    strong {
      color: $brand;
      font-size: 16px;
    }
  }

  &__tip {
    margin: 6px 0 12px;
    font-size: 11px;
    line-height: 16px;
    color: $text-muted;
  }

  &__actions {
    display: flex;
    gap: 8px;

    .el-button {
      flex: 1;
    }
  }
}
</style>
