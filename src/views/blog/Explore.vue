<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { fetchArchives, fetchCategories, fetchLinks, fetchMoments } from '@/api/community'
import { fetchTagCounts } from '@/api/tag'
import { assetUrl } from '@/api/request'
import { formatDateShort, formatDateTime } from '@/utils/format'
import PageState from '@/components/PageState.vue'
import AppIcon from '@/components/AppIcon.vue'

const route = useRoute()
const loading = ref(true),
  error = ref(''),
  rows = ref([])
const page = ref(1),
  pages = ref(1),
  total = ref(0)
const failedAvatars = ref(new Set())
const kind = computed(() => route.meta.explore)
const presentation = computed(
  () =>
    ({
      categories: {
        icon: 'grid',
        title: '从感兴趣的话题开始',
        description: '按主题整理，找到你想读的那一页。',
        unit: '个分类',
      },
      archives: {
        icon: 'clock',
        title: '文字留下的足迹',
        description: '沿着时间，翻看每一篇记录。',
        unit: '篇文章',
      },
      tags: {
        icon: 'tag',
        title: '循着关键词，遇见灵感',
        description: '一个标签，串起相近的思考。',
        unit: '个标签',
      },
      moments: {
        icon: 'leaf',
        title: '把日常留在这里',
        description: '一些此刻，一点心情，一段生活。',
        unit: '条动态',
      },
      links: {
        icon: 'link',
        title: '去朋友的小站坐坐',
        description: '以文字相识，让好内容彼此连接。',
        unit: '位朋友',
      },
    })[kind.value] || {},
)

let generation = 0
async function load() {
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const loaders = {
      archives: () => fetchArchives(page.value),
      categories: fetchCategories,
      links: fetchLinks,
      moments: () => fetchMoments(page.value),
      tags: fetchTagCounts,
    }
    const result = await loaders[kind.value]()
    if (current !== generation) return
    rows.value = Array.isArray(result) ? result : result?.list || []
    pages.value = result?.total_pages || 1
    total.value = result?.total ?? rows.value.length
    failedAvatars.value = new Set()
  } catch (e) {
    if (current === generation) error.value = e?.message || '暂时无法加载，请稍后重试。'
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(
  kind,
  () => {
    page.value = 1
    rows.value = []
    total.value = 0
    load()
  },
  { immediate: true },
)
onUnmounted(() => {
  generation++
})
const turn = async (next) => {
  page.value = next
  await load()
  document.getElementById('main-content')?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
const archiveGroups = computed(() => {
  const groups = new Map()
  for (const article of rows.value) {
    const date = String(article.published_at || article.created_at || '')
    const year = /^\d{4}/.test(date) ? date.slice(0, 4) : '未标日期'
    const month = /^\d{4}-\d{2}/.test(date) ? date.slice(5, 7) : ''
    if (!groups.has(year)) groups.set(year, new Map())
    const months = groups.get(year)
    if (!months.has(month)) months.set(month, [])
    months.get(month).push(article)
  }
  return Array.from(groups, ([year, months]) => ({
    year,
    count: Array.from(months.values()).reduce((sum, items) => sum + items.length, 0),
    months: Array.from(months, ([month, items]) => ({ month, items })).sort((a, b) =>
      b.month.localeCompare(a.month),
    ),
  })).sort((a, b) => b.year.localeCompare(a.year))
})
const categoryIcon = (slug) =>
  ({
    engineering: 'code',
    life: 'heart',
    reading: 'book',
  })[slug] || 'book'
const safeExternal = (value) => {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}
</script>

<template>
  <section class="explore-page" :class="'explore-page--' + kind" :aria-label="route.meta.title">
    <header class="explore-page__intro">
      <div>
        <span class="explore-page__eyebrow"
          ><AppIcon :name="presentation.icon" :size="18" />慢慢探索</span
        >
        <h2>{{ presentation.title }}</h2>
        <p>{{ presentation.description }}</p>
      </div>
      <span v-if="!loading && !error" class="explore-page__total"
        ><strong>{{ total }}</strong
        >{{ presentation.unit }}</span
      >
    </header>
    <PageState :loading="loading" :error="error" loading-label="正在整理这些记录…">
      <template #action><button class="btn" @click="load">重新加载</button></template>

      <div v-if="!rows.length" class="explore-empty">
        <div class="explore-empty__art" aria-hidden="true">
          <span></span
          ><AppIcon
            :name="kind === 'links' ? 'link' : kind === 'moments' ? 'leaf' : 'book'"
            :size="42"
          /><i></i>
        </div>
        <h3>
          {{
            kind === 'links'
              ? '新朋友，还在路上'
              : kind === 'moments'
                ? '下一段日常，正在发生'
                : '新的记录，值得等待'
          }}
        </h3>
        <p>
          {{
            kind === 'links'
              ? '这里还没有友链，先去读几篇文章吧。'
              : kind === 'moments'
                ? '暂时还没有发布动态，已写下的故事都在文章里。'
                : '这里暂时没有内容，可以先浏览已经发布的文章。'
          }}
        </p>
        <div class="explore-empty__actions">
          <RouterLink class="explore-primary-link" :to="{ name: 'ArticleList' }"
            >去读文章<AppIcon name="arrow" :size="17"
          /></RouterLink>
          <button class="explore-retry" @click="load">再看看</button>
        </div>
      </div>

      <div v-else-if="kind === 'categories'" class="explore-category-grid">
        <RouterLink
          v-for="(category, index) in rows"
          :key="category.id"
          :to="{ name: 'ArticleList', query: { category: category.slug } }"
          class="explore-category-card"
          :data-tone="index % 4"
        >
          <div class="explore-category-card__cover" aria-hidden="true">
            <span class="explore-category-card__number">{{
              String(index + 1).padStart(2, '0')
            }}</span>
            <AppIcon :name="categoryIcon(category.slug)" :size="46" />
            <i class="explore-category-card__orb"></i>
          </div>
          <div class="explore-category-card__body">
            <h3>{{ category.name }}</h3>
            <p>{{ category.description || '在这里，发现同一个主题的不同侧面。' }}</p>
            <span>{{ category.article_count }} 篇文章<AppIcon name="arrow" :size="19" /></span>
          </div>
        </RouterLink>
      </div>

      <div v-else-if="kind === 'archives'" class="explore-archive">
        <section v-for="group in archiveGroups" :key="group.year" class="explore-archive__year">
          <header>
            <h3>{{ group.year }}</h3>
            <span>本页 {{ group.count }} 篇</span>
          </header>
          <div class="explore-archive__months">
            <section
              v-for="month in group.months"
              :key="month.month"
              class="explore-archive__month"
            >
              <h4>{{ month.month ? Number(month.month) + ' 月' : '未标日期' }}</h4>
              <RouterLink
                v-for="article in month.items"
                :key="article.id"
                :to="{ name: 'ArticleDetail', params: { slug: article.slug } }"
                class="explore-archive__entry"
              >
                <time :datetime="article.published_at || article.created_at">{{
                  formatDateShort(article.published_at || article.created_at).slice(5)
                }}</time>
                <span>{{ article.title }}</span
                ><AppIcon name="arrow" :size="17" />
              </RouterLink>
            </section>
          </div>
        </section>
      </div>

      <div v-else-if="kind === 'tags'" class="explore-tag-cloud">
        <RouterLink
          v-for="(tag, index) in rows"
          :key="tag.tag"
          :to="{ name: 'ArticleList', query: { tag: tag.tag } }"
          :data-tone="index % 4"
        >
          <span># {{ tag.tag }}</span
          ><small>{{ tag.article_count }} 篇</small>
        </RouterLink>
      </div>

      <div v-else-if="kind === 'links'" class="explore-friend-grid">
        <a
          v-for="(friend, index) in rows"
          :key="friend.id"
          :href="safeExternal(friend.url)"
          target="_blank"
          rel="noopener noreferrer"
          class="explore-friend-card"
          :data-tone="index % 4"
          :aria-disabled="!safeExternal(friend.url) || undefined"
        >
          <span class="explore-friend-card__avatar">
            <img
              v-if="friend.avatar && !failedAvatars.has(friend.id)"
              :src="assetUrl(friend.avatar)"
              alt=""
              loading="lazy"
              referrerpolicy="no-referrer"
              @error="failedAvatars.add(friend.id)"
            />
            <span v-else>{{ friend.name?.slice(0, 1) || '友' }}</span>
          </span>
          <div>
            <h3>{{ friend.name }}<span aria-hidden="true">↗</span></h3>
            <p>{{ friend.description || '去朋友的小站坐坐。' }}</p>
          </div>
        </a>
      </div>

      <div v-else class="explore-moments">
        <article v-for="moment in rows" :key="moment.id" class="explore-moment">
          <span class="explore-moment__mark" aria-hidden="true"
            ><AppIcon name="leaf" :size="21"
          /></span>
          <div class="explore-moment__body">
            <time :datetime="moment.created_at">{{ formatDateTime(moment.created_at) }}</time>
            <p>{{ moment.content }}</p>
            <img
              v-if="moment.image_path"
              :src="assetUrl(moment.image_path)"
              alt="动态配图"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
            <span v-if="moment.location" class="explore-moment__location"
              ><AppIcon name="pin" :size="14" />{{ moment.location }}</span
            >
          </div>
        </article>
      </div>
    </PageState>
    <nav
      v-if="!loading && !error && pages > 1"
      class="pager explore-pagination"
      aria-label="内容分页"
    >
      <button :disabled="page <= 1" @click="turn(page - 1)">← 上一页</button
      ><span>{{ page }} / {{ pages }}</span
      ><button :disabled="page >= pages" @click="turn(page + 1)">下一页 →</button>
    </nav>
  </section>
</template>

<style src="../../assets/explore-pages.css"></style>
