<template>
  <div class="notes">
    <ChatSidebar />

    <section class="notes__main">
      <header class="notes__head">
        <div>
          <h1 class="notes__title">笔记本</h1>
          <p class="notes__sub">记录与整理你的多模态素材</p>
        </div>
        <span :class="['notes__save-state', `is-${activeNote?.saveState || 'idle'}`]">
          {{ saveStateText }}
        </span>
      </header>

      <div class="notes__body">
        <div v-if="activeNote" class="notes__editor">
          <NoteEditor
            :key="activeNote.id"
            :note="activeNote"
            :loading="loadingDetail"
            @change="onEditorChange"
          />
        </div>
        <div v-else-if="loadingDetail" class="notes__placeholder">正在加载笔记...</div>
        <div v-else class="notes__placeholder">新建或选择一条笔记开始记录</div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import ChatSidebar from '@/components/chat/ChatSidebar.vue'
import NoteEditor from '@/components/note/NoteEditor.vue'
import { useWorkspaceStore } from '@/stores/workspace'
import { getNoteDetail, updateNote } from '@/api/notes'

const workspaceStore = useWorkspaceStore()
const loadingDetail = ref(false)

const notes = computed(() => workspaceStore.moduleCache.notebook.items)
const activeId = computed(() => workspaceStore.moduleCache.notebook.activeId)
const activeNote = computed(() => notes.value.find((note) => note.id === activeId.value) || null)

const saveStateText = computed(() => {
  const state = activeNote.value?.saveState
  if (state === 'saving') return '保存中...'
  if (state === 'pending') return '等待保存...'
  if (state === 'saved') return '已自动保存'
  if (state === 'error') return '保存失败，请重试'
  return loadingDetail.value ? '加载中...' : ''
})

// 自动保存策略：停止输入 3 秒后保存；持续输入最多 10 秒也会保存一次。
// 每篇笔记独立管理定时器与请求，避免并发请求互相覆盖。
const AUTOSAVE_DELAY = 3000
const AUTOSAVE_MAX_WAIT = 10000
const saveTimers = new Map()
const maxWaitTimers = new Map()
const savePromises = new Map()
let detailRequestSeq = 0

const findNote = (id) => notes.value.find((note) => note.id === id)

const loadNoteDetail = async (id) => {
  const note = findNote(id)
  if (!note || note.loaded) return

  const requestSeq = ++detailRequestSeq
  loadingDetail.value = true
  try {
    const detail = await getNoteDetail(id)
    if (requestSeq !== detailRequestSeq) return

    const index = notes.value.findIndex((item) => item.id === id)
    if (index === -1) return

    // 替换对象而不是直接修改，确保编辑器 watch 能收到详情并重新回填
    notes.value[index] = {
      ...notes.value[index],
      title: detail.title,
      content: detail.content || '',
      updatedAt: detail.updated_time,
      loaded: true,
      saveState: 'saved'
    }
  } catch {
    if (requestSeq === detailRequestSeq && findNote(id)) {
      findNote(id).saveState = 'error'
    }
  } finally {
    if (requestSeq === detailRequestSeq) loadingDetail.value = false
  }
}

const clearSaveTimers = (id) => {
  const timer = saveTimers.get(id)
  if (timer) clearTimeout(timer)
  saveTimers.delete(id)

  const maxWaitTimer = maxWaitTimers.get(id)
  if (maxWaitTimer) clearTimeout(maxWaitTimer)
  maxWaitTimers.delete(id)
}

// 安排一次自动保存：普通防抖 + 最长等待时间，避免持续输入时永远不保存
const scheduleSave = (id) => {
  const note = findNote(id)
  if (!note?.needsSave) return

  const oldTimer = saveTimers.get(id)
  if (oldTimer) clearTimeout(oldTimer)
  saveTimers.set(
    id,
    setTimeout(() => {
      saveTimers.delete(id)
      flushNote(id)
    }, AUTOSAVE_DELAY)
  )

  if (!maxWaitTimers.has(id)) {
    maxWaitTimers.set(
      id,
      setTimeout(() => {
        maxWaitTimers.delete(id)
        flushNote(id)
      }, AUTOSAVE_MAX_WAIT)
    )
  }
}

// 单篇笔记同一时间只允许一个更新请求。
// 请求期间继续输入时，只标记待保存，请求结束后再合并保存一次，不立即重复请求。
const flushNote = (id) => {
  clearSaveTimers(id)

  const note = findNote(id)
  if (!note || !note.needsSave) return Promise.resolve()
  if (savePromises.has(id)) return savePromises.get(id)

  const payload = {
    noteData: {
      title: note.title,
      content: note.content
    }
  }
  note.needsSave = false
  note.saving = true
  note.saveState = 'saving'

  const request = updateNote(id, payload)
    .then((updated) => {
      const current = findNote(id)
      if (!current) return
      current.updatedAt = updated.updated_time
      current.loaded = true
      current.saveState = current.needsSave ? 'pending' : 'saved'
      // 请求期间产生的新修改只做一次尾部保存，并重新等待防抖时间
      if (current.needsSave) scheduleSave(id)
    })
    .catch(() => {
      const current = findNote(id)
      if (current) {
        current.needsSave = true
        current.saveState = 'error'
      }
    })
    .finally(() => {
      const current = findNote(id)
      if (current) current.saving = false
      savePromises.delete(id)
    })

  savePromises.set(id, request)
  return request
}

const onEditorChange = ({ id, title, content }) => {
  const note = findNote(id)
  if (!note) return
  // 忽略程序回填或重复事件，避免没有实际变化也重新计时
  if (note.title === title && note.content === content) return

  note.title = title
  note.content = content
  note.updatedAt = Date.now()
  note.needsSave = true
  note.saveState = 'pending'
  scheduleSave(id)
}

// 切换选中笔记前先保存前一篇，再加载新笔记详情
watch(
  activeId,
  async (id, oldId) => {
    if (oldId && oldId !== id) {
      clearSaveTimers(oldId)
      // 被删除的笔记不再保存，避免删除后定时器继续发起更新请求
      if (findNote(oldId)) await flushNote(oldId)
    }
    if (id) await loadNoteDetail(id)
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  notes.value.forEach((note) => clearSaveTimers(note.id))
  // 页面离开时尝试保存所有待写入笔记，避免最后一秒输入丢失
  notes.value.forEach((note) => {
    if (note.needsSave) flushNote(note.id)
  })
})
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.notes {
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
    justify-content: space-between;
    flex: none;
    height: 69px;
    padding: 16px 28px 12px;
    border-bottom: 1px solid $border-soft;
    box-sizing: border-box;
  }

  &__title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: $text-main;
    line-height: 21px;
  }

  &__sub {
    margin: 4px 0 0;
    font-size: 11px;
    color: $text-muted;
  }

  &__save-state {
    font-size: 11px;
    color: $text-faint;

    &.is-saving,
    &.is-pending {
      color: $brand;
    }

    &.is-error {
      color: #e5533d;
    }
  }

  &__body {
    display: flex;
    flex: 1;
    min-height: 0;
    padding: 16px;
  }

  &__editor {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  &__placeholder {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #fff;
    border: 1px dashed $border-color;
    border-radius: 12px;
    color: $text-faint;
    font-size: 13px;
  }
}
</style>
