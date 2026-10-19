<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchPublishedArticles } from '@/api/article'
import SiteSidebar from '@/components/SiteSidebar.vue'
import ArticleCard from '@/components/ArticleCard.vue'
import PageState from '@/components/PageState.vue'
import SearchResultCard from '@/components/SearchResultCard.vue'
import ArticleSearchForm from '@/components/ArticleSearchForm.vue'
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
const search = () =>
  router.push({
    name: 'ArticleList',
    query: { ...route.query, q: keyword.value.trim() || undefined, page: undefined },
  })
const go = (p) => router.push({ name: 'ArticleList', query: { ...route.query, page: p } })
</script>
<template>
  <div class="journal-grid" :class="{ 'search-results-layout': isSearch }">
    <SiteSidebar />
    <div class="journal-feed">
      <div v-if="isSearch && site.announcement" class="search-announcement">
        <AppIcon name="bell" :size="21" />
        <p>{{ site.announcement }}</p>
      </div>
      <section v-if="isSearch" class="paper mobile-result-search" aria-label="重新搜索">
        <ArticleSearchForm />
      </section>
      <form v-if="!isSearch" class="paper search-form" @submit.prevent="search">
        <input
          v-model="keyword"
          aria-label="搜索文章关键词"
          placeholder="搜索文章，发现一点灵感…"
        /><button class="btn btn--primary">搜索</button>
      </form>
      <div v-if="isSearch" class="search-results-heading">
        <h1><AppIcon name="leaf" :size="18" />发现</h1>
        <span role="status">{{
          loading ? '正在搜索…' : `“${keyword}” · ${paged.total} 篇文章`
        }}</span>
        <RouterLink to="/articles">清除搜索</RouterLink>
      </div>
      <div v-else class="section-heading">
        <h2>
          全部文章 <small>{{ paged.total }} 篇</small>
        </h2>
        <RouterLink v-if="route.query.category || route.query.tag || route.query.q" to="/articles"
          >清除筛选 ×</RouterLink
        ><RouterLink v-else to="/categories">按分类浏览 →</RouterLink>
      </div>
      <div v-if="route.query.category || route.query.tag" class="filter-caption">
        正在浏览：{{ route.query.tag ? '# ' + route.query.tag : route.query.category }}
      </div>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!paged.rows.length"
        empty-text="没有找到匹配的文章，试试其他关键词。"
        ><template #action><button class="btn" @click="load">重新加载</button></template>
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
    </div>
  </div>
</template>

<style scoped>
.search-results-layout {
  max-width: 1280px;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 60px;
}
.search-announcement {
  display: flex;
  gap: 18px;
  align-items: center;
  padding: 20px;
  border: 1px dashed var(--border-strong);
  border-radius: 12px;
  margin-bottom: 36px;
  color: var(--text-soft);
}
.search-announcement svg {
  color: #ff7658;
}
.search-announcement p {
  margin: 0;
  font-size: 14px;
  line-height: 1.8;
}
.search-results-heading {
  display: flex;
  align-items: center;
  gap: 15px;
  border-bottom: 1px dashed var(--border-strong);
  padding: 0 0 14px;
  margin-bottom: 38px;
  flex-wrap: wrap;
}
.search-results-heading h1 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  color: var(--text-soft);
  font-weight: 500;
  margin: 0;
}
.search-results-heading h1 svg {
  color: #93bf4e;
}
.search-results-heading > span {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-soft);
  overflow-wrap: anywhere;
}
.search-results-heading > a {
  font-size: 12px;
  color: var(--accent);
}
.search-results-list {
  display: grid;
  gap: 38px;
}
.mobile-result-search {
  display: none;
}
@media (max-width: 1100px) {
  .search-results-layout {
    grid-template-columns: 230px minmax(0, 1fr);
    gap: 26px;
  }
}
@media (max-width: 850px) {
  .search-results-layout {
    grid-template-columns: minmax(0, 1fr);
    max-width: 800px;
  }
  .mobile-result-search {
    display: block;
    padding: 15px;
    margin-bottom: 25px;
  }
}
@media (max-width: 640px) {
  .search-announcement {
    padding: 15px;
    margin-bottom: 20px;
    gap: 12px;
  }
  .search-announcement p {
    font-size: 12px;
  }
  .search-results-list {
    gap: 24px;
  }
  .search-results-heading {
    gap: 10px;
    margin-bottom: 24px;
  }
  .search-results-heading > span {
    max-width: 65%;
    font-size: 11px;
  }
}
</style>
