<script setup>
import { computed } from 'vue'
import CoverImage from './CoverImage.vue'
import AppIcon from './AppIcon.vue'
import { formatDateTime } from '@/utils/format'
const props = defineProps({ article: { type: Object, required: true } })
const detail = computed(() => ({ name: 'ArticleDetail', params: { slug: props.article.slug } }))
</script>

<template>
  <article class="search-result-card">
    <div class="search-result-body">
      <time class="search-result-date" :datetime="article.published_at || article.created_at">
        <AppIcon name="clock" :size="13" />发布于
        {{ formatDateTime(article.published_at || article.created_at) }}
      </time>
      <h2>
        <RouterLink :to="detail">{{ article.title }}</RouterLink>
      </h2>
      <div class="search-result-stats">
        <span><AppIcon name="eye" :size="14" />{{ article.views || 0 }} 热度</span>
        <span><AppIcon name="chat" :size="14" />{{ article.comment_count || 0 }} 评论</span>
      </div>
      <p class="search-result-summary">{{ article.summary || '打开文章，继续阅读这段记录。' }}</p>
      <div class="search-result-labels">
        <RouterLink
          v-if="article.category_slug"
          :to="{ name: 'ArticleList', query: { category: article.category_slug } }"
          ><AppIcon name="book" :size="14" />{{ article.category_name }}</RouterLink
        >
        <RouterLink
          v-for="tag in (article.tags || []).slice(0, 2)"
          :key="tag"
          :to="{ name: 'ArticleList', query: { tag } }"
          ><AppIcon name="tag" :size="13" />{{ tag }}</RouterLink
        >
      </div>
    </div>
    <RouterLink :to="detail" class="search-result-cover" tabindex="-1" aria-hidden="true">
      <CoverImage :path="article.cover_path" :seed="article.slug" :title="article.title" />
    </RouterLink>
  </article>
</template>

<style scoped>
.search-result-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  min-height: 300px;
  border-radius: 12px;
  overflow: hidden;
  background: var(--bg-elev);
  box-shadow: 0 2px 7px #223c3014;
  border: 1px solid var(--border);
}
.search-result-body {
  padding: 24px 30px 20px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.search-result-date {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--text-soft);
}
.search-result-body h2 {
  font-size: 20px;
  font-weight: 650;
  line-height: 1.65;
  margin: 14px 0 10px;
  overflow-wrap: anywhere;
}
.search-result-body h2 a {
  color: var(--text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.search-result-body h2 a:hover {
  color: var(--accent);
}
.search-result-stats,
.search-result-stats span {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--text-soft);
}
.search-result-stats {
  gap: 12px;
}
.search-result-stats svg {
  color: #ff7658;
}
.search-result-summary {
  margin: 17px 0 24px;
  color: var(--text);
  font-size: 14px;
  line-height: 1.9;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.search-result-labels {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
}
.search-result-labels a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 3px;
  background: var(--bg-soft);
  color: var(--text-soft);
  font-size: 11px;
}
.search-result-labels a:hover {
  color: var(--accent);
  background: var(--accent-soft);
}
.search-result-labels svg {
  color: #a38ce6;
}
.search-result-labels a:first-child svg {
  color: #e7b759;
}
.search-result-cover {
  min-height: 300px;
  position: relative;
  overflow: hidden;
}
.search-result-cover img {
  position: absolute;
  width: 100%;
  height: 100%;
  inset: 0;
  object-fit: cover;
  transition: transform 0.5s;
}
.search-result-cover:hover img {
  transform: scale(1.05);
}
.search-result-card:nth-child(even) .search-result-cover {
  grid-column: 1;
  grid-row: 1;
}
.search-result-card:nth-child(even) .search-result-body {
  grid-column: 2;
  text-align: right;
  align-items: flex-end;
}
.search-result-card:nth-child(even) .search-result-labels {
  justify-content: flex-end;
}
@media (max-width: 1100px) {
  .search-result-body {
    padding: 22px;
  }
  .search-result-body h2 {
    font-size: 18px;
  }
}
@media (max-width: 640px) {
  .search-result-card {
    grid-template-columns: minmax(0, 1fr);
  }
  .search-result-card .search-result-cover,
  .search-result-card:nth-child(even) .search-result-cover {
    grid-column: 1;
    grid-row: 1;
    height: 210px;
    min-height: 0;
  }
  .search-result-card .search-result-body,
  .search-result-card:nth-child(even) .search-result-body {
    grid-column: 1;
    grid-row: 2;
    text-align: left;
    align-items: flex-start;
    padding: 22px;
  }
  .search-result-card:nth-child(even) .search-result-labels {
    justify-content: flex-start;
  }
  .search-result-summary {
    -webkit-line-clamp: 3;
    margin-bottom: 20px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .search-result-cover img {
    transition: none;
  }
}
</style>
