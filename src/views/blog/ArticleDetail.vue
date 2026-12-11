<script setup>
import { computed, onMounted, onUnmounted, ref, watch, nextTick } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { fetchArticleBySlug, fetchNeighbours, fetchRelated } from '@/api/article'
import { useUserStore } from '@/store/user'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useArticleReading } from '@/composables/useArticleReading'
import { usePortalPreferences } from '@/composables/usePortalPreferences'
import { useTheme } from '@/composables/useTheme'
import { assetUrl } from '@/api/request'
import { formatDate, formatCount } from '@/utils/format'
import MarkdownView from '@/components/MarkdownView.vue'
import PageState from '@/components/PageState.vue'
import CoverImage from '@/components/CoverImage.vue'
import ArticleToc from '@/components/ArticleToc.vue'
import AppIcon from '@/components/AppIcon.vue'
import CommentSection from '@/components/CommentSection.vue'
import { useDocumentTitle } from '@/composables/useDocumentTitle'

const route = useRoute()
const { state } = useUserStore()
const { site } = useSiteSettings()
const { theme, fontSize } = useArticleReading()
const { petals } = usePortalPreferences()
const { isDark, toggleTheme } = useTheme()
const themes = [
  { id: 'classic', label: '经典' },
  { id: 'chocolate', label: '巧克力' },
  { id: 'purple', label: '暮山紫' },
]
const loading = ref(true)
const error = ref('')
const notFound = ref(false)
const article = ref(null)
const neighbours = ref({ prev: null, next: null })
const related = ref([])
const toc = ref([])
const activeToc = ref('')
const commentsTotal = ref(null)
const contentRoot = ref(null)
const commentsRoot = ref(null)
const tocVisible = ref(true)
const tocDrawerOpen = ref(false)
const settingsOpen = ref(false)
const compact = ref(false)
const progress = ref(0)
const slug = computed(() => String(route.params.slug || ''))
const isAuthor = computed(
  () => !!state.user && !!article.value && article.value.user_id === state.user.id,
)
const attachments = computed(() => article.value?.attachments || [])
useDocumentTitle(
  computed(() =>
    article.value
      ? `${article.value.title} · ${site.value.site_name}`
      : `文章 · ${site.value.site_name}`,
  ),
)

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const behavior = () => (reducedMotion() ? 'instant' : 'smooth')
let generation = 0
let frame = 0
let resizeObserver
let media
const updatePosition = () => {
  frame = 0
  const root = contentRoot.value
  if (!root) return
  const markdown = root.querySelector('.markdown')
  if (markdown) {
    const start = markdown.getBoundingClientRect().top + window.scrollY - 90
    // 进度仅统计正文，读完正文即到 100%，不把评论和推荐混入。
    const distance = Math.max(1, markdown.offsetHeight - window.innerHeight + 110)
    progress.value = Math.round(Math.max(0, Math.min(1, (window.scrollY - start) / distance)) * 100)
  }
  let current = toc.value[0]?.id || ''
  for (const item of toc.value) {
    const heading = document.getElementById(item.id)
    if (heading && heading.getBoundingClientRect().top <= 120) current = item.id
  }
  activeToc.value = current
}
const schedulePosition = () => {
  if (!frame) frame = requestAnimationFrame(updatePosition)
}
watch(toc, async () => {
  await nextTick()
  resizeObserver?.disconnect()
  if (contentRoot.value) {
    resizeObserver = new ResizeObserver(schedulePosition)
    resizeObserver.observe(contentRoot.value)
  }
  schedulePosition()
})
watch(activeToc, async (id) => {
  await nextTick()
  for (const nav of document.querySelectorAll('.article-toc__list')) {
    const active = Array.from(nav.querySelectorAll('a')).find(
      (a) => a.getAttribute('href') === '#' + id,
    )
    if (active && active.offsetTop < nav.scrollTop) nav.scrollTop = active.offsetTop
    else if (active && active.offsetTop + active.offsetHeight > nav.scrollTop + nav.clientHeight)
      nav.scrollTop = active.offsetTop + active.offsetHeight - nav.clientHeight
  }
})
const load = async () => {
  const current = ++generation
  const requestedSlug = slug.value
  neighbours.value = { prev: null, next: null }
  related.value = []
  toc.value = []
  activeToc.value = ''
  commentsTotal.value = null
  progress.value = 0
  tocDrawerOpen.value = false
  settingsOpen.value = false
  loading.value = true
  error.value = ''
  notFound.value = false
  article.value = null
  try {
    const data = await fetchArticleBySlug(requestedSlug)
    if (current !== generation) return
    if (!data) {
      notFound.value = true
      return
    }
    article.value = data
    fetchNeighbours(requestedSlug)
      .then((n) => {
        if (current === generation) neighbours.value = n || { prev: null, next: null }
      })
      .catch(() => {
        /* 正文保留，推荐暂不可用时不阻塞阅读 */
      })
    fetchRelated(requestedSlug, 4)
      .then((r) => {
        if (current === generation) related.value = r || []
      })
      .catch(() => {
        /* 推荐接口失败不覆盖正文 */
      })
  } catch (e) {
    if (current === generation) error.value = e?.message || '加载失败'
  } finally {
    if (current === generation) loading.value = false
  }
}
const scrollTo = async (id) => {
  tocDrawerOpen.value = false
  await nextTick()
  const el = document.getElementById(id)
  if (!el) return
  el.scrollIntoView({ behavior: behavior(), block: 'start' })
  activeToc.value = id
}
const toggleToc = () => {
  if (compact.value) tocDrawerOpen.value = !tocDrawerOpen.value
  else tocVisible.value = !tocVisible.value
}
const onMedia = () => {
  compact.value = media.matches
  tocDrawerOpen.value = false
}
const jumpToComments = () =>
  commentsRoot.value?.scrollIntoView({ behavior: behavior(), block: 'start' })
onMounted(() => {
  media = window.matchMedia('(max-width: 1100px)')
  onMedia()
  media.addEventListener('change', onMedia)
  window.addEventListener('scroll', schedulePosition, { passive: true })
  window.addEventListener('resize', schedulePosition, { passive: true })
  load()
})
watch(slug, load)
onUnmounted(() => {
  generation++
  cancelAnimationFrame(frame)
  resizeObserver?.disconnect()
  media?.removeEventListener('change', onMedia)
  window.removeEventListener('scroll', schedulePosition)
  window.removeEventListener('resize', schedulePosition)
})
</script>

<template>
  <div
    class="article-reader"
    :data-reading-theme="theme"
    :style="{ '--reading-font-size': fontSize + 'px' }"
  >
    <PageState :loading="loading" :error="error" loading-label="正在加载文章…">
      <template #action>
        <button class="btn btn--primary" @click="load">重新加载</button>
        <RouterLink class="btn" :to="{ name: 'ArticleList' }">返回文章列表</RouterLink>
      </template>
      <div v-if="notFound" class="container">
        <div class="state-block state-block--empty">
          <a-result
            status="404"
            title="找不到这篇文章"
            sub-title="它可能还没发布，或者链接已经变了。"
          />
          <RouterLink class="btn btn--primary" :to="{ name: 'ArticleList' }"
            >去文章列表看看</RouterLink
          >
        </div>
      </div>
      <template v-else-if="article">
        <header class="article-hero">
          <CoverImage :path="article.cover_path" :seed="article.slug" :alt="article.title" eager />
          <div class="article-hero__shade"></div>
          <div class="article-hero__inner">
            <div class="article-hero__copy">
              <h1 class="article__title">{{ article.title }}</h1>
              <div class="article__meta">
                <span
                  ><AppIcon name="user" :size="16" />{{
                    article.author_name || site.author_name
                  }}</span
                >
                <time :datetime="article.published_at || article.created_at"
                  ><AppIcon name="clock" :size="16" />{{
                    formatDate(article.published_at || article.created_at)
                  }}</time
                >
                <span><AppIcon name="eye" :size="16" />{{ formatCount(article.views) }} 阅读</span>
                <button @click="jumpToComments">
                  <AppIcon name="chat" :size="16" />{{
                    commentsTotal === null ? '评论' : commentsTotal + ' 评论'
                  }}
                </button>
                <span class="article-reading-time">{{ article.reading_minutes || 1 }} 分钟</span>
                <RouterLink
                  v-if="isAuthor"
                  class="article__edit"
                  :to="{ name: 'ArticleEdit', params: { id: article.id } }"
                  >编辑</RouterLink
                >
              </div>
            </div>
            <div class="article-theme-switch" role="group" aria-label="文章配色">
              <button
                v-for="t in themes"
                :key="t.id"
                :data-theme-option="t.id"
                :aria-pressed="theme === t.id"
                @click="theme = t.id"
              >
                {{ t.label }}
              </button>
            </div>
          </div>
        </header>

        <div class="article-reading-layout" :class="{ 'is-toc-hidden': !tocVisible }">
          <article ref="contentRoot" class="article article-reading-content">
            <nav class="breadcrumb" aria-label="面包屑">
              <RouterLink :to="{ name: 'Home' }">博客</RouterLink><span>/</span>
              <RouterLink :to="{ name: 'ArticleList' }">文章</RouterLink>
              <template v-if="article.category_slug"
                ><span>/</span
                ><RouterLink
                  :to="{ name: 'ArticleList', query: { category: article.category_slug } }"
                  >{{ article.category_name }}</RouterLink
                ></template
              >
            </nav>
            <p v-if="article.status === 'draft' && isAuthor" class="notice notice--info">
              这是一篇<strong>草稿</strong>，只有你自己能看到。
              <RouterLink
                class="link-inline"
                :to="{ name: 'ArticleEdit', params: { id: article.id } }"
                >继续编辑</RouterLink
              >
            </p>
            <p v-if="article.summary" class="article-reading-summary">{{ article.summary }}</p>
            <MarkdownView
              :key="slug"
              :markdown="article.content || ''"
              image-preview
              @toc="toc = $event"
            />
            <section v-if="attachments.length" class="attachments">
              <h2 class="attachments__title">附件（{{ attachments.length }}）</h2>
              <ul class="attachments__list">
                <li v-for="a in attachments" :key="a.path" class="attachments__item">
                  <AppIcon name="link" />
                  <span class="attachments__info"
                    ><span class="attachments__name">{{ a.name }}</span
                    ><span class="attachments__meta">{{ a.mime || '文件' }}</span></span
                  >
                  <a
                    class="btn btn--sm btn--ghost"
                    :href="assetUrl(a.path)"
                    target="_blank"
                    rel="noopener noreferrer"
                    >下载</a
                  >
                </li>
              </ul>
            </section>
            <div v-if="article.tags?.length" class="article-end-tags">
              <AppIcon name="tag" :size="17" />
              <RouterLink
                v-for="tag in article.tags"
                :key="tag"
                :to="{ name: 'ArticleList', query: { tag } }"
                >{{ tag }}</RouterLink
              >
            </div>
            <div class="article__author">
              <div class="article__author-avatar">{{ (site.author_name || '作').slice(0, 1) }}</div>
              <div>
                <div class="article__author-name">
                  {{ article.author_name || site.author_name }}
                </div>
                <div class="article__author-bio">{{ site.author_bio }}</div>
              </div>
              <RouterLink class="btn btn--sm btn--ghost" :to="{ name: 'About' }"
                >关于作者</RouterLink
              >
            </div>
            <nav class="article-nav" aria-label="上一篇下一篇">
              <RouterLink
                v-if="neighbours.prev"
                class="article-nav__item"
                :to="{ name: 'ArticleDetail', params: { slug: neighbours.prev.slug } }"
              >
                <span class="article-nav__label">← 上一篇</span
                ><span class="article-nav__title">{{ neighbours.prev.title }}</span>
              </RouterLink>
              <span v-else class="article-nav__item article-nav__item--empty">已经是最早一篇</span>
              <RouterLink
                v-if="neighbours.next"
                class="article-nav__item article-nav__item--next"
                :to="{ name: 'ArticleDetail', params: { slug: neighbours.next.slug } }"
              >
                <span class="article-nav__label">下一篇 →</span
                ><span class="article-nav__title">{{ neighbours.next.title }}</span>
              </RouterLink>
              <span v-else class="article-nav__item article-nav__item--empty">已经是最新一篇</span>
            </nav>
            <section v-if="related.length" class="article-related" aria-label="相关文章">
              <h2>相关阅读</h2>
              <RouterLink
                v-for="r in related"
                :key="r.id"
                :to="{ name: 'ArticleDetail', params: { slug: r.slug } }"
                >{{ r.title }}<AppIcon name="arrow" :size="16"
              /></RouterLink>
            </section>
            <div ref="commentsRoot" id="article-comments" class="article-comments-anchor">
              <CommentSection
                :key="slug"
                :slug="slug"
                :enabled="article.allow_comments !== false"
                @loaded="commentsTotal = $event"
              />
            </div>
          </article>
          <aside v-if="tocVisible" class="article-reading-sidebar">
            <ArticleToc :items="toc" :active="activeToc" @select="scrollTo" />
          </aside>
        </div>
        <div
          class="article-reading-progress"
          :style="{ width: progress + '%' }"
          aria-hidden="true"
        ></div>
        <nav class="article-reader-tools" aria-label="文章阅读工具">
          <span class="article-progress-label" aria-label="正文阅读进度">{{ progress }}%</span>
          <button
            :aria-label="compact ? '打开文章目录' : tocVisible ? '收起文章目录' : '展开文章目录'"
            :aria-expanded="compact ? tocDrawerOpen : tocVisible"
            @click="toggleToc"
          >
            <AppIcon name="menu" :size="25" />
          </button>
          <button aria-label="文章阅读设置" @click="settingsOpen = true">
            <AppIcon name="cog" :size="25" />
          </button>
        </nav>
      </template>
    </PageState>
    <a-drawer
      v-model:open="tocDrawerOpen"
      title="文章目录"
      width="min(340px, 88vw)"
      class="article-toc-drawer"
    >
      <div class="article-reader article-reader--drawer" :data-reading-theme="theme">
        <ArticleToc :items="toc" :active="activeToc" @select="scrollTo" />
      </div>
    </a-drawer>
    <a-drawer v-model:open="settingsOpen" title="文章阅读设置" :width="320">
      <div class="article-reader-settings">
        <fieldset>
          <legend>文章配色</legend>
          <div class="article-theme-switch">
            <button
              v-for="t in themes"
              :key="t.id"
              :data-theme-option="t.id"
              :aria-pressed="theme === t.id"
              @click="theme = t.id"
            >
              {{ t.label }}
            </button>
          </div>
        </fieldset>
        <label
          >正文字号
          <select v-model.number="fontSize" aria-label="正文字号">
            <option :value="16">小 · 16px</option>
            <option :value="18">标准 · 18px</option>
            <option :value="20">大 · 20px</option>
          </select></label
        >
        <label><input v-model="petals" type="checkbox" />显示飘落花瓣</label>
        <button class="btn" @click="toggleTheme">
          <AppIcon :name="isDark ? 'sun' : 'moon'" />{{ isDark ? '切换浅色' : '切换深色' }}
        </button>
      </div>
    </a-drawer>
  </div>
</template>

<style src="../../assets/article-reading.css"></style>
