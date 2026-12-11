<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { useUserStore } from '@/store/user'
import { useTheme } from '@/composables/useTheme'
import { usePortalPreferences } from '@/composables/usePortalPreferences'
import { assetUrl } from '@/api/request'
import { appUrl } from '@/utils/paths'
import { formatPortalClock, lunarDate } from '@/utils/portalClock'
import AppIcon from '@/components/AppIcon.vue'
import PortalPetals from '@/components/PortalPetals.vue'

const { site } = useSiteSettings()
const store = useUserStore()
const router = useRouter()
const { isDark, toggleTheme } = useTheme()
const { petals, background: wallpaper, shade } = usePortalPreferences()
const now = ref(new Date())
const keyword = ref('')
const menuOpen = ref(false)
const moreOpen = ref(false)
const settingsOpen = ref(false)
const fullscreen = ref(false)
const wallpapers = {
  steam: 'images/shinobu-wallpaper.webp',
  illustration: 'images/portal-dusk.webp',
  landscape: 'images/landscape.webp',
}
let timer
useDocumentTitle(computed(() => site.value.site_name + ' · 首页'))
const background = computed(
  () => assetUrl(site.value.hero_image) || appUrl(wallpapers[wallpaper.value] || wallpapers.steam),
)
const clock = computed(() => formatPortalClock(now.value))
const lunar = computed(() => lunarDate(now.value))
const links = [
  { name: 'Home', label: '首页', emoji: '🏡' },
  { name: 'Categories', label: '分类', emoji: '🌈' },
  { name: 'Moments', label: '随笔', emoji: '🏖️' },
  { name: 'Archives', label: '记录', emoji: '📒' },
  { name: 'Links', label: '友链', emoji: '🔗' },
  { name: 'About', label: '关于', emoji: '💌' },
]
const discoveries = [
  { name: 'Home', label: '文章首页', description: '阅读最近的文字', emoji: '📖' },
  { name: 'Categories', label: '文章分类', description: '按话题慢慢探索', emoji: '🌈' },
  { name: 'Tags', label: '标签漫游', description: '寻找共同的兴趣', emoji: '🏷️' },
  { name: 'Archives', label: '时间归档', description: '沿着时间回望', emoji: '📒' },
  { name: 'Moments', label: '生活随笔', description: '收集日常的片刻', emoji: '🏖️' },
  { name: 'Links', label: '友链花园', description: '去朋友那里看看', emoji: '🔗' },
]
function search() {
  router.push({
    name: 'ArticleList',
    query: keyword.value.trim() ? { q: keyword.value.trim() } : {},
  })
}
function closePanels(event) {
  if (!event || event.key === 'Escape') {
    menuOpen.value = false
    moreOpen.value = false
  }
}
function openSettings() {
  settingsOpen.value = true
  moreOpen.value = false
}
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    /* Some mobile browsers do not offer fullscreen. */
  }
}
function syncFullscreen() {
  fullscreen.value = Boolean(document.fullscreenElement)
}
onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
  document.addEventListener('keydown', closePanels)
  document.addEventListener('fullscreenchange', syncFullscreen)
})
onUnmounted(() => {
  window.clearInterval(timer)
  document.removeEventListener('keydown', closePanels)
  document.removeEventListener('fullscreenchange', syncFullscreen)
})
</script>

<template>
  <div
    class="portal"
    :class="{ 'portal--shinobu': !site.hero_image && wallpaper === 'steam' }"
    :style="{
      '--portal-image': 'url(' + JSON.stringify(background) + ')',
      '--portal-shade': shade / 100,
    }"
  >
    <a class="skip-link" href="#portal-main">跳到正文</a>
    <PortalPetals :enabled="petals" />
    <header class="portal-header">
      <RouterLink :to="{ name: 'Portal' }" class="portal-brand" aria-label="博客首页">
        <span class="portal-mark"><AppIcon name="book" :size="28" /></span>
        <span>{{ site.site_name }}<small>记录生活 · 收藏热爱</small></span>
      </RouterLink>
      <nav
        id="portal-navigation"
        class="portal-nav"
        :class="{ 'is-open': menuOpen }"
        aria-label="首页导航"
      >
        <RouterLink v-for="link in links" :key="link.name" :to="{ name: link.name }">
          <span aria-hidden="true">{{ link.emoji }}</span
          >{{ link.label }}
        </RouterLink>
      </nav>
      <div class="portal-header-actions">
        <RouterLink :to="store.state.user ? '/admin/account' : '/login'" class="portal-account">
          {{ store.state.user ? '我的' : '登录' }}
        </RouterLink>
        <button
          class="portal-menu"
          :aria-expanded="menuOpen"
          aria-controls="portal-navigation"
          aria-label="展开首页导航"
          @click="menuOpen = !menuOpen"
        >
          <AppIcon :name="menuOpen ? 'close' : 'menu'" />
        </button>
      </div>
    </header>
    <main id="portal-main" tabindex="-1">
      <h1 class="sr-only">{{ site.site_name }} · {{ site.hero_title }}</h1>
      <div class="portal-clock">
        <div class="portal-time">
          <time :datetime="now.toISOString()" aria-label="本地时间">{{ clock.time }}</time
          ><span class="portal-period">{{ clock.period }}</span>
        </div>
        <p class="portal-lunar">{{ lunar }}</p>
        <p class="portal-date">{{ clock.date }}</p>
      </div>
      <form class="portal-search" role="search" @submit.prevent="search">
        <span class="search-emblem" aria-hidden="true"><AppIcon name="book" :size="21" /></span>
        <input
          v-model="keyword"
          type="search"
          maxlength="100"
          aria-label="搜索站内文章"
          placeholder="搜点什么吧"
          enterkeyhint="search"
        />
        <button type="submit" aria-label="搜索站内文章">
          <AppIcon name="search" :size="22" />
        </button>
      </form>
    </main>
    <div class="portal-dock-wrap">
      <nav v-if="moreOpen" id="portal-discoveries" class="portal-discoveries" aria-label="更多探索">
        <div class="discovery-heading">
          <strong>发现更多</strong
          ><button aria-label="关闭更多探索" @click="moreOpen = false">
            <AppIcon name="close" :size="17" />
          </button>
        </div>
        <RouterLink v-for="link in discoveries" :key="link.name" :to="{ name: link.name }">
          <span aria-hidden="true">{{ link.emoji }}</span
          ><span
            ><strong>{{ link.label }}</strong
            ><small>{{ link.description }}</small></span
          >
        </RouterLink>
      </nav>
      <nav class="portal-shortcuts" aria-label="快捷入口">
        <a
          href="https://github.com/muning0214/devlog-client"
          target="_blank"
          rel="noopener noreferrer"
          ><span class="dock-icon dock-code"><AppIcon name="code" :size="30" /></span
          ><span>GitHub 仓库</span></a
        >
        <RouterLink :to="{ name: 'Home' }" aria-label="开始阅读"
          ><span class="dock-icon dock-blog"><AppIcon name="book" :size="29" /></span
          ><span>阅读博客</span></RouterLink
        >
        <button
          :aria-expanded="moreOpen"
          aria-controls="portal-discoveries"
          @click="moreOpen = !moreOpen"
        >
          <span class="dock-icon"><AppIcon name="grid" :size="37" /></span><span>更多</span>
        </button>
      </nav>
    </div>
    <aside class="portal-tools" aria-label="首页工具">
      <RouterLink :to="{ name: 'Home' }" aria-label="进入文章首页"
        ><AppIcon name="home" :size="26"
      /></RouterLink>
      <button aria-label="打开首页设置" @click="openSettings">
        <AppIcon name="cog" :size="26" />
      </button>
    </aside>
    <footer class="portal-footer">
      <span>{{ site.site_name }} · {{ site.author_name }}</span>
      <a
        v-if="site.icp"
        href="https://beian.miit.gov.cn/"
        target="_blank"
        rel="noopener noreferrer"
        >{{ site.icp }}</a
      >
      <span v-else>{{ site.footer_text || site.tagline }}</span>
    </footer>
    <a-drawer v-model:open="settingsOpen" title="首页设置" :width="320">
      <div class="portal-settings">
        <p>设置保存在当前浏览器，下次访问会继续使用。</p>
        <label class="setting-row"
          >飘落花瓣 <input v-model="petals" type="checkbox" aria-label="显示飘落花瓣"
        /></label>
        <label
          >背景风格<select
            v-model="wallpaper"
            aria-label="背景风格"
            :disabled="Boolean(site.hero_image)"
          >
            <option value="steam">蝴蝶忍 · 紫蝶</option>
            <option value="illustration">黄昏插画</option>
            <option value="landscape">山水手记</option>
          </select></label
        >
        <small v-if="site.hero_image">正在使用后台设置的自定义首屏图片。</small>
        <a
          v-else-if="wallpaper === 'steam'"
          href="https://steamcommunity.com/sharedfiles/filedetails/?id=3528191595"
          target="_blank"
          rel="noopener noreferrer"
          >壁纸来源：Steam 创意工坊 · 蝴蝶忍 ↗</a
        >
        <label
          >背景遮罩 <span>{{ shade }}%</span
          ><input v-model.number="shade" type="range" min="15" max="65" aria-label="背景遮罩"
        /></label>
        <button class="btn" @click="toggleTheme">
          {{ isDark ? '切换浅色主题' : '切换深色主题' }}
        </button>
        <button class="btn" @click="toggleFullscreen">
          {{ fullscreen ? '退出全屏' : '进入全屏' }}
        </button>
        <small>系统启用“减少动态效果”时，将自动隐藏花瓣。</small>
        <a href="https://gitee.com/littledokey/poetize" target="_blank" rel="noopener noreferrer"
          >设计参考：POETIZE 开源项目 ↗</a
        >
      </div>
    </a-drawer>
  </div>
</template>

<style scoped src="../assets/portal.css"></style>
