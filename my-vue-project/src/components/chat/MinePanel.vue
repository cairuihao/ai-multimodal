<template>
  <teleport to="body">
    <transition name="mine-slide">
      <aside v-if="visible" class="mine-panel">
        <!-- 头部 -->
        <div class="mine-panel__head">
          <div class="mine-panel__titles">
            <h3 class="mine-panel__title">我的提示词</h3>
            <p class="mine-panel__sub">共 {{ prompts.length }} 条 · 当前「{{ activeTypeName }}」</p>
          </div>
          <button class="mine-panel__close" aria-label="关闭" @click="handleClose">
            <el-icon><Close /></el-icon>
          </button>
        </div>

        <!-- 搜索 + 新建 -->
        <div class="mine-panel__toolbar">
          <div class="mine-panel__search">
            <el-icon class="mine-panel__search-icon"><Search /></el-icon>
            <input
              v-model="keyword"
              class="mine-panel__search-input"
              type="text"
              placeholder="搜索提示词，回车确认"
              @keyup.enter="doSearch"
            />
          </div>
          <button class="mine-panel__new" @click="openNew">
            <el-icon><Plus /></el-icon>
            <span>新建</span>
          </button>
        </div>

        <!-- 分类标签：「全部」固定在最前，其余来自接口 -->
        <div class="mine-panel__tags">
          <button
            v-for="tag in tags"
            :key="tag.id"
            class="mine-panel__tag"
            :class="{ 'is-active': activeTypeId === tag.id }"
            @click="selectType(tag.id)"
          >
            {{ tag.name }}
            <el-icon
              v-if="tag.id !== ALL_TYPE_ID"
              class="mine-panel__tag-del"
              title="删除分组"
              @click.stop="removeType(tag)"
            >
              <Close />
            </el-icon>
          </button>
          <button class="mine-panel__tag mine-panel__tag--add" @click="addType">
            + 分组
          </button>
        </div>

        <!-- 提示词卡片列表 -->
        <div class="mine-panel__list">
          <p v-if="promptsLoading" class="mine-panel__empty">加载中...</p>
          <template v-else>
            <div
              v-for="item in filteredPrompts"
              :key="item.id"
              class="prompt-card"
              @click="usePrompt(item)"
            >
              <div class="prompt-card__head">
                <h4 class="prompt-card__title">{{ item.title }}</h4>
                <!-- 标题右侧操作：修改提示词 / 删除提示词 -->
                <div class="prompt-card__ops">
                  <button
                    class="prompt-card__op"
                    title="编辑提示词"
                    @click.stop="editPrompt(item)"
                  >
                    <el-icon><Edit /></el-icon>
                  </button>
                  <button
                    class="prompt-card__op prompt-card__op--danger"
                    title="删除提示词"
                    @click.stop="removePrompt(item)"
                  >
                    <el-icon><Delete /></el-icon>
                  </button>
                </div>
              </div>
              <p class="prompt-card__preview">{{ item.content }}</p>
              <span class="prompt-card__tag">{{ item.tag }}</span>
            </div>
            <p v-if="!filteredPrompts.length" class="mine-panel__empty">
              {{ activeTypeId === ALL_TYPE_ID ? '暂无提示词，点击「新建」创建' : '当前分组暂无提示词' }}
            </p>
          </template>
        </div>

        <!-- 新建 / 编辑提示词：独立弹窗（teleport 到 body，不再嵌在面板内部） -->
        <PromptCreateDialog
          v-model="showNew"
          :group-options="groupOptions"
          :default-group="activeTypeId === ALL_TYPE_ID ? '' : activeTypeId"
          :prompt="editingPrompt"
          @saved="onPromptSaved"
        />
      </aside>
    </transition>
  </teleport>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Close, Search, Plus, Edit, Delete } from '@element-plus/icons-vue'
import PromptCreateDialog from '@/components/chat/PromptCreateDialog.vue'
import {
  getPromptTypes,
  addPromptType,
  deletePromptType,
  getPrompts,
  addPrompts,
  updatePrompt,
  deletePrompt
} from '@/api/prompt'

// 「全部」是前端固定的虚拟分类，不落库
const ALL_TYPE_ID = 'all'
// 当前选中分类的本地缓存键：刷新页面后仍按上次选择筛选
const ACTIVE_TYPE_KEY = 'ai_multimodal_active_prompt_type_id'

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue', 'use-prompt'])

const visible = computed(() => props.modelValue)
const handleClose = () => emit('update:modelValue', false)

// 状态：分类列表 + 当前选中的分类
const categories = ref([])
const activeTypeId = ref(localStorage.getItem(ACTIVE_TYPE_KEY) || ALL_TYPE_ID)
const tags = computed(() => [
  { id: ALL_TYPE_ID, name: '全部' },
  ...categories.value.map((item) => ({
    id: item.prompt_type_id,
    name: item.type_name,
    promptCount: item.prompt_count ?? 0
  }))
])
const activeTypeName = computed(
  () => tags.value.find((tag) => tag.id === activeTypeId.value)?.name || '全部'
)
// 新建提示词的可选分类（「全部」不能作为归属分类）
const groupOptions = computed(() =>
  categories.value.map((item) => ({
    id: item.prompt_type_id,
    name: item.type_name
  }))
)

// 提示词列表：由接口按当前分类返回
const prompts = ref([])
const promptsLoading = ref(false)

// 拉取分类列表；本地缓存的分类已被删除时回退到「全部」
const loadCategories = async () => {
  const data = await getPromptTypes()
  categories.value = data.list || []
  if (
    activeTypeId.value !== ALL_TYPE_ID &&
    !categories.value.some((item) => item.prompt_type_id === activeTypeId.value)
  ) {
    setActiveType(ALL_TYPE_ID)
  }
}

// 按当前分类拉取提示词
const loadPrompts = async () => {
  promptsLoading.value = true
  try {
    const data = await getPrompts(
      activeTypeId.value === ALL_TYPE_ID ? undefined : activeTypeId.value
    )
    prompts.value = (data.list || []).map((item) => ({
      id: item.prompt_id,
      typeId: item.prompt_type_id,
      title: item.title,
      content: item.prompt,
      tag: item.type_name
    }))
  } finally {
    promptsLoading.value = false
  }
}

const setActiveType = (id) => {
  activeTypeId.value = id
  localStorage.setItem(ACTIVE_TYPE_KEY, id)
}

// 切换分类：持久化选中态并按新分类重新拉取
const selectType = (id) => {
  if (activeTypeId.value === id) return
  setActiveType(id)
  keyword.value = ''
  loadPrompts().catch(() => {})
}

const keyword = ref('')
const doSearch = () => {
  // 回车确认：过滤已由 computed 实时响应，此处仅作聚焦反馈
}

// 点击某条提示词卡片 → 把正文抛给父组件填充到聊天输入框
const usePrompt = (item) => emit('use-prompt', item.content)

// 编辑提示词：复用同一个弹窗，传入当前记录即进入编辑模式
const editingPrompt = ref(null)
const editPrompt = (item) => {
  editingPrompt.value = item
  showNew.value = true
}

// 删除提示词（接口删除后刷新列表与分类数量）
const removePrompt = async (item) => {
  try {
    await ElMessageBox.confirm(`确定删除提示词「${item.title}」？`, '删除提示词', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await deletePrompt(item.id)
    ElMessage.success('提示词已删除')
    await loadPrompts()
    loadCategories().catch(() => {})
  } catch {
    // 错误提示已由请求拦截器统一处理
  }
}

// 搜索框只做本地关键字过滤，分类筛选由接口完成
const filteredPrompts = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k) return prompts.value
  return prompts.value.filter(
    (p) => p.title.toLowerCase().includes(k) || p.content.toLowerCase().includes(k)
  )
})

// 新建分类：弹窗输入，成功后刷新列表并切到新分类
const addType = async () => {
  let name = ''
  try {
    const { value } = await ElMessageBox.prompt('请输入新的分组名称', '新建分组', {
      confirmButtonText: '创建',
      cancelButtonText: '取消',
      inputPlaceholder: '最多 255 个字符',
      inputValidator: (val) => {
        const text = (val || '').trim()
        if (!text) return '分组名称不能为空'
        if (text.length > 255) return '分组名称最多 255 个字符'
        if (categories.value.some((item) => item.type_name === text)) return '该分组已存在'
        return true
      }
    })
    name = value.trim()
  } catch {
    return
  }
  try {
    const data = await addPromptType(name)
    ElMessage.success('分组已创建')
    await loadCategories()
    if (data?.prompt_type_id) {
      setActiveType(data.prompt_type_id)
    }
    await loadPrompts()
  } catch {
    // 重名等错误已由请求拦截器提示
  }
}

// 删除分类：确认后级联删除该分类下所有提示词
const removeType = async (tag) => {
  const count = tag.promptCount ?? 0
  const message = count
    ? `删除分组「${tag.name}」会同时删除该分组下的 ${count} 条提示词，确定删除？`
    : `确定删除分组「${tag.name}」？`
  try {
    await ElMessageBox.confirm(message, '删除分组', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await deletePromptType(tag.id)
    ElMessage.success('分组已删除')
    const wasActive = activeTypeId.value === tag.id
    await loadCategories()
    if (wasActive) setActiveType(ALL_TYPE_ID)
    await loadPrompts()
  } catch {
    // 错误提示已由请求拦截器统一处理
  }
}

// 新建提示词：弹窗状态由面板控制，表单在 PromptCreateDialog 内部
const showNew = ref(false)
const openNew = () => {
  if (!groupOptions.value.length) {
    ElMessage.warning('请先新建分组，再添加提示词')
    return
  }
  editingPrompt.value = null
  showNew.value = true
}

// 弹窗保存成功：新建走批量新增接口，编辑走更新接口，成功后按当前分类刷新
const onPromptSaved = async (payload) => {
  try {
    if (payload.isEdit) {
      await updatePrompt(payload.id, { title: payload.title, prompt: payload.content })
      ElMessage.success('提示词已更新')
    } else {
      const items = payload.items || []
      await addPrompts(
        items.map((item) => ({
          promptTypeId: item.groupId,
          title: item.title,
          prompt: item.content
        }))
      )
      ElMessage.success(`已新建 ${items.length} 条提示词`)
      // 当前按某个分类筛选且新提示词不属于该分类时，切到第一条提示词的分类
      const firstGroupId = items[0]?.groupId
      if (
        firstGroupId &&
        activeTypeId.value !== ALL_TYPE_ID &&
        activeTypeId.value !== firstGroupId
      ) {
        setActiveType(firstGroupId)
      }
    }
    await loadPrompts()
    loadCategories().catch(() => {})
  } catch {
    // 错误提示已由请求拦截器统一处理
  }
}

// 打开面板：加载分类与当前分类下的提示词；关闭时清空搜索词
watch(visible, async (open) => {
  if (!open) {
    keyword.value = ''
    return
  }
  try {
    await loadCategories()
    await loadPrompts()
  } catch {
    // 错误提示已由请求拦截器统一处理
  }
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.mine-panel {
  position: fixed;
  top: 86px;
  right: 76px;
  z-index: 999;
  width: 320px;
  max-height: calc(100vh - 100px);
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid $border-color;
  border-radius: 14px;
  box-shadow: 0 18px 48px -32px rgba(43, 39, 36, 0.5);
  box-sizing: border-box;
  overflow: hidden;

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 16px 14px 12px 16px;
    flex: none;
  }

  &__titles {
    display: flex;
    flex-direction: column;
  }

  &__title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 24.5px;
    letter-spacing: 0.15px;
    color: $text-main;
  }

  &__sub {
    margin: 1px 0 0;
    font-size: 11.5px;
    font-weight: 400;
    line-height: 16px;
    color: $text-muted;
  }

  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: $text-muted;
    cursor: pointer;
    transition: background 0.2s, color 0.2s;

    .el-icon {
      font-size: 15px;
    }

    &:hover {
      background: #f1eeea;
      color: $text-main;
    }
  }

  &__toolbar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
    flex: none;
  }

  &__search {
    display: flex;
    align-items: center;
    gap: 7px;
    flex: 1;
    min-width: 0;
    height: 40px;
    padding: 0 12px;
    background: #fcfbf9;
    border: 1px solid $border-color;
    border-radius: 10px;
    box-sizing: border-box;

    &-icon {
      font-size: 15px;
      color: $text-muted;
    }

    &-input {
      flex: 1;
      min-width: 0;
      border: none;
      outline: none;
      background: transparent;
      font-size: 12.5px;
      line-height: 15px;
      color: $text-main;

      &::placeholder {
        color: $text-main;
      }
    }
  }

  &__new {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 2px;
    width: 53px;
    height: 40px;
    padding: 0;
    border: none;
    border-radius: 10px;
    background: $brand;
    color: #fff;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 24.5px;
    cursor: pointer;
    transition: opacity 0.2s;

    .el-icon {
      font-size: 13px;
    }

    &:hover {
      opacity: 0.9;
    }
  }

  &__tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 12px 14px 4px;
    flex: none;
  }

  &__tag {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 26px;
    padding: 0 11px;
    border: 1px solid $border-color;
    border-radius: 999px;
    background: #fff;
    color: $text-secondary;
    font-size: 11.5px;
    font-weight: 400;
    line-height: 24px;
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;

    &:hover {
      border-color: $brand-border;
      color: $brand;
    }

    &.is-active {
      background: $brand-soft;
      border-color: $brand-border;
      color: $brand;
      font-weight: 500;
    }

    &--add {
      color: $brand;
      border-style: dashed;
      border-color: $brand-border;
    }

    // 分类右上角的删除入口：悬停时显现
    &-del {
      font-size: 11px;
      color: $text-muted;
      border-radius: 50%;
      opacity: 0;
      transition: opacity 0.2s, color 0.2s;

      &:hover {
        color: #e5533d;
      }
    }

    &:hover &-del,
    &.is-active &-del {
      opacity: 1;
    }
  }

  &__list {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 14px 16px;
    overflow-y: auto;
  }

  &__empty {
    text-align: center;
    font-size: 12px;
    color: $text-faint;
    padding: 40px 0;
  }
}

.prompt-card {
  padding: 13px;
  background: #fff;
  border: 1px solid $border-soft;
  border-radius: 10px;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;

  &:hover {
    border-color: $brand-border;
    box-shadow: 0 4px 14px -8px rgba(255, 127, 80, 0.4);
  }

  &__head {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }

  &__title {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    line-height: 19.5px;
    color: $text-main;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  // 标题右侧：修改 / 删除
  &__ops {
    display: flex;
    flex: none;
    align-items: center;
    gap: 2px;
  }

  &__op {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: $text-muted;
    font-size: 13px;
    cursor: pointer;
    transition: background 0.2s, color 0.2s;

    &:hover {
      background: $brand-soft;
      color: $brand;
    }

    &--danger:hover {
      background: #fdeceb;
      color: #d9534f;
    }
  }

  &__preview {
    margin: 6px 0 0;
    font-size: 12px;
    font-weight: 400;
    line-height: 19.8px;
    color: $text-muted;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__tag {
    display: inline-block;
    margin-top: 9px;
    padding: 0 8px;
    height: 18.5px;
    line-height: 18.5px;
    background: #f6f2ed;
    border-radius: 999px;
    font-size: 10.5px;
    color: $text-muted;
  }
}

.mine-slide-enter-active,
.mine-slide-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.mine-slide-enter-from,
.mine-slide-leave-to {
  opacity: 0;
  transform: translateX(16px);
}
</style>
