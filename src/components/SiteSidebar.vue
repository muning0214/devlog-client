<script setup>
import { onMounted, ref } from 'vue'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { fetchCategories, fetchStatistics } from '@/api/community'
import { fetchTagCounts } from '@/api/tag'
import { assetUrl } from '@/api/request'
import AppIcon from './AppIcon.vue'
import ArticleSearchForm from './ArticleSearchForm.vue'
const { site } = useSiteSettings()
const categories = ref([]),
  tags = ref([]),
  stats = ref(null)
onMounted(async () => {
  const results = await Promise.allSettled([fetchCategories(), fetchTagCounts(), fetchStatistics()])
  if (results[0].status === 'fulfilled') categories.value = results[0].value
  if (results[1].status === 'fulfilled') tags.value = results[1].value
  if (results[2].status === 'fulfilled') stats.value = results[2].value
})
</script>
<template>
  <aside class="journal-sidebar">
    <section class="paper profile-card">
      <div class="profile-banner"></div>
      <div class="profile-avatar">
        <img v-if="site.avatar_path" :src="assetUrl(site.avatar_path)" alt="作者头像" /><AppIcon
          v-else
          name="leaf"
          :size="34"
        />
      </div>
      <h2>{{ site.author_name }}</h2>
      <p>{{ site.author_bio }}</p>
      <span class="status-dot">生活明朗，万物可爱</span>
      <div class="profile-stats">
        <RouterLink to="/articles"
          ><strong>{{ stats?.articles ?? '—' }}</strong
          ><span>文章</span></RouterLink
        ><RouterLink to="/categories"
          ><strong>{{ stats?.categories ?? '—' }}</strong
          ><span>分类</span></RouterLink
        >
        <div>
          <strong>{{ stats?.views ?? '—' }}</strong
          ><span>阅读</span>
        </div>
      </div>
      <RouterLink to="/about" class="btn btn--primary profile-about"
        >认识一下 <AppIcon name="arrow" :size="15"
      /></RouterLink>
      <div class="profile-social">
        <a v-if="site.github" :href="site.github" target="_blank" rel="noopener noreferrer"
          >GitHub ↗</a
        ><a v-if="site.email" :href="`mailto:${site.email}`">写封邮件 ↗</a>
      </div>
    </section>
    <section class="paper sidebar-search">
      <h3><AppIcon name="search" :size="16" />搜索</h3>
      <div><ArticleSearchForm label="侧栏搜索文章" /></div>
    </section>
    <section v-if="categories.length" class="paper side-section">
      <h3><AppIcon name="grid" /> 文章分类</h3>
      <RouterLink
        v-for="c in categories"
        :key="c.id"
        :to="{ path: '/articles', query: { category: c.slug } }"
        class="category-row"
        ><span>{{ c.name }}</span
        ><span>{{ c.article_count }}</span></RouterLink
      >
    </section>
    <section v-if="tags.length" class="paper side-section">
      <h3><AppIcon name="tag" /> 标签漫游</h3>
      <div class="cloud-tags">
        <RouterLink
          v-for="t in tags"
          :key="t.tag"
          :to="{ path: '/articles', query: { tag: t.tag } }"
          ># {{ t.tag }} <small>{{ t.article_count }}</small></RouterLink
        >
      </div>
    </section>
    <section class="sidebar-note">
      <AppIcon name="leaf" :size="24" />
      <p>不必匆忙赶路，<br />好风景值得停留。</p>
      <span>TAKE YOUR TIME</span>
    </section>
  </aside>
</template>

<style scoped>
.sidebar-search h3 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 500;
  padding: 15px 17px;
  margin: 0;
  border-bottom: 1px solid var(--border);
}
.sidebar-search > div {
  padding: 15px;
}
</style>
