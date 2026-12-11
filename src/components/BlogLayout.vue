<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useTheme } from '@/composables/useTheme'
import { useUserStore } from '@/store/user'
import { assetUrl } from '@/api/request'
import AppIcon from './AppIcon.vue'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import ArticleSearchForm from './ArticleSearchForm.vue'
import { appUrl } from '@/utils/paths'
import PortalPetals from './PortalPetals.vue'
import { usePortalPreferences } from '@/composables/usePortalPreferences'
import HomeSwitcher from './HomeSwitcher.vue'
import { useHeroTypewriter } from '@/composables/useHeroTypewriter'
const route = useRoute()
const { site } = useSiteSettings(),
  { isDark, toggleTheme } = useTheme(),
  store = useUserStore()
const menuOpen = ref(false),
  searchOpen = ref(false),
  scrolled = ref(false)
const settingsOpen = ref(false)
const { petals } = usePortalPreferences()
const nav = [
  { name: 'Archives', label: '归档', icon: 'clock', emoji: '📒' },
  { name: 'Moments', label: '动态', icon: 'leaf', emoji: '🏖️' },
  { name: 'Links', label: '友链', icon: 'link', emoji: '🔗' },
  { name: 'About', label: '关于', icon: 'user', emoji: '💌' },
]
const isHome = computed(() => route.name === 'Home')
const isArticle = computed(() => route.name === 'ArticleDetail')
const isCollection = computed(() => !isHome.value && !isArticle.value)
const pageArt = {
  ArticleList: 'images/portal-dusk.webp',
  Categories: 'images/reading-sea.webp',
  Tags: 'images/portal-dusk.webp',
  Archives: 'images/portal-dusk.webp',
  Moments: 'images/reading-sea.webp',
  Links: 'images/reading-sea.webp',
  About: 'images/portal-dusk.webp',
}
const pageIcons = {
  ArticleList: 'book',
  Categories: 'grid',
  Tags: 'tag',
  Archives: 'clock',
  Moments: 'leaf',
  Links: 'link',
  About: 'user',
}
useDocumentTitle(computed(() => `${route.meta.title || '文章'} · ${site.value.site_name}`))
const title = computed(() =>
  isHome.value ? site.value.hero_title : route.meta.title || '字里行间',
)
const subtitle = computed(() =>
  isHome.value
    ? site.value.hero_subtitle
    : route.meta.description || '一字一句，都是时光留下的印记。',
)
const typedSubtitle = useHeroTypewriter(subtitle, isHome)
const hero = computed(
  () =>
    assetUrl(site.value.hero_image) ||
    appUrl(
      isHome.value ? 'images/reading-sea.webp' : pageArt[route.name] || 'images/portal-dusk.webp',
    ),
)
const onScroll = () => {
  scrolled.value = window.scrollY > 60
}
const goTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })
onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
})
watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false
    searchOpen.value = false
    settingsOpen.value = false
  },
  { immediate: true },
)
</script>
<template>
  <div
    class="journal-shell"
    :class="{
      'journal-shell--home': isHome,
      'journal-shell--article': isArticle,
      'journal-shell--collection': isCollection,
    }"
  >
    <a class="skip-link" href="#main-content">跳到正文</a>
    <PortalPetals :enabled="petals" class="reading-petals" />
    <header class="journal-header" :class="{ 'is-scrolled': scrolled }">
      <div class="journal-header-inner">
        <RouterLink to="/" class="journal-brand"
          ><span class="brand-symbol"><AppIcon name="book" :size="23" /></span
          ><span>{{ site.site_name }}<small>技术与生活的长期记录</small></span></RouterLink
        >
        <nav class="journal-nav" :class="{ 'is-open': menuOpen }" aria-label="主导航">
          <HomeSwitcher id-prefix="blog-home" @selected="menuOpen = false" />
          <RouterLink
            v-for="item in nav"
            :key="item.name"
            :to="{ name: item.name }"
            :class="{ 'is-active': route.name === item.name }"
            ><span class="reading-nav-emoji" aria-hidden="true">{{ item.emoji }}</span
            >{{ item.label }}</RouterLink
          >
        </nav>
        <div class="header-actions">
          <button class="header-icon" aria-label="搜索文章" @click="searchOpen = true">
            <AppIcon name="search" /></button
          ><button
            class="header-icon"
            :aria-label="isDark ? '切换浅色' : '切换深色'"
            @click="toggleTheme"
          >
            <AppIcon :name="isDark ? 'sun' : 'moon'" /></button
          ><RouterLink class="header-login" :to="store.state.user ? '/admin/account' : '/login'"
            ><AppIcon name="user" :size="15" />{{
              store.state.user ? store.state.user.nickname : '登录'
            }}</RouterLink
          ><button
            class="header-icon mobile-toggle"
            :aria-expanded="menuOpen"
            aria-label="展开导航"
            @click="menuOpen = !menuOpen"
          >
            <AppIcon :name="menuOpen ? 'close' : 'menu'" />
          </button>
        </div>
      </div>
    </header>
    <section
      v-if="!isArticle"
      class="journal-hero"
      :class="{ 'journal-hero--small': !isHome, 'collection-hero': isCollection }"
      :style="{
        backgroundImage: `linear-gradient(180deg,rgba(12,48,49,.28),rgba(12,48,49,.12)),url(${JSON.stringify(hero)})`,
      }"
    >
      <div class="hero-copy">
        <span v-if="isCollection" class="collection-hero-icon" aria-hidden="true"
          ><AppIcon :name="pageIcons[route.name]" :size="25"
        /></span>
        <h1>{{ title }}</h1>
        <p v-if="isHome" class="reading-typewriter">
          <span class="reading-subtitle-sr">{{ subtitle }}</span>
          <span aria-hidden="true">{{ typedSubtitle }}<i class="typing-cursor">|</i></span>
        </p>
        <p v-else>{{ subtitle }}</p>
        <a v-if="isHome" href="#main-content" class="hero-scroll" aria-label="开始阅读"
          ><span class="hero-scroll-icon" aria-hidden="true"
            ><svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.8"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="m5 9 7 7 7-7" /></svg></span
        ></a>
      </div>
      <div class="hero-wave" aria-hidden="true">
        <div class="wave-back"></div>
        <div class="wave-front"></div>
      </div>
    </section>
    <main id="main-content" tabindex="-1"><RouterView /></main>
    <footer class="journal-footer">
      <AppIcon name="leaf" :size="26" />
      <p>{{ site.footer_text || '保持热爱，奔赴山海。' }}</p>
      <div>
        © {{ new Date().getFullYear() }} {{ site.site_name }} · {{ site.author_name }}
        <a
          v-if="site.icp"
          href="https://beian.miit.gov.cn/"
          target="_blank"
          rel="noopener noreferrer"
          >{{ site.icp }}</a
        >
      </div>
    </footer>
    <button v-if="scrolled" class="back-top" aria-label="回到顶部" @click="goTop">↑</button>
    <nav v-if="!isArticle" class="reading-tools" aria-label="阅读工具">
      <RouterLink :to="{ name: 'Portal' }" aria-label="返回起始页"
        ><AppIcon name="home" :size="24"
      /></RouterLink>
      <button aria-label="打开阅读设置" @click="settingsOpen = true">
        <AppIcon name="cog" :size="24" />
      </button>
    </nav>
    <a-drawer v-model:open="settingsOpen" title="阅读设置" :width="320">
      <div class="reading-settings">
        <label><input v-model="petals" type="checkbox" />显示飘落花瓣</label>
        <button class="btn" @click="toggleTheme">
          <AppIcon :name="isDark ? 'sun' : 'moon'" />{{ isDark ? '切换浅色' : '切换深色' }}
        </button>
      </div>
    </a-drawer>
    <a-modal v-model:open="searchOpen" title="搜索文章" :footer="null" destroy-on-close>
      <ArticleSearchForm autofocus label="搜索关键词" @submitted="searchOpen = false" />
    </a-modal>
  </div>
</template>

<style scoped>
.journal-header {
  position: relative;
  color: var(--text);
  background: var(--bg-elev);
  border-color: var(--border);
}
.journal-header.is-scrolled {
  position: sticky;
  top: 0;
}
.journal-brand {
  letter-spacing: -0.5px;
}
.journal-brand small {
  font-size: 10px;
  letter-spacing: 1px;
  margin-top: 2px;
  color: var(--text-soft);
}
.brand-symbol {
  background: var(--accent);
  border: 0;
  color: var(--bg-elev);
  border-radius: 12px;
}
.header-login {
  border-color: var(--border-strong);
}
.journal-hero {
  height: 390px;
  margin: 24px auto 0;
  max-width: 1248px;
  border-radius: 24px;
  overflow: hidden;
}
.journal-hero--small {
  height: 210px;
}
.hero-copy {
  padding: 32px 24px;
}
.hero-copy h1 {
  font-family: 'Noto Serif SC', 'Songti SC', serif;
  font-size: clamp(28px, 4vw, 48px);
  letter-spacing: 2px;
  font-weight: 600;
}
.hero-copy p {
  line-height: 1.8;
  letter-spacing: 1px;
}
.hero-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-top: 28px;
}
.hero-actions a {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 11px 22px;
  border-radius: 8px;
  font-size: 14px;
  text-shadow: none;
}
.hero-primary {
  background: #faf9f5;
  color: #183c36;
}
.hero-secondary {
  border: 1px solid #ffffff80;
  color: white;
  background: #143b3433;
}
.hero-scroll,
.hero-wave {
  display: none;
}
@media (max-width: 1280px) {
  .journal-hero {
    margin: 20px 20px 0;
  }
}
@media (max-width: 640px) {
  .journal-hero {
    height: 330px;
    margin: 12px 12px 0;
    border-radius: 16px;
  }
  .journal-hero--small {
    height: 180px;
  }
  .hero-eyebrow {
    letter-spacing: 3px;
  }
  .hero-copy p {
    font-size: 13px;
  }
  .journal-brand small {
    font-size: 9px;
  }
}
</style>

<style src="../assets/reading-home.css"></style>
<style src="../assets/collection-shell.css"></style>
