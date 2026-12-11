<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useDocumentTitle } from '@/composables/useDocumentTitle'
import { useUserStore } from '@/store/user'
import { assetUrl } from '@/api/request'
import { appUrl } from '@/utils/paths'
import AppIcon from '@/components/AppIcon.vue'

const { site } = useSiteSettings()
const store = useUserStore()
const router = useRouter()
const now = ref(new Date())
const keyword = ref('')
const menuOpen = ref(false)
let timer
useDocumentTitle(computed(() => `${site.value.site_name} · ${site.value.tagline}`))
const background = computed(
  () => assetUrl(site.value.hero_image) || appUrl('images/landscape.webp'),
)
const clock = computed(() =>
  new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now.value),
)
const date = computed(() =>
  new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(now.value),
)
const lunar = computed(() => {
  try {
    return new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' }).format(
      now.value,
    )
  } catch {
    return ''
  }
})
const greeting = computed(() => {
  const hour = now.value.getHours()
  return hour < 6
    ? '夜深了，愿文字陪你片刻'
    : hour < 12
      ? '早上好，新的故事正在开始'
      : hour < 18
        ? '下午好，停下来读一会儿吧'
        : '晚上好，留一点时间给自己'
})
const links = [
  { name: 'Home', label: '阅读', icon: 'book' },
  { name: 'Categories', label: '分类', icon: 'grid' },
  { name: 'Archives', label: '归档', icon: 'clock' },
  { name: 'Moments', label: '动态', icon: 'leaf' },
  { name: 'About', label: '关于', icon: 'user' },
]
const shortcuts = [
  { name: 'Home', label: '开始阅读', description: '翻开最近的记录', icon: 'book' },
  { name: 'Categories', label: '按分类探索', description: '找到感兴趣的话题', icon: 'grid' },
  { name: 'Moments', label: '生活碎片', description: '收藏日常的微光', icon: 'leaf' },
]
function search() {
  router.push({
    name: 'ArticleList',
    query: keyword.value.trim() ? { q: keyword.value.trim() } : {},
  })
}
onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
})
onUnmounted(() => window.clearInterval(timer))
</script>

<template>
  <div class="portal" :style="{ '--portal-image': `url(${JSON.stringify(background)})` }">
    <a class="skip-link" href="#portal-main">跳到正文</a>
    <header class="portal-header">
      <RouterLink :to="{ name: 'Portal' }" class="portal-brand" aria-label="博客首页">
        <span class="portal-mark"><AppIcon name="leaf" :size="24" /></span>
        <span>{{ site.site_name }}<small>技术 · 阅读 · 生活</small></span>
      </RouterLink>
      <nav
        id="portal-navigation"
        class="portal-nav"
        :class="{ 'is-open': menuOpen }"
        aria-label="首页导航"
      >
        <RouterLink v-for="link in links" :key="link.name" :to="{ name: link.name }">
          <AppIcon :name="link.icon" :size="16" />{{ link.label }}
        </RouterLink>
      </nav>
      <div class="portal-header-actions">
        <RouterLink :to="store.state.user ? '/admin/account' : '/login'" class="portal-account">
          <AppIcon name="user" :size="16" />{{ store.state.user ? '我的空间' : '登录' }}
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

    <main id="portal-main" class="portal-main" tabindex="-1">
      <p class="portal-eyebrow">A MOMENT TO YOURSELF</p>
      <div class="portal-time">
        <time :datetime="now.toISOString()" aria-label="本地时间">{{ clock }}</time
        ><span>LOCAL TIME</span>
      </div>
      <p class="portal-date">
        {{ date }}<span v-if="lunar">农历 {{ lunar }}</span>
      </p>
      <h1>{{ site.hero_title }}</h1>
      <p class="portal-subtitle">{{ site.hero_subtitle }}</p>
      <form class="portal-search" role="search" @submit.prevent="search">
        <AppIcon name="search" :size="21" />
        <input
          v-model="keyword"
          type="search"
          maxlength="100"
          aria-label="搜索站内文章"
          placeholder="搜一篇文章，遇见一点灵感"
          enterkeyhint="search"
        />
        <button type="submit" aria-label="搜索站内文章">
          搜索 <AppIcon name="arrow" :size="17" />
        </button>
      </form>
      <p class="portal-greeting">{{ greeting }}</p>
      <nav class="portal-shortcuts" aria-label="快捷入口">
        <RouterLink v-for="link in shortcuts" :key="link.name" :to="{ name: link.name }">
          <span class="shortcut-icon"><AppIcon :name="link.icon" :size="21" /></span>
          <span
            ><strong>{{ link.label }}</strong
            ><small>{{ link.description }}</small></span
          >
          <AppIcon name="arrow" :size="16" class="shortcut-arrow" />
        </RouterLink>
      </nav>
    </main>
    <footer class="portal-footer">
      <span>© {{ now.getFullYear() }} {{ site.site_name }} · {{ site.author_name }}</span>
      <span>{{ site.footer_text || site.tagline }}</span>
      <a
        v-if="site.icp"
        href="https://beian.miit.gov.cn/"
        target="_blank"
        rel="noopener noreferrer"
        >{{ site.icp }}</a
      >
    </footer>
  </div>
</template>

<style scoped>
.portal {
  min-height: 100svh;
  display: flex;
  flex-direction: column;
  color: #fff;
  isolation: isolate;
  position: relative;
  background: #183c3d;
}
.portal::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -2;
  background: var(--portal-image) center / cover no-repeat;
}
.portal::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(180deg, #09272488 0%, #0b242653 35%, #082527a6 75%, #061e26d9 100%);
}
.portal a {
  color: inherit;
}
.portal-header {
  display: flex;
  align-items: center;
  gap: 32px;
  padding: 26px 4vw;
  position: relative;
  z-index: 2;
}
.portal-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.5px;
}
.portal-brand small {
  display: block;
  font-size: 9px;
  font-weight: 400;
  letter-spacing: 3px;
  margin-top: 3px;
  opacity: 0.8;
}
.portal-mark {
  width: 43px;
  height: 43px;
  display: grid;
  place-items: center;
  border: 1px solid #ffffff70;
  border-radius: 14px 4px 14px 4px;
}
.portal-nav {
  display: flex;
  align-items: center;
  gap: 28px;
  margin-left: auto;
}
.portal-nav a {
  display: flex;
  gap: 7px;
  align-items: center;
  font-size: 14px;
  padding: 10px 0;
  border-bottom: 1px solid transparent;
}
.portal-nav a:hover {
  border-color: #fff;
}
.portal-header-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}
.portal-account {
  padding: 9px 16px;
  border: 1px solid #ffffff66;
  border-radius: 24px;
  display: flex;
  gap: 7px;
  align-items: center;
  font-size: 13px;
}
.portal-menu {
  display: none;
  background: transparent;
  border: 1px solid #ffffff66;
  color: #fff;
  border-radius: 10px;
  width: 38px;
  height: 38px;
  align-items: center;
  justify-content: center;
}
.portal-main {
  width: min(840px, calc(100% - 40px));
  margin: auto;
  text-align: center;
  padding: 44px 0 56px;
}
.portal-eyebrow {
  font-size: 10px;
  letter-spacing: 5px;
  opacity: 0.85;
  margin: 0 0 14px;
}
.portal-time {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 14px;
}
.portal-time time {
  font-size: clamp(70px, 9vw, 112px);
  font-weight: 300;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -5px;
  text-shadow: 0 4px 24px #082e3e44;
}
.portal-time > span {
  font-size: 10px;
  letter-spacing: 2px;
}
.portal-date {
  font-size: 14px;
  letter-spacing: 2px;
  margin: 18px 0 30px;
}
.portal-date span {
  margin-left: 18px;
  color: #e0eae6;
  font-size: 12px;
}
.portal h1 {
  font-family: 'Noto Serif SC', 'Songti SC', serif;
  font-size: clamp(26px, 3vw, 38px);
  letter-spacing: 5px;
  font-weight: 500;
  margin: 0 0 12px;
}
.portal-subtitle {
  font-size: 13px;
  letter-spacing: 2px;
  line-height: 1.8;
  margin-bottom: 30px;
}
.portal-search {
  display: flex;
  align-items: center;
  gap: 15px;
  background: #fff;
  color: #21483e;
  padding: 7px 7px 7px 22px;
  border-radius: 15px;
  max-width: 650px;
  margin: auto;
  box-shadow: 0 16px 50px #062b2733;
}
.portal-search input {
  width: 100%;
  min-width: 0;
  background: none;
  border: 0;
  outline: none;
  font-size: 14px;
  color: #213f36;
  padding: 11px 0;
}
.portal-search input::placeholder {
  color: #75877d;
}
.portal-search button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: #245c4e;
  color: #fff;
  padding: 13px 20px;
  border: 0;
  border-radius: 10px;
  flex-shrink: 0;
}
.portal-search:focus-within {
  outline: 3px solid #a7dfc3;
  outline-offset: 4px;
}
.portal-search input:focus {
  outline: none;
}
.portal-greeting {
  font-size: 12px;
  letter-spacing: 1px;
  color: #ecf4ee;
  margin: 18px 0 40px;
}
.portal-shortcuts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.portal-shortcuts > a {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 16px;
  border: 1px solid #ffffff4d;
  background: #132f374a;
  backdrop-filter: blur(16px);
  border-radius: 14px;
  text-align: left;
  transition:
    background 0.2s,
    transform 0.2s;
}
.portal-shortcuts > a:hover {
  background: #ffffff29;
  transform: translateY(-3px);
}
.shortcut-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: #ffffff19;
  flex-shrink: 0;
}
.portal-shortcuts strong {
  display: block;
  font-size: 14px;
  font-weight: 500;
}
.portal-shortcuts small {
  display: block;
  font-size: 10px;
  margin-top: 5px;
  opacity: 0.8;
}
.shortcut-arrow {
  margin-left: auto;
}
.portal-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px;
  padding: 20px 4vw;
  font-size: 10px;
  letter-spacing: 1px;
  color: #dbe6e2;
  border-top: 1px solid #ffffff26;
}
@media (max-width: 760px) {
  .portal-header {
    padding: 20px;
    gap: 16px;
  }
  .portal-header-actions {
    margin-left: auto;
  }
  .portal-menu {
    display: inline-flex;
  }
  .portal-nav {
    display: none;
    position: absolute;
    top: 80px;
    right: 20px;
    left: 20px;
    padding: 12px 20px;
    border: 1px solid #ffffff40;
    border-radius: 14px;
    background: #153a37f5;
  }
  .portal-nav.is-open {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 24px;
  }
  .portal-main {
    padding: 36px 0;
  }
  .portal-date {
    line-height: 2;
    letter-spacing: 1px;
  }
  .portal-date span {
    display: block;
    margin-left: 0;
  }
  .portal-shortcuts {
    gap: 8px;
  }
  .portal-shortcuts > a {
    flex-direction: column;
    padding: 16px 8px;
    text-align: center;
    gap: 10px;
  }
  .shortcut-arrow {
    display: none;
  }
  .portal-shortcuts strong {
    font-size: 12px;
  }
  .portal-shortcuts small {
    font-size: 9px;
  }
  .portal h1 {
    letter-spacing: 2px;
  }
  .portal-subtitle {
    font-size: 12px;
    letter-spacing: 1px;
  }
  .portal-footer {
    justify-content: center;
    padding: 18px 20px;
    text-align: center;
  }
}
@media (prefers-reduced-motion: reduce) {
  .portal-shortcuts > a {
    transition: none;
  }
  .portal-shortcuts > a:hover {
    transform: none;
  }
}
</style>
