<script setup>
import { onMounted, ref, watch } from 'vue'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { fetchCategories, fetchStatistics } from '@/api/community'
import { fetchTagCounts } from '@/api/tag'
import { assetUrl } from '@/api/request'
import AppIcon from './AppIcon.vue'
import BrandMark from './BrandMark.vue'
import ArticleSearchForm from './ArticleSearchForm.vue'
defineProps({ compact: { type: Boolean, default: false } })
const { site } = useSiteSettings()
const avatarFailed = ref(false)
watch(
  () => site.value.avatar_path,
  () => {
    avatarFailed.value = false
  },
)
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
  <aside class="journal-sidebar" :class="{ 'reading-sidebar': compact }">
    <section class="paper profile-card">
      <div v-if="!compact" class="profile-banner"></div>
      <div class="profile-avatar">
        <img
          v-if="site.avatar_path && !avatarFailed"
          :src="assetUrl(site.avatar_path)"
          alt="作者头像"
          @error="avatarFailed = true"
        />
        <BrandMark v-else :size="compact ? 78 : 52" label="作者默认头像" />
      </div>
      <h2>{{ compact ? site.site_name : site.author_name }}</h2>
      <p v-if="!compact">{{ site.author_bio }}</p>
      <span v-if="!compact" class="status-dot">生活明朗，万物可爱</span>
      <div class="profile-stats">
        <RouterLink to="/articles"
          ><strong>{{ stats?.articles ?? '—' }}</strong
          ><span><span v-if="compact" aria-hidden="true">📖 </span>文章</span></RouterLink
        ><RouterLink to="/categories"
          ><strong>{{ stats?.categories ?? '—' }}</strong
          ><span><span v-if="compact" aria-hidden="true">📒 </span>分类</span></RouterLink
        >
        <div>
          <strong>{{ stats?.views ?? '—' }}</strong
          ><span><span v-if="compact" aria-hidden="true">🔥 </span>阅读</span>
        </div>
      </div>
      <RouterLink v-if="!compact" to="/about" class="btn btn--primary profile-about"
        >认识一下 <AppIcon name="arrow" :size="15"
      /></RouterLink>
      <div v-if="!compact" class="profile-social">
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
    <section v-if="!compact" class="sidebar-note">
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
.reading-sidebar .profile-card {
  padding: 24px 18px 26px;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(165deg, #f8fce9 0%, #e7f8fa 45%, #c3e9fa 100%);
  box-shadow: none;
  color: #172f35;
}
.reading-sidebar .profile-avatar {
  width: 112px;
  height: 112px;
  margin: 0 auto 18px;
  border: 1px solid rgb(95 157 163 / 20%);
  box-shadow: none;
  color: #48a3af;
  background: rgb(255 255 255 / 82%);
}
.reading-sidebar .profile-card h2 {
  margin: 0;
  font-family: 'Trebuchet MS', 'Microsoft YaHei', sans-serif;
  font-size: 32px;
  font-weight: 700;
  line-height: 1.4;
  letter-spacing: 1px;
}
.reading-sidebar .profile-stats {
  gap: 8px;
  margin: 26px 0 0;
}
.reading-sidebar .profile-stats > a,
.reading-sidebar .profile-stats > div {
  display: flex;
  flex-direction: column-reverse;
  gap: 12px;
  border: 0;
  color: inherit;
}
.reading-sidebar .profile-stats strong {
  font-family: inherit;
  font-size: 18px;
  font-weight: 400;
  line-height: 1.3;
}
.reading-sidebar .profile-stats span {
  color: inherit;
  font-size: 13px;
  white-space: nowrap;
}
.reading-sidebar .profile-stats > a:hover {
  color: #e95b45;
}
.reading-sidebar .paper:not(.profile-card) {
  border-radius: 13px;
  box-shadow: 0 2px 10px rgb(31 57 67 / 6%);
}
@media (max-width: 760px) {
  .reading-sidebar .profile-card {
    padding: 22px 18px;
  }
  .reading-sidebar .profile-avatar {
    width: 96px;
    height: 96px;
    margin-bottom: 12px;
  }
  .reading-sidebar .profile-card h2 {
    font-size: 27px;
  }
  .reading-sidebar .profile-stats {
    margin-top: 18px;
  }
}
</style>
