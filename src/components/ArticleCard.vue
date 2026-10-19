<script setup>
import { computed } from 'vue'
import CoverImage from './CoverImage.vue'
import AppIcon from './AppIcon.vue'
import { formatDateShort } from '@/utils/format'
const props = defineProps({
  article: { type: Object, required: true },
  variant: { type: String, default: 'default' },
})
const detail = computed(() => ({ name: 'ArticleDetail', params: { slug: props.article.slug } }))
</script>
<template>
  <article class="journal-card">
    <RouterLink :to="detail" class="journal-card-cover" tabindex="-1"
      ><CoverImage :path="article.cover_path" :seed="article.slug" :title="article.title" /><span
        v-if="article.featured"
        class="featured-badge"
        >精选</span
      ><span v-if="article.category_name" class="category-badge">{{
        article.category_name
      }}</span></RouterLink
    >
    <div class="journal-card-body">
      <div class="journal-card-date">
        <AppIcon name="clock" :size="13" />{{
          formatDateShort(article.published_at || article.created_at)
        }}<span>· {{ article.reading_minutes || 1 }} 分钟阅读</span>
      </div>
      <h3>
        <RouterLink :to="detail">{{ article.title }}</RouterLink>
      </h3>
      <p>{{ article.summary || '打开文章，继续阅读这段记录。' }}</p>
      <div class="journal-card-bottom">
        <div class="card-tag-list">
          <RouterLink
            v-for="tag in (article.tags || []).slice(0, 2)"
            :key="tag"
            :to="{ path: '/articles', query: { tag } }"
            ># {{ tag }}</RouterLink
          >
        </div>
        <span
          ><AppIcon name="eye" :size="14" />{{ article.views || 0
          }}<AppIcon name="chat" :size="13" />{{ article.comment_count || 0 }}</span
        >
      </div>
    </div>
  </article>
</template>
