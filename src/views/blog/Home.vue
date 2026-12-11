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
const picks = computed(() => rows.value.filter((article) => article.featured).slice(0, 3))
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
  <div class="journal-grid">
    <SiteSidebar />
    <div class="journal-feed">
      <div v-if="site.announcement" class="announcement">
        <span><AppIcon name="bell" /></span>
        <p>{{ site.announcement }}</p>
        <small>小站公告</small>
      </div>
      <section
        v-if="!active && !loading && !error && picks.length"
        class="home-picks paper"
        aria-label="置顶推荐"
      >
        <span class="eyebrow">EDITOR'S PICKS · 置顶推荐</span>
        <RouterLink
          v-for="article in picks"
          :key="article.id"
          :to="{ name: 'ArticleDetail', params: { slug: article.slug } }"
        >
          <AppIcon name="pin" :size="17" /><span>{{ article.title }}</span
          ><AppIcon name="arrow" :size="16" />
        </RouterLink>
      </section>
      <div class="section-heading">
        <div>
          <span class="eyebrow">THE LATEST STORIES</span>
          <h2>最近的记录<span class="heading-dot">.</span></h2>
          <p class="feed-description">技术的思考，生活的切片，慢慢积累的答案。</p>
        </div>
        <RouterLink to="/articles">全部文章 <AppIcon name="arrow" :size="15" /></RouterLink>
      </div>
      <div class="category-tabs" aria-label="按分类浏览">
        <button :class="{ active: !active }" :aria-pressed="!active" @click="load('')">
          全部记录</button
        ><button
          v-for="c in categories"
          :key="c.id"
          :class="{ active: active === c.slug }"
          :aria-pressed="active === c.slug"
          @click="load(c.slug)"
        >
          {{ c.name }} <small>{{ c.article_count }}</small>
        </button>
      </div>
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
      <div class="journal-quote">
        <span>“</span>
        <p>生活不在别处，<br />在每一次认真记录的此刻。</p>
        <small>WORDS & MOMENTS</small>
      </div>
    </div>
  </div>
</template>

<style scoped>
.home-picks {
  padding: 20px;
  margin: 22px 0;
}
.home-picks > a {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-top: 16px;
  color: var(--text);
  font-size: 14px;
  line-height: 1.7;
}
.home-picks > a span {
  flex: 1;
  min-width: 0;
}
.home-picks > a:hover {
  color: var(--accent);
}
.feed-description {
  margin: 8px 0 0;
  color: var(--text-soft);
  font-size: 13px;
  line-height: 1.7;
}
.section-heading {
  align-items: center;
}
.journal-quote {
  border-top: 1px solid var(--border);
  padding-top: 32px;
}
</style>
