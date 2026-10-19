<script setup>
import { computed, ref, watch } from 'vue'
import { Modal, message } from 'ant-design-vue'
import { fetchMyArticlePage, deleteArticle } from '@/api/article'
import { fetchAuthorStatistics } from '@/api/community'
import { useUserStore } from '@/store/user'
import { formatDateShort } from '@/utils/format'
import PageState from '@/components/PageState.vue'
import AppIcon from '@/components/AppIcon.vue'
const store = useUserStore(),
  keyword = ref(''),
  search = ref(''),
  status = ref(''),
  page = ref(1),
  rows = ref([]),
  total = ref(0),
  pages = ref(1),
  loading = ref(true),
  error = ref(''),
  stats = ref({})
const greeting = computed(() => `${store.state.user?.nickname || '作者'}，今天也写点什么吧。`)
let generation = 0
async function load() {
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const [r, s] = await Promise.all([
      fetchMyArticlePage({ page: page.value, keyword: search.value, status: status.value }),
      fetchAuthorStatistics(),
    ])
    if (current !== generation) return
    rows.value = r.rows
    total.value = r.total
    pages.value = r.totalPages
    stats.value = s
  } catch (e) {
    if (current === generation) error.value = e.message
  } finally {
    if (current === generation) loading.value = false
  }
}
watch([page, status, search], load, { immediate: true })
const filter = () => {
  page.value = 1
  search.value = keyword.value.trim()
  load()
}
function remove(a) {
  Modal.confirm({
    title: '删除这篇文章？',
    content: `「${a.title}」将不再公开，未被其他内容使用且归属你的文件会被清理。`,
    okText: '删除',
    cancelText: '取消',
    okType: 'danger',
    async onOk() {
      try {
        await deleteArticle(a.id)
        message.success('文章已删除')
        if (rows.value.length === 1 && page.value > 1) page.value--
        else await load()
      } catch (e) {
        message.error(e.message)
      }
    },
  })
}
</script>
<template>
  <div class="studio-content">
    <div class="studio-title">
      <div>
        <span class="eyebrow">YOUR CREATIVE SPACE</span>
        <h1>{{ greeting }}</h1>
        <p>把灵感留在这里，让每一个想法慢慢生长。</p>
      </div>
      <RouterLink class="btn btn--primary" to="/admin/article/edit"
        ><AppIcon name="edit" /> 写新文章</RouterLink
      >
    </div>
    <div class="studio-stats">
      <div>
        <span>我的文章</span><strong>{{ stats.articles ?? '—' }}</strong
        ><small>已发布与草稿</small>
      </div>
      <div>
        <span>草稿箱</span><strong>{{ stats.drafts ?? '—' }}</strong
        ><small>等待下一次灵感</small>
      </div>
      <div>
        <span>文章阅读</span><strong>{{ stats.views ?? '—' }}</strong
        ><small>所有文章累计阅读</small>
      </div>
      <div>
        <span>{{ store.state.user?.role === 'ADMIN' ? '待审核评论' : '全站公开评论' }}</span
        ><strong>{{ stats.pending_comments ?? stats.comments ?? '—' }}</strong
        ><small>文字之间的回响</small>
      </div>
    </div>
    <section class="paper studio-panel">
      <div class="studio-panel-head">
        <h2>
          文章管理 <small>{{ total }}</small>
        </h2>
        <form class="compact-search" @submit.prevent="filter">
          <input v-model="keyword" aria-label="搜索我的文章" placeholder="搜索标题或正文" /><button
            class="btn btn--sm"
          >
            搜索</button
          ><select v-model="status" aria-label="文章状态" @change="page = 1">
            <option value="">全部状态</option>
            <option value="published">已发布</option>
            <option value="draft">草稿</option>
          </select>
        </form>
      </div>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!rows.length"
        empty-text="还没有文章，从第一篇记录开始吧。"
        ><template #action><button class="btn" @click="load">重新加载</button></template>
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
              <tr v-for="a in rows" :key="a.id">
                <td>
                  <RouterLink :to="{ name: 'ArticleEdit', params: { id: a.id } }">{{
                    a.title
                  }}</RouterLink
                  ><small v-if="a.featured" class="accent">精选文章</small>
                </td>
                <td>
                  <span class="status-pill" :class="a.status">{{
                    a.status === 'published' ? '已发布' : '草稿'
                  }}</span>
                </td>
                <td>{{ a.category_name || '未分类' }}</td>
                <td>{{ a.views }}</td>
                <td>{{ formatDateShort(a.updated_at) }}</td>
                <td>
                  <div class="row-actions">
                    <RouterLink :to="{ name: 'ArticleEdit', params: { id: a.id } }">编辑</RouterLink
                    ><RouterLink
                      v-if="a.status === 'published'"
                      :to="{ name: 'ArticleDetail', params: { slug: a.slug } }"
                      >查看</RouterLink
                    ><button class="text-button danger" @click="remove(a)">删除</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div></PageState
      >
      <div v-if="pages > 1" class="pager">
        <button :disabled="page <= 1" @click="page--">上一页</button
        ><span>{{ page }}/{{ pages }}</span
        ><button :disabled="page >= pages" @click="page++">下一页</button>
      </div>
    </section>
  </div>
</template>
