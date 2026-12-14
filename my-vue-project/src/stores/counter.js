import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * 演示 store（Setup 写法）：
 * count   —— state
 * increment / reset —— actions
 */
export const useCounterStore = defineStore('counter', () => {
  const count = ref(0)
  const increment = () => {
    count.value++
  }
  const reset = () => {
    count.value = 0
  }
  return { count, increment, reset }
})
