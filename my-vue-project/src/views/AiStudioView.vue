<template>
  <div class="studio">
    <ChatSidebar />

    <section class="studio__main">
      <!-- 未选中绘画：只展示空状态，标题、记录区与输入区都不渲染 -->
      <div v-if="!hasSession" class="studio__placeholder">
        <p class="studio__placeholder-title">暂无绘画</p>
        <p class="studio__placeholder-tip">点击左上角「新建绘画」开始创作</p>
      </div>

      <!-- 顶部标题栏：当前绘画会话信息 + 参数标签 -->
      <header v-if="hasSession" class="studio__head">
        <div class="studio__head-left">
          <h1 class="studio__title">{{ sessionTitle }}</h1>
          <p class="studio__sub">{{ sessionSub }}</p>
        </div>
        <div class="studio__tags">
          <span class="studio__tag">{{ selectedSize.short }}</span>
          <span class="studio__tag">{{ selectedStyle }}</span>
          <span class="studio__tag">{{ selectedCount }} 张</span>
        </div>
      </header>

      <!-- 图像记录：虚拟滚动 + 上滑分页加载更早记录 -->
      <div v-if="hasSession" class="studio__body">
        <VirtualMessageList
          v-if="messages.length"
          :items="messages"
          :session-key="activeSessionId"
          :loading-more="loadingMore"
          :has-more="hasMore"
          :estimate-height="320"
          @reach-top="loadOlder"
        >
          <template #default="{ item }">
            <div class="msg" :class="`msg--${item.role}`">
              <!-- 头像：用户暖色、AI 品牌橙 -->
              <div class="msg__avatar" :class="`msg__avatar--${item.role}`">
                <span v-if="item.role === 'user'">我</span>
                <span v-else>AI</span>
              </div>

              <div class="msg__body">
                <div class="msg__meta">
                  <span class="msg__author">{{ item.role === 'user' ? '我' : '智能汇 AI' }}</span>
                  <span class="msg__dot">·</span>
                  <span class="msg__time">{{ item.time }}</span>
                </div>

                <!-- 用户提示词气泡 -->
                <div v-if="item.role === 'user'" class="msg__bubble">{{ item.text }}</div>

                <!-- AI 生成卡片 -->
                <template v-else>
                  <!-- 生成中：提示词下方的占位加载，不占用全屏 -->
                  <div v-if="item.loading" class="gen-card gen-card--loading">
                    <div class="gen-card__grid" :class="{ 'is-single': item.count === 1 }">
                      <div
                        v-for="i in item.count"
                        :key="i"
                        class="gen-image gen-image--skeleton"
                        :style="{ aspectRatio: ratioOf(item.size) }"
                      />
                    </div>
                    <div class="gen-card__meta">
                      <span>正在生成 {{ item.count }} 张图片…</span>
                    </div>
                  </div>

                  <div v-else class="gen-card">
                    <div class="gen-card__grid" :class="{ 'is-single': item.images.length === 1 }">
                      <div
                        v-for="img in item.images"
                        :key="img.id"
                        class="gen-image"
                        :style="{ aspectRatio: ratioOf(item.size) }"
                      >
                        <img :src="img.url" :alt="item.prompt" loading="lazy" />
                        <div class="gen-image__actions">
                          <!-- 收藏：单张图片维度 -->
                          <button
                            class="gen-image__btn"
                            :class="{ 'is-active': isCollected(item, img.index) }"
                            :disabled="img.collecting"
                            type="button"
                            :title="isCollected(item, img.index) ? '取消收藏' : '收藏'"
                            @click="toggleCollect(item, img)"
                          >
                            <svg
                              viewBox="0 0 24 24" width="15" height="15"
                              :fill="isCollected(item, img.index) ? 'currentColor' : 'none'"
                              stroke="currentColor" stroke-width="1.8"
                            >
                              <path d="M12 20s-7-4.6-9.2-9A5.2 5.2 0 0 1 12 5.6 5.2 5.2 0 0 1 21.2 11C19 15.4 12 20 12 20z" stroke-linejoin="round" />
                            </svg>
                          </button>
                          <a class="gen-image__btn" title="下载" :href="img.url" download target="_blank" rel="noreferrer">
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                              <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                            </svg>
                          </a>
                        </div>
                      </div>
                    </div>
                    <div class="gen-card__meta">
                      <span>{{ item.size }} · {{ item.images.length }} 张</span>
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </template>
        </VirtualMessageList>

        <!-- 首屏加载占位 -->
        <div v-else-if="loading" class="studio__skeleton">
          <div v-for="i in 2" :key="i" class="studio__skeleton-item" />
        </div>

        <p v-else class="studio__empty">输入提示词，开始生成图片</p>
      </div>

      <!-- 底部输入区：参数选择 + 提示词输入 + 生成 -->
      <footer v-if="hasSession" class="studio__footer">
        <div class="studio__options">
          <StudioSelect v-model="selectedSizeValue" label="图片尺寸" :options="sizeOptions" />
          <StudioSelect v-model="selectedStyle" label="绘画风格" :options="styleOptions" />
          <StudioSelect v-model="selectedCount" label="生成张数" :options="countOptions" />
        </div>

        <div class="studio__inputbar">
          <input
            v-model="draft"
            class="studio__input"
            type="text"
            placeholder="描述画面，例如：雨后的霓虹街道，电影感宽幅"
            @keyup.enter="onGenerate"
          />
          <button
            class="studio__send"
            type="button"
            :disabled="!draft.trim() || generating"
            @click="onGenerate"
          >
            {{ generating ? '生成中...' : '生成' }}
          </button>
        </div>

        <div class="studio__tip">
          <span>风格会拼接在提示词前发送，生成结果保存到当前绘画</span>
          <span>Enter 发送</span>
        </div>
      </footer>
    </section>

    <!-- 右侧固定收藏入口：有收藏时高亮 -->
    <aside class="studio-tools">
      <button
        class="studio-tools__item"
        :class="{ 'is-active': favorites.length > 0 }"
        type="button"
        :title="favorites.length ? `查看收藏（${favorites.length}）` : '暂无收藏'"
        @click="openFavorites"
      >
        <svg
          viewBox="0 0 24 24" width="17" height="17"
          :fill="favorites.length ? 'currentColor' : 'none'"
          stroke="currentColor" stroke-width="1.8"
        >
          <path d="M12 20s-7-4.6-9.2-9A5.2 5.2 0 0 1 12 5.6 5.2 5.2 0 0 1 21.2 11C19 15.4 12 20 12 20z" stroke-linejoin="round" />
        </svg>
        <span>收藏</span>
      </button>
    </aside>

    <!-- 收藏图片弹窗：横向滚动，一屏 6 张 -->
    <el-dialog
      v-model="favoritesVisible"
      width="min(1332px, 94vw)"
      append-to-body
      destroy-on-close
      class="fav-dialog"
    >
      <template #header>
        <div class="fav-head">
          <div class="fav-head__title">
            我的收藏
            <span class="fav-head__count">{{ filteredFavorites.length }} 张</span>
          </div>
          <el-input
            v-model="favoriteKeyword"
            class="fav-head__search"
            placeholder="搜索提示词过滤"
            clearable
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
        </div>
      </template>

      <div v-if="favoriteLoading" class="fav-empty">加载中…</div>
      <div v-else-if="!filteredFavorites.length" class="fav-empty">
        {{ favorites.length ? '没有匹配的收藏图片' : '暂无收藏图片' }}
      </div>
      <div v-else class="fav-scroll">
        <div class="fav-track">
          <div v-for="item in filteredFavorites" :key="item.key" class="fav-item">
            <img :src="item.url" :alt="item.prompt" loading="lazy" />
            <!-- 已收藏：点击取消收藏 -->
            <button
              class="fav-item__collect"
              type="button"
              title="取消收藏"
              :disabled="item.removing"
              @click="cancelFavorite(item)"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" stroke="currentColor" stroke-width="1.8">
                <path d="M12 20s-7-4.6-9.2-9A5.2 5.2 0 0 1 12 5.6 5.2 5.2 0 0 1 21.2 11C19 15.4 12 20 12 20z" stroke-linejoin="round" />
              </svg>
            </button>
            <p class="fav-item__prompt">{{ item.prompt }}</p>
          </div>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import ChatSidebar from '@/components/chat/ChatSidebar.vue'
import VirtualMessageList from '@/components/chat/VirtualMessageList.vue'
import StudioSelect from '@/components/studio/StudioSelect.vue'
import { useWorkspaceStore } from '@/stores/workspace'
import {
  generateImages,
  getSessionImages,
  getCollectedImages,
  collectImage,
  cancelCollectImage
} from '@/api/image'
import { formatRelativeTime } from '@/utils/dateUtil'

const workspaceStore = useWorkspaceStore()

// ===== 参数选项 =====
const sizeOptions = [
  { label: '1024 x 1024（1:1）', value: '1024x1024', short: '1024×1024' },
  { label: '864 x 1152（3:4）', value: '864x1152', short: '864×1152' },
  { label: '1280 x 720（16:9）', value: '1280x720', short: '1280×720' },
  { label: '1152 x 864（4:3）', value: '1152x864', short: '1152×864' }
]
const styleOptions = ['写实风格', '科幻风格', '现代风格', '幻想风格'].map((s) => ({ label: s, value: s }))
const countOptions = [1, 2, 4].map((n) => ({ label: `${n} 张`, value: n }))

const selectedSizeValue = ref('1024x1024')
const selectedStyle = ref('写实风格')
const selectedCount = ref(2)

const selectedSize = computed(
  () => sizeOptions.find((o) => o.value === selectedSizeValue.value) || sizeOptions[0]
)

// ===== 当前绘画会话（列表与增删由左侧栏 + workspace store 维护） =====
const activeSessionId = computed(() => workspaceStore.currentActiveId)
const hasSession = computed(() => Boolean(activeSessionId.value))
const activeItem = computed(() => workspaceStore.activeItem)
const sessionTitle = computed(() => activeItem.value?.title || '新绘画')
const sessionSub = computed(() => {
  const item = activeItem.value
  if (!item) return '暂无绘画'
  const created = item.updatedAt ? formatRelativeTime(item.updatedAt) : ''
  return `${paging.value.total} 条记录${created ? ` · 创建于 ${created}` : ''}`
})

// ===== 图像记录 =====
// 后端一条记录 = 一次生成（可能多张图），拆成「提示词 + 生成结果」两条展示
const PAGE_SIZE = 10

const messages = ref([])
const loading = ref(false)
const loadingMore = ref(false)
const generating = ref(false)
// 接口按 created_time 倒序返回（第 1 页最新），列表仍按时间正序展示
const paging = ref({ page: 0, totalPages: 0, total: 0 })
const hasMore = computed(() => paging.value.page < paging.value.totalPages)

const ratioOf = (size) => {
  const [w, h] = String(size || '').split('x').map(Number)
  return w && h ? `${w} / ${h}` : '1 / 1'
}

const toMessages = (records = []) => {
  const list = []
  records.forEach((record) => {
    const time = record.created_time ? formatRelativeTime(record.created_time * 1000) : ''
    list.push({
      id: `${record.id}-q`,
      role: 'user',
      text: record.prompt,
      time
    })
    list.push({
      id: `${record.id}-a`,
      role: 'ai',
      prompt: record.prompt,
      imageId: record.image_id,
      size: record.size,
      time,
      // 已收藏的单张图片下标（后端 collect_indexes）
      collectIndexes: Array.isArray(record.collect_indexes) ? [...record.collect_indexes] : [],
      images: (record.image_url || []).map((url, index) => ({
        id: `${record.id}-${index}`,
        url,
        index,
        collecting: false
      }))
    })
  })
  return list
}

// 首屏：取最新一页并反转成时间正序
const loadFirstPage = async (sessionId) => {
  messages.value = []
  paging.value = { page: 0, totalPages: 0, total: 0 }
  if (!sessionId) return

  loading.value = true
  try {
    const data = await getSessionImages({ session_id: sessionId, page: 1, limit: PAGE_SIZE })
    const records = [...(data.images || [])].reverse()
    messages.value = toMessages(records)
    paging.value = {
      page: 1,
      totalPages: data.pagination?.total_pages ?? 0,
      total: data.pagination?.total ?? records.length
    }
  } catch {
    messages.value = []
  } finally {
    loading.value = false
  }
}

// 上滑加载：倒序分页的下一页是更早的记录，前置到列表头部
const loadOlder = async () => {
  if (loading.value || loadingMore.value || !hasMore.value || !activeSessionId.value) return

  loadingMore.value = true
  try {
    const nextPage = paging.value.page + 1
    const data = await getSessionImages({
      session_id: activeSessionId.value,
      page: nextPage,
      limit: PAGE_SIZE
    })
    const older = toMessages([...(data.images || [])].reverse())
    const existing = new Set(messages.value.map((item) => item.id))
    messages.value = [...older.filter((item) => !existing.has(item.id)), ...messages.value]
    paging.value = {
      page: nextPage,
      totalPages: data.pagination?.total_pages ?? paging.value.totalPages,
      total: data.pagination?.total ?? paging.value.total
    }
  } catch {
    // 错误提示由请求拦截器统一处理
  } finally {
    loadingMore.value = false
  }
}

watch(activeSessionId, (id) => loadFirstPage(id), { immediate: true })

// ===== 生成 =====
const draft = ref('')

const onGenerate = async () => {
  const text = draft.value.trim()
  if (!text || generating.value) return
  if (!activeSessionId.value) {
    ElMessage.warning('请先在左侧新建绘画')
    return
  }

  // 风格拼在提示词前面一起提交
  const prompt = `${selectedStyle.value}，${text}`
  const tempId = `local-${Date.now()}`
  const time = formatRelativeTime(Date.now())
  const aiId = `${tempId}-a`
  messages.value.push({ id: `${tempId}-q`, role: 'user', text: prompt, time })
  // 提示词下方先插入占位卡片，等接口返回后原地替换
  messages.value.push({
    id: aiId,
    role: 'ai',
    loading: true,
    prompt,
    size: selectedSizeValue.value,
    count: selectedCount.value,
    time
  })

  generating.value = true
  try {
    const data = await generateImages({
      session_id: activeSessionId.value,
      prompt,
      size: selectedSizeValue.value,
      numImage: selectedCount.value
    })
    const index = messages.value.findIndex((item) => item.id === aiId)
    if (index >= 0) {
      messages.value[index] = {
        id: aiId,
        role: 'ai',
        prompt,
        imageId: data.image_id,
        size: data.size || selectedSizeValue.value,
        time,
        collectIndexes: [],
        images: (data.data || []).map((item, i) => ({
          id: `${tempId}-${i}`,
          url: item.localPath,
          index: i,
          collecting: false
        }))
      }
    }
    paging.value = { ...paging.value, total: paging.value.total + 1 }
    draft.value = ''
  } catch {
    // 生成失败时撤回提示词气泡与占位卡片，避免留下孤立记录
    messages.value = messages.value.filter((item) => !item.id.startsWith(tempId))
  } finally {
    generating.value = false
  }
}

// ===== 收藏（按单张图片维度） =====
const isCollected = (item, index) => (item.collectIndexes || []).includes(index)

const toggleCollect = async (item, img) => {
  if (!item.imageId || img.collecting) return

  const next = !isCollected(item, img.index)
  img.collecting = true
  try {
    const data = next
      ? await collectImage(item.imageId, img.index)
      : await cancelCollectImage(item.imageId, img.index)
    item.collectIndexes = Array.isArray(data?.collect_indexes)
      ? [...data.collect_indexes]
      : next
        ? [...item.collectIndexes, img.index]
        : item.collectIndexes.filter((i) => i !== img.index)
    // 同步右侧收藏入口与收藏弹窗数据，避免再请求一次列表
    const key = favoriteKey(item.imageId, img.index)
    if (next) {
      if (!favorites.value.some((entry) => entry.key === key)) {
        favorites.value.unshift({
          key,
          imageId: item.imageId,
          index: img.index,
          url: img.url,
          prompt: item.prompt || ''
        })
      }
    } else {
      favorites.value = favorites.value.filter((entry) => entry.key !== key)
    }
    ElMessage.success(next ? '已收藏' : '已取消收藏')
  } catch {
    // 错误提示由请求拦截器统一处理
  } finally {
    img.collecting = false
  }
}

// ===== 收藏列表（弹窗）：按图片维度平铺，支持提示词过滤 =====
const favorites = ref([])
const favoritesVisible = ref(false)
const favoriteKeyword = ref('')
const favoriteLoading = ref(false)

const favoriteKey = (imageId, index) => `${imageId}-${index}`

const filteredFavorites = computed(() => {
  const keyword = favoriteKeyword.value.trim().toLowerCase()
  if (!keyword) return favorites.value
  return favorites.value.filter((item) => (item.prompt || '').toLowerCase().includes(keyword))
})

// 拉取收藏记录：一条生成记录可能只收藏了其中几张图，按 collect_indexes 展开
const loadFavorites = async () => {
  favoriteLoading.value = true
  try {
    const data = await getCollectedImages({ page: 1, limit: 100 })
    const list = []
    ;(data.images || []).forEach((record) => {
      const urls = Array.isArray(record.image_url) ? record.image_url : []
      const indexes = Array.isArray(record.collect_indexes) && record.collect_indexes.length
        ? record.collect_indexes
        : urls.map((_, i) => i) // 兼容旧数据：整组已收藏
      indexes.forEach((index) => {
        const url = urls[index]
        if (!url) return
        list.push({
          key: favoriteKey(record.image_id, index),
          imageId: record.image_id,
          index,
          url,
          prompt: record.prompt || ''
        })
      })
    })
    favorites.value = list
  } catch {
    favorites.value = []
  } finally {
    favoriteLoading.value = false
  }
}

const openFavorites = async () => {
  favoriteKeyword.value = ''
  favoritesVisible.value = true
  await loadFavorites()
}

// 弹窗内取消收藏：移除该图，并同步会话卡片上的收藏状态
const cancelFavorite = async (fav) => {
  if (fav.removing) return

  fav.removing = true
  try {
    const data = await cancelCollectImage(fav.imageId, fav.index)
    favorites.value = favorites.value.filter((entry) => entry.key !== fav.key)
    messages.value.forEach((msg) => {
      if (msg.imageId !== fav.imageId) return
      msg.collectIndexes = Array.isArray(data?.collect_indexes)
        ? [...data.collect_indexes]
        : (msg.collectIndexes || []).filter((index) => index !== fav.index)
    })
    ElMessage.success('已取消收藏')
  } catch {
    // 错误提示由请求拦截器统一处理
  } finally {
    fav.removing = false
  }
}

onMounted(loadFavorites)
</script>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.studio {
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

  // ===== 顶部标题栏 =====
  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex: none;
    height: 69px;
    padding: 16px 28px 12px;
    border-bottom: 1px solid $border-soft;
    box-sizing: border-box;
    gap: 16px;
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

  &__tags {
    display: flex;
    gap: 8px;
    flex: none;
  }

  &__tag {
    padding: 4px 10px;
    font-size: 11px;
    color: $text-muted;
    background: #f6f2ed;
    border-radius: 6px;
    line-height: 14px;
  }

  // ===== 图像记录区（虚拟滚动容器） =====
  &__body {
    position: relative;
    flex: 1;
    min-height: 0;
  }

  // 未选中绘画时的占位（居中展示）
  &__placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    flex: 1;
    gap: 8px;
  }

  &__placeholder-title {
    font-size: 15px;
    font-weight: 500;
    color: $text-secondary;
  }

  &__placeholder-tip {
    font-size: 12px;
    color: $text-faint;
  }

  &__skeleton {
    display: flex;
    flex-direction: column;
    gap: 16px;
    max-width: 1000px;
    margin: 0 auto;
    padding: 24px;
  }

  &__skeleton-item {
    height: 200px;
    border-radius: 12px;
    background: linear-gradient(90deg, #f4efe9 25%, #faf7f3 37%, #f4efe9 63%);
    background-size: 400% 100%;
    animation: studio-skeleton 1.2s ease infinite;
  }

  &__empty {
    margin-top: 80px;
    font-size: 13px;
    color: $text-faint;
    text-align: center;
  }
}

@keyframes studio-skeleton {
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}

.msg {
  display: flex;
  gap: 12px;

  &__avatar {
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 600;

    &--user {
      background: #ffd9c7;
      color: #b4541f;
    }

    &--ai {
      background: linear-gradient(135deg, #ff9d72, $primary);
      color: #fff;
      font-size: 12px;
      letter-spacing: 0.5px;
    }
  }

  &__body {
    min-width: 0;
    flex: 1;
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    line-height: 16px;
    margin-bottom: 8px;
  }

  &__author { color: $text-secondary; font-weight: 500; }
  &__dot { color: $text-muted; }
  &__time { color: $text-muted; }

  // 用户提示词：珊瑚橙气泡
  &__bubble {
    display: inline-block;
    max-width: 100%;
    padding: 12px 16px;
    background: $primary;
    color: #fff;
    font-size: 13.5px;
    line-height: 1.7;
    border-radius: 4px 14px 14px 14px;
    box-shadow: 0 6px 18px -12px rgba(255, 127, 80, 0.9);
    white-space: pre-wrap;
    word-break: break-word;
  }
}

// AI 生成卡片
.gen-card {
  background: $bg-card;
  border: 1px solid $border-soft;
  border-radius: 4px 14px 14px 14px;
  padding: 14px;
  box-shadow: 0 8px 24px -20px rgba(38, 34, 31, 0.35);

  &__grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;

    &.is-single {
      grid-template-columns: 1fr;
    }
  }

  &__meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 10px;
    font-size: 11px;
    color: $text-muted;
  }
}

.gen-image {
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  background: #f6f2ed;
  aspect-ratio: 3 / 2;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  &__actions {
    position: absolute;
    top: 8px;
    right: 8px;
    display: flex;
    gap: 6px;
    opacity: 0;
    transform: translateY(-4px);
    transition: all 0.18s ease;
  }

  &:hover &__actions {
    opacity: 1;
    transform: translateY(0);
  }

  // 生成中的图片占位
  &--skeleton {
    background: linear-gradient(90deg, #f4efe9 25%, #faf7f3 37%, #f4efe9 63%);
    background-size: 400% 100%;
    animation: studio-skeleton 1.2s ease infinite;
  }

  &__btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 8px;
    background: rgba(38, 34, 31, 0.55);
    backdrop-filter: blur(4px);
    color: #fff;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;

    &:hover { background: rgba(38, 34, 31, 0.8); }
    &.is-active { color: #ff8a5c; }
    &:disabled { cursor: default; opacity: 0.6; }
  }
}

// ===== 底部输入区 =====
.studio__footer {
  flex: none;
  padding: 16px 28px 18px;
  background: linear-gradient(180deg, rgba(250, 248, 245, 0) 0%, $bg-page 40%);
}

.studio__options,
.studio__inputbar,
.studio__tip {
  max-width: 780px;
  margin-left: auto;
  margin-right: auto;
}

.studio__options {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
}

.studio__inputbar {
  display: flex;
  align-items: center;
  gap: 10px;
  background: $bg-card;
  border: 1px solid $border-color;
  border-radius: 12px;
  padding: 8px 8px 8px 16px;
  transition: border-color 0.15s;

  &:focus-within { border-color: $brand-border; }
}

.studio__input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 13.5px;
  color: $text-main;

  &::placeholder { color: $text-faint; }
}

.studio__send {
  flex: none;
  padding: 9px 22px;
  border: none;
  border-radius: 9px;
  background: $primary;
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.15s, background 0.15s;

  &:hover:not(:disabled) { background: #ff713d; }
  &:disabled { opacity: 0.45; cursor: not-allowed; }
}

.studio__tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  font-size: 11px;
  color: $text-faint;
}

@media (max-width: 720px) {
  .studio__head { flex-direction: column; align-items: flex-start; height: auto; gap: 8px; }
  .gen-card__meta { flex-direction: column; align-items: flex-start; gap: 6px; }
}

// ===== 右侧固定收藏入口 =====
.studio-tools {
  position: fixed;
  right: 0;
  top: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 60px;
  padding: 14px 0;
  background-color: rgba(255, 255, 255, 0.66);
  border: 1px solid rgba(255, 255, 255, 0.85);
  border-right: none;
  border-radius: 12px 0 0 12px;
  box-shadow: -10px 14px 40px -30px rgba(43, 39, 36, 0.6);
  backdrop-filter: blur(12px);
  transform: translateY(-50%);
  z-index: 20;

  &__item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    width: 40px;
    height: 44px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: $text-secondary;
    font-size: 9.5px;
    cursor: pointer;
    transition: color 0.15s, background 0.15s;

    &:hover {
      background-color: $brand-soft;
      color: $brand;
    }

    // 有收藏记录时高亮
    &.is-active {
      color: $primary;
      background-color: $brand-soft;
    }
  }
}

// ===== 收藏弹窗（横向滚动，一屏 6 张 200×200） =====
.fav-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-right: 28px;

  &__title {
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: 15px;
    font-weight: 600;
    color: $text-main;
  }

  &__count {
    font-size: 11px;
    font-weight: 400;
    color: $text-faint;
  }

  &__search {
    width: 240px;
  }
}

.fav-scroll {
  // 6 张 200px + 5 个 12px 间距 = 1260px
  width: calc(6 * 200px + 5 * 12px);
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: 6px;
  scrollbar-width: thin;
}

.fav-track {
  display: flex;
  gap: 12px;
  width: max-content;
}

.fav-item {
  position: relative;
  flex: none;
  width: 200px;
  height: 200px;
  border-radius: 10px;
  overflow: hidden;
  background: #f6f2ed;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  // 取消收藏按钮
  &__collect {
    position: absolute;
    top: 8px;
    right: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: none;
    border-radius: 8px;
    background: rgba(38, 34, 31, 0.55);
    backdrop-filter: blur(4px);
    color: #ff8a5c;
    cursor: pointer;
    transition: background 0.15s;
    z-index: 2;

    &:hover { background: rgba(38, 34, 31, 0.8); }
    &:disabled { cursor: default; opacity: 0.6; }
  }

  // 悬停展示该图对应的提示词
  &__prompt {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    margin: 0;
    padding: 20px 10px 8px;
    background: linear-gradient(180deg, rgba(38, 34, 31, 0) 0%, rgba(38, 34, 31, 0.82) 60%);
    color: #fff;
    font-size: 11.5px;
    line-height: 1.5;
    opacity: 0;
    transition: opacity 0.18s ease;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    overflow: hidden;
  }

  &:hover &__prompt {
    opacity: 1;
  }
}

.fav-empty {
  padding: 60px 0;
  font-size: 13px;
  color: $text-faint;
  text-align: center;
}
</style>
