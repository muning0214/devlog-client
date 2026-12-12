<script setup>
import { computed, onMounted, ref } from 'vue'
import { fetchPublishedArticles } from '@/api/article'
import { fetchStatistics } from '@/api/community'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { formatDateShort } from '@/utils/format'
import AppIcon from './AppIcon.vue'

defineEmits(['search'])
const { site } = useSiteSettings()
const statistics = ref(null)
const articles = ref([])
const loading = ref(true)
const year = new Date().getFullYear()
const numberFormat = new Intl.NumberFormat('zh-CN')
const exploreLinks = [
  { name: 'Home', label: '阅读首页', icon: 'home' },
  { name: 'ArticleList', label: '全部文章', icon: 'book' },
  { name: 'Categories', label: '分类手记', icon: 'grid' },
  { name: 'Tags', label: '标签漫游', icon: 'tag' },
  { name: 'Archives', label: '时光归档', icon: 'clock' },
  { name: 'Moments', label: '生活碎片', icon: 'leaf' },
  { name: 'Links', label: '友链花园', icon: 'link' },
]
const metrics = computed(() =>
  [
    { key: 'articles', label: '篇文字，慢慢写下', icon: 'book', route: 'ArticleList' },
    { key: 'categories', label: '个话题，值得探索', icon: 'grid', route: 'Categories' },
    { key: 'views', label: '次阅读，感谢相遇', icon: 'eye' },
  ].map((item) => {
    const value = statistics.value?.[item.key]
    return {
      ...item,
      value:
        value !== null && value !== undefined && Number.isFinite(Number(value))
          ? numberFormat.format(Number(value))
          : '—',
    }
  }),
)
const github = computed(() => {
  try {
    const url = new URL(site.value.github)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
})
const email = computed(() => {
  const value = String(site.value.email || '').trim()
  return /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(value) ? value : ''
})
function goTop() {
  window.scrollTo({
    top: 0,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
}
onMounted(async () => {
  const results = await Promise.allSettled([
    fetchStatistics(),
    fetchPublishedArticles({ pageSize: 3 }),
  ])
  if (results[0].status === 'fulfilled') statistics.value = results[0].value
  if (results[1].status === 'fulfilled') articles.value = results[1].value.rows.slice(0, 3)
  loading.value = false
})
</script>

<template>
  <footer class="journal-footer story-footer" aria-label="站点页脚">
    <div class="story-footer__inner">
      <div class="story-footer__greeting">
        <div>
          <span class="story-footer__eyebrow"
            ><AppIcon name="heart" :size="14" />写下热爱，留住日常</span
          >
          <h2>{{ site.footer_text || '保持热爱，奔赴山海。' }}</h2>
          <p>读到这里，辛苦啦。愿你带着一点收获，继续自己的故事。</p>
        </div>
        <RouterLink :to="{ name: 'ArticleList' }" class="story-footer__read-on">
          再发现一篇好文<AppIcon name="arrow" :size="18" />
        </RouterLink>
      </div>

      <div class="story-footer__columns">
        <section class="story-footer__about" aria-label="关于本站">
          <RouterLink :to="{ name: 'Home' }" class="story-footer__brand">
            <span class="story-footer__mark"><AppIcon name="book" :size="26" /></span>
            <span
              >{{ site.site_name }}<small>{{ site.tagline }}</small></span
            >
          </RouterLink>
          <p>{{ site.author_bio }}</p>
          <div class="story-footer__social">
            <RouterLink :to="{ name: 'About' }"
              ><AppIcon name="user" :size="15" />认识 {{ site.author_name }}</RouterLink
            >
            <a v-if="github" :href="github" target="_blank" rel="noopener noreferrer"
              ><AppIcon name="code" :size="16" />GitHub ↗</a
            >
            <a v-if="email" :href="`mailto:${encodeURIComponent(email)}`"
              ><AppIcon name="chat" :size="15" />写封邮件</a
            >
          </div>
        </section>

        <nav class="story-footer__explore" aria-label="页脚探索导航">
          <h3>逛逛小站<span>EXPLORE</span></h3>
          <div class="story-footer__links">
            <RouterLink v-for="link in exploreLinks" :key="link.name" :to="{ name: link.name }">
              <AppIcon :name="link.icon" :size="16" />{{ link.label }}
            </RouterLink>
            <button type="button" @click="$emit('search')">
              <AppIcon name="search" :size="16" />站内搜索
            </button>
          </div>
        </nav>

        <section
          class="story-footer__reading"
          aria-labelledby="footer-reading-title"
          :aria-busy="loading"
        >
          <h3 id="footer-reading-title">继续阅读<span>ONE MORE STORY</span></h3>
          <ol v-if="articles.length" class="story-footer__articles">
            <li v-for="(article, index) in articles" :key="article.id">
              <RouterLink :to="{ name: 'ArticleDetail', params: { slug: article.slug } }">
                <span class="story-footer__number" aria-hidden="true">0{{ index + 1 }}</span>
                <span class="story-footer__article-copy"
                  ><span>{{ article.title }}</span
                  ><time :datetime="article.published_at || article.created_at">{{
                    formatDateShort(article.published_at || article.created_at)
                  }}</time></span
                >
                <AppIcon name="arrow" :size="15" />
              </RouterLink>
            </li>
          </ol>
          <div v-else-if="loading" class="story-footer__loading" role="status">
            正在翻找下一篇故事…
          </div>
          <div v-else class="story-footer__empty">
            <p>还有许多值得记录的日常，新的文字正在路上。</p>
            <RouterLink :to="{ name: 'ArticleList' }"
              >去文章里逛逛<AppIcon name="arrow" :size="15"
            /></RouterLink>
          </div>
        </section>
      </div>

      <div class="story-footer__footprints" aria-label="小站足迹">
        <span class="story-footer__footprints-label"
          ><AppIcon name="leaf" :size="19" />文字在积累，故事在继续</span
        >
        <dl class="story-footer__metrics">
          <div v-for="metric in metrics" :key="metric.key">
            <dt>{{ metric.label }}</dt>
            <dd>
              <AppIcon :name="metric.icon" :size="17" /><RouterLink
                v-if="metric.route"
                :to="{ name: metric.route }"
                >{{ metric.value }}</RouterLink
              ><span v-else>{{ metric.value }}</span>
            </dd>
          </div>
        </dl>
      </div>

      <div class="story-footer__bottom">
        <div>
          <span>© {{ year }} {{ site.site_name }} · {{ site.author_name }}</span
          ><a
            v-if="site.icp"
            href="https://beian.miit.gov.cn/"
            target="_blank"
            rel="noopener noreferrer"
            >{{ site.icp }}</a
          >
        </div>
        <button type="button" @click="goTop">
          回到顶部 · 下次见<AppIcon name="arrow" :size="15" />
        </button>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.story-footer {
  position: relative;
  margin-top: 64px;
  padding: 0 64px;
  border-top: 1px solid var(--border);
  background: linear-gradient(
    125deg,
    color-mix(in srgb, var(--accent-soft) 36%, var(--bg-soft)),
    var(--bg-elev) 70%
  );
  color: var(--text);
  text-align: left;
}
.story-footer__inner {
  max-width: 1440px;
  margin: 0 auto;
}
.story-footer__greeting {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  padding: 42px 0 32px;
  border-bottom: 1px dashed var(--border-strong);
}
.story-footer__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--accent-text);
  font-size: 11px;
  letter-spacing: 2px;
}
.story-footer__greeting h2 {
  margin: 12px 0 10px;
  font-size: clamp(22px, 2.3vw, 30px);
  font-weight: 600;
  letter-spacing: 2px;
  line-height: 1.6;
}
.story-footer__greeting p {
  margin: 0;
  color: var(--text-soft);
  font-size: 13px;
  line-height: 1.9;
}
.story-footer__read-on {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 16px;
  padding: 13px 19px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: var(--bg-elev);
  color: var(--text);
  font-size: 13px;
  transition:
    border-color 0.2s,
    color 0.2s;
}
.story-footer__read-on:hover {
  border-color: var(--accent);
  color: var(--accent-text);
}
.story-footer__columns {
  display: grid;
  grid-template-columns: 1.05fr 0.9fr 1.2fr;
  gap: clamp(32px, 4vw, 76px);
  padding: 34px 0;
}
.story-footer__columns > * {
  min-width: 0;
}
.story-footer__brand {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: var(--text);
  font-size: 25px;
  font-weight: 700;
  letter-spacing: -0.5px;
}
.story-footer__mark {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 15px;
  color: var(--accent-text);
  background: var(--accent-soft);
  transform: rotate(-5deg);
}
.story-footer__brand small {
  display: block;
  margin-top: 4px;
  color: var(--text-soft);
  font-size: 11px;
  font-weight: 400;
  letter-spacing: 1px;
}
.story-footer__about > p {
  max-width: 310px;
  margin: 18px 0;
  color: var(--text-soft);
  font-size: 13px;
  line-height: 2;
  overflow-wrap: anywhere;
}
.story-footer__social {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
}
.story-footer__social a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-soft);
  font-size: 12px;
}
.story-footer__social a:hover {
  color: var(--accent-text);
}
.story-footer h3 {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 10px;
  margin: 2px 0 20px;
  font-size: 15px;
  font-weight: 600;
}
.story-footer h3 > span {
  color: var(--text-faint);
  font-size: 9px;
  font-weight: 400;
  letter-spacing: 1.5px;
}
.story-footer__links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 20px;
}
.story-footer__links a,
.story-footer__links button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text-soft);
  text-align: left;
  font-size: 13px;
  line-height: 1.6;
}
.story-footer__links svg {
  color: var(--accent-text);
  opacity: 0.8;
}
.story-footer__links a:hover,
.story-footer__links button:hover {
  color: var(--accent-text);
}
.story-footer__articles {
  list-style: none;
  margin: -6px 0 0;
  padding: 0;
}
.story-footer__articles li + li {
  border-top: 1px dashed var(--border);
}
.story-footer__articles a {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  color: var(--text);
}
.story-footer__number {
  align-self: flex-start;
  padding-top: 2px;
  color: var(--accent-text);
  font-size: 11px;
  letter-spacing: 1px;
  opacity: 0.75;
}
.story-footer__article-copy {
  flex: 1;
  min-width: 0;
}
.story-footer__article-copy > span {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  font-size: 13px;
  line-height: 1.8;
}
.story-footer__article-copy time {
  display: block;
  margin-top: 3px;
  color: var(--text-faint);
  font-size: 10px;
  line-height: 1.6;
}
.story-footer__articles a > svg {
  color: var(--text-faint);
}
.story-footer__articles a:hover,
.story-footer__articles a:hover > svg {
  color: var(--accent-text);
}
.story-footer__loading,
.story-footer__empty {
  color: var(--text-soft);
  font-size: 12px;
  line-height: 1.9;
}
.story-footer__empty p {
  margin: 0 0 12px;
}
.story-footer__empty a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--accent-text);
}
.story-footer__footprints {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 28px;
  padding: 22px 26px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: color-mix(in srgb, var(--bg-elev) 70%, transparent);
}
.story-footer__footprints-label {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text-soft);
  font-size: 13px;
}
.story-footer__footprints-label > svg {
  color: var(--accent-text);
}
.story-footer__metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 36px;
  margin: 0;
}
.story-footer__metrics > div {
  display: flex;
  flex-direction: column-reverse;
  gap: 5px;
}
.story-footer__metrics dt {
  color: var(--text-soft);
  font-size: 11px;
  font-weight: 400;
  line-height: 1.8;
}
.story-footer__metrics dd {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--text);
  font-size: 23px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  line-height: 1.4;
}
.story-footer__metrics dd > svg {
  color: var(--accent-text);
}
.story-footer__metrics a {
  color: inherit;
}
.story-footer__metrics a:hover {
  color: var(--accent-text);
}
.story-footer__bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 48px 24px 0;
  color: var(--text-soft);
  font-size: 11px;
  line-height: 1.8;
}
.story-footer__bottom > div {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
}
.story-footer__bottom a {
  color: inherit;
}
.story-footer__bottom a:hover {
  color: var(--accent-text);
}
.story-footer__bottom button {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text-soft);
  font-size: 11px;
}
.story-footer__bottom button > svg {
  transform: rotate(-90deg);
  color: var(--accent-text);
}
.story-footer__bottom button:hover {
  color: var(--accent-text);
}
@media (max-width: 1050px) {
  .story-footer {
    padding: 0 32px;
  }
  .story-footer__columns {
    grid-template-columns: 1fr 1fr;
    gap: 32px 44px;
  }
  .story-footer__reading {
    grid-column: 1 / -1;
  }
  .story-footer__articles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 24px;
  }
  .story-footer__articles li + li {
    border: 0;
  }
  .story-footer__footprints {
    align-items: flex-start;
    flex-direction: column;
    gap: 18px;
  }
  .story-footer__metrics {
    width: 100%;
    gap: 24px;
  }
}
@media (max-width: 600px) {
  .story-footer {
    margin-top: 40px;
    padding: 0 22px;
  }
  .story-footer__greeting {
    align-items: flex-start;
    flex-direction: column;
    gap: 20px;
    padding: 30px 0 26px;
  }
  .story-footer__greeting h2 {
    font-size: 23px;
    letter-spacing: 1px;
  }
  .story-footer__greeting p {
    font-size: 12px;
  }
  .story-footer__read-on {
    padding: 11px 15px;
    font-size: 12px;
  }
  .story-footer__columns {
    grid-template-columns: minmax(0, 1fr);
    gap: 30px;
    padding: 28px 0;
  }
  .story-footer__about > p {
    max-width: none;
    margin: 15px 0;
  }
  .story-footer__links {
    gap: 17px 24px;
  }
  .story-footer__links a,
  .story-footer__links button {
    min-height: 27px;
  }
  .story-footer__reading {
    grid-column: auto;
  }
  .story-footer__articles {
    display: block;
  }
  .story-footer__articles li + li {
    border-top: 1px dashed var(--border);
  }
  .story-footer__articles a {
    padding: 12px 38px 12px 0;
  }
  .story-footer__footprints {
    padding: 19px 15px;
    gap: 16px;
  }
  .story-footer__footprints-label {
    font-size: 12px;
  }
  .story-footer__metrics {
    gap: 12px;
  }
  .story-footer__metrics dd {
    gap: 5px;
    font-size: 21px;
  }
  .story-footer__metrics dd > svg {
    width: 14px;
    height: 14px;
  }
  .story-footer__metrics dt {
    max-width: 85px;
    font-size: 10px;
  }
  .story-footer__bottom {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
    padding: 22px 0 30px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .story-footer__read-on {
    transition: none;
  }
}
</style>
