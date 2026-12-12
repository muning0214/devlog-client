<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { fetchStatistics } from '@/api/community'
import { assetUrl } from '@/api/request'
import { formatCount } from '@/utils/format'
import { resolvedAboutMarkdown } from '@/utils/siteContent'
import MarkdownView from '@/components/MarkdownView.vue'
import AppIcon from '@/components/AppIcon.vue'
import BrandMark from '@/components/BrandMark.vue'

const { site } = useSiteSettings()
const stats = ref(null)
const statsError = ref(false)
const avatarFailed = ref(false)
const markdown = computed(() => resolvedAboutMarkdown(site.value.about_md))
const github = computed(() => {
  try {
    const url = new URL(site.value.github)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
})
const email = computed(() =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(site.value.email || '') ? site.value.email : '',
)
let mounted = true
const loadStatistics = async () => {
  statsError.value = false
  try {
    const value = await fetchStatistics()
    if (mounted) stats.value = value
  } catch {
    if (mounted) statsError.value = true
  }
}
onMounted(loadStatistics)
onUnmounted(() => {
  mounted = false
})
</script>

<template>
  <div class="about-page">
    <section class="about-profile" aria-label="作者介绍">
      <div class="about-profile__art" aria-hidden="true"><span></span><i></i></div>
      <div class="about-profile__avatar">
        <img
          v-if="site.avatar_path && !avatarFailed"
          :src="assetUrl(site.avatar_path)"
          alt="作者头像"
          referrerpolicy="no-referrer"
          @error="avatarFailed = true"
        />
        <BrandMark v-else :size="74" label="作者默认头像" />
      </div>
      <span class="about-profile__hello">你好，很高兴在这里遇见你</span>
      <h2>{{ site.author_name }}</h2>
      <p>{{ site.author_bio }}</p>
      <div v-if="github || email" class="about-profile__contact">
        <a v-if="github" :href="github" target="_blank" rel="noopener noreferrer"
          ><AppIcon name="code" :size="17" />GitHub<AppIcon name="arrow" :size="14"
        /></a>
        <a v-if="email" :href="'mailto:' + email"
          ><AppIcon name="chat" :size="17" />写封邮件<AppIcon name="arrow" :size="14"
        /></a>
      </div>
      <RouterLink class="about-profile__read" :to="{ name: 'ArticleList' }"
        >从文章里认识我<AppIcon name="arrow" :size="18"
      /></RouterLink>
    </section>
    <div class="about-page__main">
      <section class="about-story">
        <div class="about-story__heading">
          <span aria-hidden="true">✦</span>
          <h2>关于这个小站</h2>
        </div>
        <MarkdownView :markdown="markdown" />
        <p class="about-story__thanks"><AppIcon name="heart" :size="18" />感谢你，读到这里。</p>
      </section>
      <section class="about-statistics" aria-label="小站记录">
        <header>
          <h2>在这里，慢慢积累</h2>
          <span>来自已发布的记录</span>
        </header>
        <div class="about-statistics__grid">
          <RouterLink :to="{ name: 'ArticleList' }"
            ><AppIcon name="book" :size="22" /><strong>{{ stats?.articles ?? '—' }}</strong
            ><span>篇文章</span></RouterLink
          >
          <RouterLink :to="{ name: 'Categories' }"
            ><AppIcon name="grid" :size="22" /><strong>{{ stats?.categories ?? '—' }}</strong
            ><span>个分类</span></RouterLink
          >
          <div>
            <AppIcon name="eye" :size="22" /><strong>{{
              stats ? formatCount(stats.views) : '—'
            }}</strong
            ><span>次阅读</span>
          </div>
        </div>
        <button v-if="statsError" class="about-statistics__retry" @click="loadStatistics">
          统计暂时不可用，点击重试
        </button>
      </section>
      <nav class="about-next" aria-label="继续探索">
        <RouterLink :to="{ name: 'Archives' }"
          ><span><AppIcon name="clock" :size="23" /><strong>翻翻过去的记录</strong></span
          ><AppIcon name="arrow" :size="20"
        /></RouterLink>
        <RouterLink :to="{ name: 'Home' }"
          ><span><AppIcon name="home" :size="23" /><strong>回到博客首页</strong></span
          ><AppIcon name="arrow" :size="20"
        /></RouterLink>
      </nav>
    </div>
  </div>
</template>

<style src="../../assets/about-page.css"></style>
