<template>
  <div ref="rootRef" class="select">
    <!-- 触发按钮：参数名 + 当前值 + 下拉箭头 -->
    <button class="select__trigger" type="button" @click="open = !open">
      <span class="select__label">{{ label }}</span>
      <span class="select__value">{{ currentText }}</span>
      <svg
        viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round" :class="{ 'is-open': open }"
      ><path d="m6 9 6 6 6-6" /></svg>
    </button>

    <!-- 选项浮层：位于底部输入区，向上弹出 -->
    <ul v-if="open" class="select__menu">
      <li
        v-for="opt in options"
        :key="opt.value"
        class="select__option"
        :class="{ 'is-active': opt.value === modelValue }"
        @click="choose(opt)"
      >
        <span>{{ opt.label }}</span>
        <svg v-if="opt.value === modelValue" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.5 4.5L19 7" /></svg>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  label: { type: String, default: '' },
  modelValue: { type: [String, Number], default: '' },
  // options: [{ label, value, short? }]；short 用于触发按钮上的紧凑显示
  options: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue'])

const open = ref(false)
const rootRef = ref(null)

const current = computed(() => props.options.find((o) => o.value === props.modelValue))
const currentText = computed(() => current.value?.short || current.value?.label || '')

const choose = (opt) => {
  emit('update:modelValue', opt.value)
  open.value = false
}

// 点击组件外部时收起菜单
const onDocClick = (e) => {
  if (rootRef.value && !rootRef.value.contains(e.target)) open.value = false
}
onMounted(() => document.addEventListener('mousedown', onDocClick))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocClick))
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.select {
  position: relative;

  &__trigger {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: $bg-card;
    border: 1px solid $border-color;
    border-radius: 8px;
    cursor: pointer;
    font-size: 12px;
    transition: border-color 0.15s;

    &:hover { border-color: $brand-border; }

    svg { color: $text-faint; transition: transform 0.18s; }
    svg.is-open { transform: rotate(180deg); }
  }

  &__label { color: $text-faint; }
  &__value { color: $text-secondary; font-weight: 500; }

  &__menu {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 0;
    min-width: 100%;
    margin: 0;
    padding: 6px;
    list-style: none;
    background: $bg-card;
    border: 1px solid $border-soft;
    border-radius: 10px;
    box-shadow: 0 12px 32px -12px rgba(38, 34, 31, 0.28);
    z-index: 20;
  }

  &__option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    border-radius: 7px;
    font-size: 12.5px;
    color: $text-body;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.12s;

    &:hover { background: $brand-soft; }
    &.is-active { color: $primary; font-weight: 500; }
  }
}
</style>
