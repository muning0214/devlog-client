<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import { fetchMyArticlePage, deleteArticle } from '@/api/article'
import { fetchAuthorStatistics } from '@/api/community'
import { useUserStore } from '@/store/user'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { formatDateShort } from '@/utils/format'
import PageState from '@/components/PageState.vue'
import AppIcon from '@/components/AppIcon.vue'

const route = useRoute()
const router = useRouter()
const store = useUserStore()
const { site } = useSiteSettings()
useDocumentTitle(computed(() => `文章管理 · ${site.value.site_name}`))

const queryText = (value) => (typeof value === 'string' ? value.trim() : '')
const search = computed(() => queryText(route.query.q))
const status = computed(() => {
  const value = queryText(route.query.status)
  return ['draft', 'published'].includes(value) ? value : ''
})
const page = computed(() => {
  const value = Number(queryText(route.query.page))
  return Number.isSafeInteger(value) && value > 0 ? Math.min(value, 100000) : 1
})
const keyword = ref(search.value)
const rows = ref([])
const total = ref(0)
const pages = ref(1)
const loading = ref(true)
const error = ref('')
const stats = ref(null)
const statsLoading = ref(true)
const statsError = ref('')
const deletingId = ref(null)
const hasFilters = computed(() => Boolean(search.value || status.value))
const emptyText = computed(() => {
  if (search.value) return '没有找到符合条件的文章，试试其他关键词或清空筛选。'
  if (status.value === 'draft') return '草稿箱暂时为空，可以先把下一个灵感写下来。'
  if (status.value === 'published') return '还没有已发布的文章，写好后再与大家见面。'
  return '还没有文章，从第一篇记录开始吧。'
})

function queryFor({ q = search.value, filterStatus = status.value, targetPage = page.value } = {}) {
  const query = { ...route.query }
  delete query.q
  delete query.status
  delete query.page
  if (q) query.q = q
  if (filterStatus) query.status = filterStatus
  if (targetPage > 1) query.page = String(targetPage)
  return query
}

let generation = 0
async function loadArticles() {
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const result = await fetchMyArticlePage({
      page: page.value,
      keyword: search.value,
      status: status.value,
    })
    if (current !== generation) return
    if (page.value > result.totalPages) {
      await router.replace({ query: queryFor({ targetPage: result.totalPages }) })
      return
    }
    rows.value = result.rows
    total.value = result.total
    pages.value = result.totalPages
  } catch (e) {
    if (current === generation) error.value = e?.message || '文章加载失败，请重试。'
  } finally {
    if (current === generation) loading.value = false
  }
}

let statsGeneration = 0
async function loadStatistics() {
  const current = ++statsGeneration
  statsLoading.value = true
  statsError.value = ''
  try {
    const result = await fetchAuthorStatistics()
    if (current === statsGeneration) stats.value = result
  } catch (e) {
    if (current === statsGeneration) statsError.value = e?.message || '统计暂时不可用。'
  } finally {
    if (current === statsGeneration) statsLoading.value = false
  }
}

// The URL is the single source of filter state. Changing it triggers one list request.
watch([page, status, search], loadArticles, { immediate: true })
watch(search, (value) => {
  keyword.value = value
})
onMounted(loadStatistics)

function filter() {
  return router.push({ query: queryFor({ q: keyword.value.trim(), targetPage: 1 }) })
}
function selectStatus(event) {
  return router.push({
    query: queryFor({ filterStatus: event.target.value, targetPage: 1 }),
  })
}
function clearFilters() {
  keyword.value = ''
  return router.push({ query: queryFor({ q: '', filterStatus: '', targetPage: 1 }) })
}
function setPage(value) {
  return router.push({ query: queryFor({ targetPage: value }) })
}
function remove(article) {
  Modal.confirm({
    title: '删除这篇文章？',
    content: `「${article.title}」将不再公开，未被其他内容使用且归属你的文件会被清理。`,
    okText: '删除',
    cancelText: '取消',
    okType: 'danger',
    async onOk() {
      deletingId.value = article.id
      try {
        await deleteArticle(article.id)
        message.success('文章已删除')
        if (rows.value.length === 1 && page.value > 1) await setPage(page.value - 1)
        else await loadArticles()
        await loadStatistics()
      } catch (e) {
        message.error(e?.message || '删除失败，请重试。')
      } finally {
        deletingId.value = null
      }
    },
  })
}
</script>

<template>
  <div class="studio-content">
    <div class="studio-title">
      <div>
        <span class="eyebrow">YOUR STORIES</span>
        <h1>文章管理</h1>
        <p>整理已经写下的文字，也给下一篇故事留个位置。</p>
      </div>
      <div class="editor-head__right">
        <RouterLink class="btn btn--ghost" :to="{ name: 'Dashboard' }">
          <AppIcon name="arrow" :size="16" />返回创作航线
        </RouterLink>
        <RouterLink class="btn btn--primary" :to="{ name: 'ArticleEdit' }">
          <AppIcon name="edit" :size="16" />写新文章
        </RouterLink>
      </div>
    </div>

    <div class="studio-stats" :aria-busy="statsLoading">
      <div>
        <span>我的文章</span><strong>{{ stats?.articles ?? '—' }}</strong>
        <small>已发布与草稿</small>
      </div>
      <div>
        <span>草稿箱</span><strong>{{ stats?.drafts ?? '—' }}</strong>
        <small>等待下一次灵感</small>
      </div>
      <div>
        <span>文章阅读</span><strong>{{ stats?.views ?? '—' }}</strong>
        <small>所有文章累计阅读</small>
      </div>
      <div>
        <span>{{ store.state.user?.role === 'ADMIN' ? '待审核评论' : '全站公开评论' }}</span>
        <strong>{{ stats?.pending_comments ?? stats?.comments ?? '—' }}</strong>
        <small>文字之间的回响</small>
      </div>
    </div>
    <p v-if="statsError" class="notice" role="status">
      统计暂时无法更新，文章仍可正常管理。
      <button type="button" class="text-button" :disabled="statsLoading" @click="loadStatistics">
        重试统计
      </button>
    </p>

    <section class="paper studio-panel">
      <div class="studio-panel-head">
        <h2>
          文章列表 <small>{{ total }}</small>
        </h2>
        <form class="compact-search" @submit.prevent="filter">
          <input v-model="keyword" aria-label="搜索我的文章" placeholder="搜索标题或正文" />
          <button class="btn btn--sm" type="submit">搜索</button>
          <select :value="status" aria-label="文章状态" @change="selectStatus">
            <option value="">全部状态</option>
            <option value="published">已发布</option>
            <option value="draft">草稿</option>
          </select>
          <button v-if="hasFilters" class="btn btn--sm" type="button" @click="clearFilters">
            清空筛选
          </button>
        </form>
      </div>
      <PageState :loading="loading" :error="error" :empty="!rows.length" :empty-text="emptyText">
        <template #action>
          <button v-if="error" type="button" class="btn" @click="loadArticles">重新加载文章</button>
          <button v-else-if="hasFilters" type="button" class="btn" @click="clearFilters">
            清空筛选
          </button>
          <RouterLink v-else class="btn btn--primary" :to="{ name: 'ArticleEdit' }">
            写第一篇文章
          </RouterLink>
        </template>
        <div class="table-scroll">
          <table class="studio-table">
            <thead>
              <tr>
                <th>文章标题</th>
                <th>状态</th>
                <th>分类</th>
                <th>阅读</th>
                <th>更新时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="article in rows" :key="article.id">
                <td>
                  <RouterLink :to="{ name: 'ArticleEdit', params: { id: article.id } }">
                    {{ article.title }}
                  </RouterLink>
                  <small v-if="article.featured" class="accent">精选文章</small>
                </td>
                <td>
                  <span class="status-pill" :class="article.status">
                    {{ article.status === 'published' ? '已发布' : '草稿' }}
                  </span>
                </td>
                <td>{{ article.category_name || '未分类' }}</td>
                <td>{{ article.views }}</td>
                <td>{{ formatDateShort(article.updated_at) }}</td>
                <td>
                  <div class="row-actions">
                    <RouterLink :to="{ name: 'ArticleEdit', params: { id: article.id } }">
                      编辑
                    </RouterLink>
                    <RouterLink
                      v-if="article.status === 'published'"
                      :to="{ name: 'ArticleDetail', params: { slug: article.slug } }"
                    >
                      查看
                    </RouterLink>
                    <button
                      type="button"
                      class="text-button danger"
                      :disabled="deletingId === article.id"
                      :aria-busy="deletingId === article.id"
                      @click="remove(article)"
                    >
                      {{ deletingId === article.id ? '删除中…' : '删除' }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageState>
      <div v-if="pages > 1" class="pager">
        <button type="button" :disabled="page <= 1 || loading" @click="setPage(page - 1)">
          上一页
        </button>
        <span>{{ page }}/{{ pages }}</span>
        <button type="button" :disabled="page >= pages || loading" @click="setPage(page + 1)">
          下一页
        </button>
      </div>
    </section>
  </div>
</template>
