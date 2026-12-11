<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchPublishedArticles } from '@/api/article'
import { fetchCategories } from '@/api/community'
import ArticleCard from '@/components/ArticleCard.vue'
import PageState from '@/components/PageState.vue'
import SearchResultCard from '@/components/SearchResultCard.vue'
import AppIcon from '@/components/AppIcon.vue'
import { useSiteSettings } from '@/composables/useSiteSettings'
const { site } = useSiteSettings()
const route = useRoute(),
  router = useRouter(),
  loading = ref(true),
  error = ref(''),
  keyword = ref('')
const paged = ref({ rows: [], total: 0, totalPages: 1 }),
  page = computed(() => Math.max(1, Number(route.query.page) || 1))
const isSearch = computed(() => Boolean(String(route.query.q || '').trim()))
const isFiltered = computed(() => Boolean(route.query.category || route.query.tag))
const categories = ref([])
const categoryName = computed(
  () =>
    categories.value.find((item) => item.slug === route.query.category)?.name ||
    route.query.category,
)
const emptyText = computed(() =>
  isSearch.value
    ? `没有找到与“${String(route.query.q).trim()}”相关的文章`
    : route.query.category || route.query.tag
      ? '这个分类或标签下还没有文章'
      : '还没有公开文章，新的记录正在路上',
)
onMounted(() => {
  fetchCategories()
    .then((items) => {
      categories.value = items
    })
    .catch(() => {})
})
let generation = 0
async function load() {
  const current = ++generation
  loading.value = true
  error.value = ''
  keyword.value = String(route.query.q || '')
  try {
    const r = await fetchPublishedArticles({
      page: page.value,
      pageSize: 9,
      keyword: keyword.value,
      category: route.query.category,
      tag: route.query.tag,
    })
    if (current === generation) paged.value = r
  } catch (e) {
    if (current === generation) error.value = e.message
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(() => route.fullPath, load, { immediate: true })
onUnmounted(() => generation++)
const search = () =>
  router.push({
    name: 'ArticleList',
    query: { ...route.query, q: keyword.value.trim() || undefined, page: undefined },
  })
const go = (p) => router.push({ name: 'ArticleList', query: { ...route.query, page: p } })
const chooseCategory = (category) =>
  router.push({
    name: 'ArticleList',
    query: { ...route.query, category: category || undefined, page: undefined },
  })
</script>
<template>
  <section
    class="article-library"
    :class="{ 'search-results-layout': isSearch }"
    aria-label="文章内容"
  >
    <div class="journal-feed">
      <div class="library-toolbar">
        <div class="library-intro">
          <span class="library-mark" aria-hidden="true"
            ><AppIcon :name="isSearch ? 'search' : 'book'" :size="25"
          /></span>
          <div>
            <h2>{{ isSearch ? '寻找文字里的共鸣' : '把每一次探索，写成记录' }}</h2>
            <p>
              {{
                isSearch
                  ? '输入关键词，继续发现值得阅读的内容。'
                  : '技术笔记、实践经验与那些值得留住的瞬间。'
              }}
            </p>
          </div>
        </div>
        <form class="library-search" role="search" @submit.prevent="search">
          <AppIcon name="search" :size="20" />
          <input
            v-model="keyword"
            type="search"
            aria-label="搜索文章关键词"
            placeholder="搜索文章，发现一点灵感…"
            maxlength="100"
            enterkeyhint="search"
          />
          <button type="submit">搜索<AppIcon name="arrow" :size="16" /></button>
        </form>
      </div>
      <div v-if="site.announcement" class="search-announcement library-announcement">
        <AppIcon name="bell" :size="18" />
        <p>{{ site.announcement }}</p>
      </div>
      <div class="library-heading" :class="{ 'search-results-heading': isSearch }">
        <div class="library-heading-title">
          <span class="library-heading-icon" aria-hidden="true"
            ><AppIcon :name="isSearch ? 'search' : 'grid'" :size="20"
          /></span>
          <h2>{{ isSearch ? '搜索结果' : '全部文章' }}</h2>
          <span role="status" class="library-count">{{
            loading ? '读取中…' : `${paged.total} 篇`
          }}</span>
        </div>
        <RouterLink v-if="isSearch" to="/articles"
          >清除搜索<AppIcon name="close" :size="14"
        /></RouterLink>
        <RouterLink v-else-if="isFiltered" to="/articles"
          >清除筛选<AppIcon name="close" :size="14"
        /></RouterLink>
        <RouterLink v-else to="/archives">按时间阅读<AppIcon name="arrow" :size="15" /></RouterLink>
      </div>
      <div v-if="isSearch || isFiltered" class="filter-caption">
        <span v-if="isSearch">关键词：{{ String(route.query.q).trim() }}</span>
        <span v-if="isFiltered"
          >正在浏览：{{ route.query.tag ? '# ' + route.query.tag : categoryName }}</span
        >
      </div>
      <nav
        v-if="categories.length"
        class="category-tabs article-categories library-categories"
        aria-label="筛选文章分类"
      >
        <button
          :class="{ active: !route.query.category }"
          :aria-pressed="!route.query.category"
          @click="chooseCategory('')"
        >
          全部分类
        </button>
        <button
          v-for="category in categories"
          :key="category.id"
          :class="{ active: route.query.category === category.slug }"
          :aria-pressed="route.query.category === category.slug"
          @click="chooseCategory(category.slug)"
        >
          {{ category.name }} <small>{{ category.article_count }}</small>
        </button>
      </nav>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!paged.rows.length"
        :empty-text="emptyText"
        ><template #action>
          <button v-if="error" class="btn" @click="load">重新加载</button>
          <div v-else class="empty-recovery">
            <p>换个关键词，或清除条件继续阅读。</p>
            <RouterLink class="btn btn--primary" :to="{ name: 'ArticleList' }"
              >清除条件，浏览全部文章</RouterLink
            >
            <RouterLink :to="{ name: 'Home' }">回到阅读首页 →</RouterLink>
          </div>
        </template>
        <div v-if="isSearch" class="search-results-list" aria-label="搜索结果">
          <SearchResultCard v-for="a in paged.rows" :key="a.id" :article="a" />
        </div>
        <div v-else class="journal-cards">
          <ArticleCard v-for="a in paged.rows" :key="a.id" :article="a" /></div
      ></PageState>
      <div v-if="!loading && !error && paged.totalPages > 1" class="pager">
        <button :disabled="page <= 1" @click="go(page - 1)">← 上一页</button
        ><span>{{ page }} / {{ paged.totalPages }}</span
        ><button :disabled="page >= paged.totalPages" @click="go(page + 1)">下一页 →</button>
      </div>
      <div
        v-if="!loading && !error && paged.rows.length && paged.totalPages === 1"
        class="library-end"
      >
        <span></span>
        <p>这一页的故事读完了，期待下一次更新</p>
        <span></span>
      </div>
    </div>
  </section>
</template>

<style src="../../assets/article-list.css"></style>
