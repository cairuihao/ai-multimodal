<template>
  <teleport to="body">
    <transition name="prompt-dialog-fade">
      <div v-if="visible" class="prompt-dialog" @click.self="handleClose">
        <div class="prompt-dialog__mask" @click="handleClose" />
        <div class="prompt-dialog__panel" @click.stop>
          <div class="prompt-dialog__head">
            <h3 class="prompt-dialog__title">
              {{ isEdit ? '编辑提示词' : '新建提示词' }}
            </h3>
            <button class="prompt-dialog__close" aria-label="关闭" @click="handleClose">
              <el-icon><Close /></el-icon>
            </button>
          </div>

          <!-- 新建：多行表单（最多 10 条）；编辑：单行预填 -->
          <div class="prompt-dialog__body">
            <div v-for="(form, index) in forms" :key="form.key" class="prompt-form">
              <div class="prompt-form__head">
                <el-select
                  v-model="form.group"
                  class="prompt-form__select"
                  placeholder="选择分组"
                  :disabled="isEdit"
                >
                  <el-option
                    v-for="item in groupOptions"
                    :key="item.id"
                    :label="item.name"
                    :value="item.id"
                  />
                </el-select>
                <span v-if="!isEdit" class="prompt-form__index">
                  {{ index + 1 }}/{{ MAX_FORMS }}
                </span>
                <button
                  v-if="!isEdit && forms.length > 1"
                  class="prompt-form__op prompt-form__op--danger"
                  title="删除这一条"
                  @click="removeForm(index)"
                >
                  <el-icon><Delete /></el-icon>
                </button>
              </div>
              <el-input
                v-model="form.title"
                class="prompt-dialog__input"
                placeholder="提示词标题"
                maxlength="30"
              />
              <el-input
                v-model="form.content"
                class="prompt-dialog__textarea"
                type="textarea"
                :rows="4"
                placeholder="提示词正文内容"
                resize="none"
              />
              <!-- 每条表单下方：添加下一条，最多 10 条 -->
              <div v-if="!isEdit" class="prompt-form__add">
                <button
                  class="prompt-form__op"
                  :disabled="forms.length >= MAX_FORMS"
                  :title="forms.length >= MAX_FORMS ? '一次最多新建 10 条提示词' : '添加下一条提示词'"
                  @click="addForm"
                >
                  <el-icon><Plus /></el-icon>
                </button>
              </div>
            </div>
          </div>

          <div class="prompt-dialog__foot">
            <span class="prompt-dialog__hint">
              {{ isEdit ? '仅支持修改标题与正文' : `共 ${forms.length} / ${MAX_FORMS} 条` }}
            </span>
            <div class="prompt-dialog__btns">
              <button class="prompt-dialog__btn prompt-dialog__btn--ghost" @click="handleClose">
                取消
              </button>
              <button class="prompt-dialog__btn prompt-dialog__btn--primary" @click="handleSave">
                保存
              </button>
            </div>
          </div>
        </div>
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Close, Plus, Delete } from '@element-plus/icons-vue'

// 新建提示词：一次最多提交 10 条
const MAX_FORMS = 10

// 新建 / 编辑提示词：独立弹窗（teleport 到 body，不再嵌在「我的提示词」面板内部）
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  groupOptions: { type: Array, default: () => [] },
  defaultGroup: { type: String, default: '' },
  // 传入即编辑模式：用已有提示词预填表单
  prompt: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'saved'])

const visible = computed(() => props.modelValue)
const isEdit = computed(() => Boolean(props.prompt))

// 表单行：key 仅用于 v-for 渲染，不提交给接口
let formSeq = 0
const createForm = () => ({
  key: ++formSeq,
  group: props.defaultGroup || props.groupOptions[0]?.id || '',
  title: '',
  content: ''
})

const forms = ref([createForm()])

// 每次打开都重置：编辑模式单行预填，新建模式从一行空表单开始
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    if (props.prompt) {
      forms.value = [
        {
          key: ++formSeq,
          group: props.prompt.typeId || props.defaultGroup || props.groupOptions[0]?.id || '',
          title: props.prompt.title || '',
          content: props.prompt.content || ''
        }
      ]
      return
    }
    forms.value = [createForm()]
  },
  { immediate: true }
)

// 添加一条表单：上限 10 条
const addForm = () => {
  if (forms.value.length >= MAX_FORMS) {
    ElMessage.warning(`一次最多新建 ${MAX_FORMS} 条提示词`)
    return
  }
  forms.value.push(createForm())
}

// 删除某一条表单（至少保留一条）
const removeForm = (index) => {
  if (forms.value.length <= 1) return
  forms.value.splice(index, 1)
}

const handleClose = () => emit('update:modelValue', false)

const handleSave = () => {
  // 编辑模式：只更新标题与正文
  if (isEdit.value) {
    const form = forms.value[0]
    const title = form.title.trim()
    const content = form.content.trim()
    if (!title) {
      ElMessage.warning('请输入提示词标题')
      return
    }
    if (!content) {
      ElMessage.warning('请输入提示词正文内容')
      return
    }
    emit('saved', {
      isEdit: true,
      id: props.prompt?.id ?? '',
      groupId: form.group,
      title,
      content
    })
    handleClose()
    return
  }

  // 新建模式：逐条校验后一次性提交，接口失败由父组件提示
  const items = []
  for (let i = 0; i < forms.value.length; i++) {
    const form = forms.value[i]
    const title = form.title.trim()
    const content = form.content.trim()
    if (!form.group) {
      ElMessage.warning(`第 ${i + 1} 条：请选择分组`)
      return
    }
    if (!title) {
      ElMessage.warning(`第 ${i + 1} 条：请输入提示词标题`)
      return
    }
    if (!content) {
      ElMessage.warning(`第 ${i + 1} 条：请输入提示词正文内容`)
      return
    }
    items.push({ groupId: form.group, title, content })
  }

  emit('saved', { isEdit: false, items })
  handleClose()
}
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.prompt-dialog {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;

  &__mask {
    position: absolute;
    inset: 0;
    background: rgba(38, 34, 31, 0.28);
    backdrop-filter: blur(3px);
  }

  &__panel {
    position: relative;
    width: 440px;
    max-width: calc(100vw - 48px);
    padding: 18px 20px 16px;
    background: #fff;
    border: 1px solid $border-color;
    border-radius: 14px;
    box-shadow: 0 40px 80px -50px rgba(43, 39, 36, 0.65);
    box-sizing: border-box;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }

  &__title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 24.5px;
    color: $text-main;
  }

  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: none;
    border-radius: 9999px;
    background: #f1eeea;
    color: $text-muted;
    cursor: pointer;
    transition: background 0.2s, color 0.2s;

    .el-icon {
      font-size: 15px;
    }

    &:hover {
      background: $brand-soft;
      color: $brand;
    }
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    // 多条表单时弹窗内滚动，避免超出视口
    max-height: calc(100vh - 240px);
    padding-right: 4px;
    overflow-y: auto;
  }

  &__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 16px;
  }

  &__hint {
    font-size: 11.5px;
    color: $text-muted;
  }

  &__btns {
    display: flex;
    gap: 8px;
  }

  &__btn {
    height: 36px;
    padding: 0 16px;
    border: none;
    border-radius: 10px;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition: opacity 0.2s;

    &:hover {
      opacity: 0.9;
    }

    &--ghost {
      border: 1px solid $brand-border;
      background: $brand-soft;
      color: $brand;
    }

    &--primary {
      background: $brand;
      color: #fff;
    }
  }
}

.prompt-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 12px;
  border-bottom: 1px dashed $border-soft;

  &:last-child {
    padding-bottom: 0;
    border-bottom: none;
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__select {
    flex: 1;
    min-width: 0;
  }

  &__index {
    flex: none;
    font-size: 11px;
    color: $text-faint;
  }

  // 添加 / 删除单条表单的图标按钮
  &__op {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px dashed $brand-border;
    border-radius: 8px;
    background: #fff;
    color: $brand;
    font-size: 13px;
    cursor: pointer;
    transition: background-color 0.2s, border-color 0.2s, color 0.2s, opacity 0.2s;

    &:hover {
      background: $brand-soft;
    }

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    &--danger {
      border-style: solid;
      border-color: $border-color;
      color: $text-muted;

      &:hover {
        border-color: #f0bdb4;
        background: #fdf1ee;
        color: #e5533d;
      }
    }
  }

  &__add {
    display: flex;
    justify-content: center;
  }
}

.prompt-dialog :deep(.el-input) {
  width: 100%;
}

.prompt-dialog :deep(.el-input__wrapper) {
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px $border-color;
  padding: 1px 11px;
}

.prompt-dialog :deep(.el-textarea__inner) {
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px $border-color;
  font-size: 13px;
  line-height: 21px;
}

.prompt-dialog :deep(.el-input__inner) {
  font-size: 13px;
}

.prompt-dialog-fade-enter-active,
.prompt-dialog-fade-leave-active {
  transition: opacity 0.2s ease;

  .prompt-dialog__panel {
    transition: transform 0.22s ease;
  }
}

.prompt-dialog-fade-enter-from,
.prompt-dialog-fade-leave-to {
  opacity: 0;

  .prompt-dialog__panel {
    transform: translateY(10px) scale(0.98);
  }
}
</style>
