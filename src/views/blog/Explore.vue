<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { fetchArchives, fetchCategories, fetchLinks, fetchMoments } from '@/api/community'
import { fetchTagCounts } from '@/api/tag'
import { assetUrl } from '@/api/request'
import { formatDateShort, formatDateTime } from '@/utils/format'
import SiteSidebar from '@/components/SiteSidebar.vue'
import PageState from '@/components/PageState.vue'
import AppIcon from '@/components/AppIcon.vue'
const route = useRoute(),
  loading = ref(true),
  error = ref(''),
  rows = ref([]),
  page = ref(1),
  pages = ref(1),
  total = ref(0)
const kind = computed(() => route.meta.explore)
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
    const r = await loaders[kind.value]()
    if (current !== generation) return
    rows.value = Array.isArray(r) ? r : r.list
    pages.value = r.total_pages || 1
    total.value = r.total ?? rows.value.length
  } catch (e) {
    if (current === generation) error.value = e.message
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(
  kind,
  () => {
    page.value = 1
    load()
  },
  { immediate: true },
)
const turn = async (p) => {
  page.value = p
  await load()
  document.getElementById('main-content')?.scrollIntoView({ behavior: 'smooth' })
}
const archiveGroups = computed(() => {
  const groups = {}
  for (const a of rows.value) {
    const year = String(a.published_at).slice(0, 4)
    ;(groups[year] ??= []).push(a)
  }
  return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]))
})
</script>
<template>
  <div class="journal-grid">
    <SiteSidebar />
    <div class="journal-feed">
      <section class="paper content-paper">
        <div class="section-heading">
          <div>
            <span class="eyebrow">LITTLE THINGS, BIG MEMORIES</span>
            <h2>{{ route.meta.title }}<span class="heading-dot">.</span></h2>
          </div>
          <small>{{ total }} {{ kind === 'archives' ? '篇记录' : '项' }}</small>
        </div>
        <PageState
          :loading="loading"
          :error="error"
          :empty="!rows.length"
          :empty-text="
            kind === 'links'
              ? '友链花园正在生长，期待新朋友。'
              : kind === 'moments'
                ? '暂时还没有动态，日常的故事正在酝酿。'
                : '这里还没有内容。'
          "
          ><template #action><button class="btn" @click="load">重新加载</button></template>
          <div v-if="kind === 'archives'" class="archive-timeline">
            <section v-for="[year, items] in archiveGroups" :key="year">
              <h3>
                {{ year }}<small>{{ items.length }} 篇</small>
              </h3>
              <RouterLink
                v-for="a in items"
                :key="a.id"
                :to="{ name: 'ArticleDetail', params: { slug: a.slug } }"
                class="archive-entry"
                ><time>{{ formatDateShort(a.published_at).slice(5) }}</time
                ><span>{{ a.title }}</span
                ><AppIcon name="arrow" :size="15"
              /></RouterLink>
            </section>
          </div>
          <div v-else-if="kind === 'categories'" class="category-grid">
            <RouterLink
              v-for="c in rows"
              :key="c.id"
              :to="{ name: 'ArticleList', query: { category: c.slug } }"
              class="category-tile"
              ><AppIcon name="book" :size="26" />
              <h3>{{ c.name }}</h3>
              <p>{{ c.description }}</p>
              <span>{{ c.article_count }} 篇文章 →</span></RouterLink
            >
          </div>
          <div v-else-if="kind === 'tags'" class="cloud-tags large">
            <RouterLink
              v-for="t in rows"
              :key="t.tag"
              :to="{ name: 'ArticleList', query: { tag: t.tag } }"
              ># {{ t.tag }} <small>{{ t.article_count }}</small></RouterLink
            >
          </div>
          <div v-else-if="kind === 'links'" class="friend-grid">
            <a
              v-for="link in rows"
              :key="link.id"
              :href="link.url"
              target="_blank"
              rel="noopener noreferrer"
              class="friend-card"
              ><img v-if="link.avatar" :src="link.avatar" alt="" loading="lazy" /><span
                v-else
                class="friend-initial"
                >{{ link.name.slice(0, 1) }}</span
              >
              <div>
                <h3>{{ link.name }} ↗</h3>
                <p>{{ link.description || '去朋友的小站坐坐。' }}</p>
              </div></a
            >
          </div>
          <div v-else class="moments-list">
            <article v-for="m in rows" :key="m.id" class="moment">
              <div class="moment-dot"><AppIcon name="leaf" :size="17" /></div>
              <time>{{ formatDateTime(m.created_at) }}</time>
              <p class="moment-content">{{ m.content }}</p>
              <img
                v-if="m.image_path"
                :src="assetUrl(m.image_path)"
                alt="动态配图"
                loading="lazy"
              /><span v-if="m.location" class="moment-location"
                ><AppIcon name="pin" :size="14" />{{ m.location }}</span
              >
            </article>
          </div>
        </PageState>
        <div v-if="pages > 1" class="pager">
          <button :disabled="page <= 1" @click="turn(page - 1)">← 上一页</button
          ><span>{{ page }} / {{ pages }}</span
          ><button :disabled="page >= pages" @click="turn(page + 1)">下一页 →</button>
        </div>
      </section>
    </div>
  </div>
</template>
