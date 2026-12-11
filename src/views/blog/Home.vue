<script setup>
import { computed, onMounted, ref } from 'vue'
import { fetchPublishedArticles } from '@/api/article'
import { fetchCategories } from '@/api/community'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import SiteSidebar from '@/components/SiteSidebar.vue'
import ArticleCard from '@/components/ArticleCard.vue'
import PageState from '@/components/PageState.vue'
import AppIcon from '@/components/AppIcon.vue'
const { site } = useSiteSettings()
useDocumentTitle(computed(() => `${site.value.site_name} · 拾光手记`))
const loading = ref(true),
  error = ref(''),
  rows = ref([]),
  total = ref(0),
  categories = ref([]),
  active = ref('')
let generation = 0
async function load(category = '') {
  active.value = category
  loading.value = true
  error.value = ''
  const current = ++generation
  try {
    const page = await fetchPublishedArticles({ pageSize: 6, category })
    if (current !== generation) return
    rows.value = page.rows
    total.value = page.total
  } catch (e) {
    if (current === generation) error.value = e.message
  } finally {
    if (current === generation) loading.value = false
  }
}
onMounted(() => {
  load()
  fetchCategories()
    .then((v) => (categories.value = v))
    .catch(() => {})
})
</script>
<template>
  <div class="journal-grid reading-grid">
    <SiteSidebar compact />
    <div class="journal-feed reading-feed">
      <div v-if="site.announcement" class="reading-announcement" aria-label="小站公告">
        <svg
          class="announcement-speaker"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M3 9h4l8-5v16l-8-5H3V9Zm4 7h3l1 5H8l-1-5Z" />
          <path
            d="M18 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
          />
        </svg>
        <p>{{ site.announcement }}</p>
      </div>
      <div class="reading-section-heading">
        <h2><AppIcon name="grid" :size="21" />最新</h2>
        <RouterLink
          :to="{ path: '/articles', query: active ? { category: active } : {} }"
          aria-label="浏览全部文章"
        >
          <span aria-hidden="true">»</span> MORE
        </RouterLink>
      </div>
      <nav class="reading-category-tabs" aria-label="按分类浏览">
        <button :class="{ active: !active }" :aria-pressed="!active" @click="load('')">全部</button
        ><button
          v-for="c in categories"
          :key="c.id"
          :class="{ active: active === c.slug }"
          :aria-pressed="active === c.slug"
          @click="load(c.slug)"
        >
          {{ c.name }} <small>{{ c.article_count }}</small>
        </button>
      </nav>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!rows.length"
        empty-text="这里还没有文章，新的故事正在路上。"
        ><template #action><button class="btn" @click="load(active)">重新加载</button></template>
        <div class="journal-cards">
          <ArticleCard
            v-for="article in rows"
            :key="article.id"
            :article="article"
          /></div></PageState
      ><RouterLink
        v-if="total > rows.length"
        class="load-more"
        :to="{ path: '/articles', query: active ? { category: active } : {} }"
        >再读一些故事 <AppIcon name="arrow" :size="16"
      /></RouterLink>
    </div>
  </div>
</template>

<style scoped>
.reading-feed {
  min-width: 0;
}
.reading-announcement {
  display: flex;
  align-items: center;
  gap: 20px;
  min-height: 82px;
  padding: 20px 24px;
  margin-bottom: 28px;
  border: 1px dashed var(--border-strong);
  border-radius: 14px;
  background: var(--bg-elev);
}
.announcement-speaker {
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  color: #ff6a53;
}
.reading-announcement p {
  margin: 0;
  color: var(--text-soft);
  font-size: 16px;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.reading-section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 6px 12px;
  border-bottom: 1px dashed var(--border-strong);
  margin-bottom: 14px;
}
.reading-section-heading h2 {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  color: var(--text-soft);
  font-family: inherit;
  font-size: 18px;
  font-weight: 500;
}
.reading-section-heading h2 svg {
  color: #ff6a53;
  stroke-width: 2.2;
}
.reading-section-heading > a {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--text-soft);
  font-size: 16px;
}
.reading-section-heading > a > span {
  color: #ff6a53;
  font-size: 30px;
  font-weight: 700;
  line-height: 20px;
}
.reading-section-heading > a:hover {
  color: #ff6a53;
}
.reading-category-tabs {
  display: flex;
  align-items: center;
  gap: 7px;
  overflow-x: auto;
  margin: 0 0 20px;
  padding: 1px 0 5px;
}
.reading-category-tabs button {
  flex-shrink: 0;
  padding: 5px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--text-soft);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.reading-category-tabs button:hover,
.reading-category-tabs button.active {
  color: #e95b45;
  background: rgb(255 106 83 / 10%);
}
.reading-category-tabs small {
  margin-left: 4px;
  font-size: 10px;
}
.reading-category-tabs button:focus-visible,
.reading-section-heading a:focus-visible {
  outline: 2px solid #ff6a53;
  outline-offset: 3px;
}
@media (max-width: 640px) {
  .reading-announcement {
    min-height: 74px;
    padding: 16px;
    gap: 13px;
    margin-bottom: 20px;
  }
  .reading-announcement p {
    font-size: 14px;
  }
  .reading-section-heading h2,
  .reading-section-heading > a {
    font-size: 16px;
  }
}
</style>
