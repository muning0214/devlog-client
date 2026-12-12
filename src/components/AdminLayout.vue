<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '@/store/user'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useTheme } from '@/composables/useTheme'
import AppIcon from './AppIcon.vue'
import BrandMark from './BrandMark.vue'
import '@/assets/studio-navigation.css'

const route = useRoute(),
  router = useRouter(),
  store = useUserStore()
const { site } = useSiteSettings(),
  { isDark, toggleTheme } = useTheme()
const preferenceKey = 'devlog-studio-nav-collapsed-v1'
const media = window.matchMedia('(max-width: 760px)')
const isMobile = ref(media.matches),
  open = ref(false),
  collapsed = ref(false)
try {
  collapsed.value = localStorage.getItem(preferenceKey) === '1'
} catch {
  /* Optional local preference. */
}
const sidebar = ref(null),
  navScroll = ref(null),
  menuButton = ref(null),
  closeButton = ref(null)
const isAuthor = computed(() => ['ADMIN', 'AUTHOR'].includes(store.state.user?.role))
const isAdmin = computed(() => store.state.user?.role === 'ADMIN')
const compact = computed(() => collapsed.value && !isMobile.value)
const nickname = computed(() => store.state.user?.nickname || '我的账号')
const initial = computed(() => nickname.value.slice(0, 1).toUpperCase())
const roleName = computed(
  () => ({ ADMIN: '管理员', AUTHOR: '作者', READER: '读者' })[store.state.user?.role] || '成员',
)
const groups = computed(() => [
  ...(isAuthor.value
    ? [
        {
          label: '创作',
          id: 'studio-create-group',
          links: [
            { path: '/admin/dashboard', name: 'Dashboard', label: '创作航线', icon: 'pin' },
            { path: '/admin/articles', name: 'ArticleManager', label: '文章管理', icon: 'book' },
          ],
        },
      ]
    : []),
  ...(isAdmin.value
    ? [
        {
          label: '内容管理',
          id: 'studio-content-group',
          links: [
            { path: '/admin/manage/categories', label: '文章分类', icon: 'grid' },
            { path: '/admin/manage/tags', label: '标签管理', icon: 'tag' },
            { path: '/admin/manage/comments', label: '评论审核', icon: 'chat' },
            { path: '/admin/manage/moments', label: '生活动态', icon: 'leaf' },
          ],
        },
        {
          label: '站点',
          id: 'studio-site-group',
          links: [
            { path: '/admin/manage/links', label: '友链管理', icon: 'link' },
            { path: '/admin/settings', name: 'SiteSettings', label: '站点设置', icon: 'cog' },
          ],
        },
      ]
    : []),
])
const active = (link) => (link.name ? route.name === link.name : route.path === link.path)
const closeNavigation = () => {
  open.value = false
}
async function logout() {
  await store.logout()
  router.push('/')
}
let bodyLocked = false,
  previousOverflow = ''
function unlockBody() {
  if (bodyLocked) {
    document.body.style.overflow = previousOverflow
    bodyLocked = false
  }
}
function revealActiveLink() {
  const nav = navScroll.value,
    item = nav?.querySelector('.is-active')
  if (!nav || !item) return
  const viewport = nav.getBoundingClientRect(),
    target = item.getBoundingClientRect()
  if (target.top < viewport.top) nav.scrollTop += target.top - viewport.top - 8
  else if (target.bottom > viewport.bottom) nav.scrollTop += target.bottom - viewport.bottom + 8
}
function changeViewport(event) {
  isMobile.value = event.matches
  closeNavigation()
}
function handleKeys(event) {
  if (!isMobile.value || !open.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    closeNavigation()
    return
  }
  if (event.key !== 'Tab') return
  const elements = [...sidebar.value.querySelectorAll('a[href],button:not(:disabled)')].filter(
    (element) => element.getClientRects().length,
  )
  const first = elements[0],
    last = elements.at(-1)
  if (!first) return
  if (
    event.shiftKey &&
    (document.activeElement === first || !sidebar.value.contains(document.activeElement))
  ) {
    event.preventDefault()
    last.focus()
  } else if (
    !event.shiftKey &&
    (document.activeElement === last || !sidebar.value.contains(document.activeElement))
  ) {
    event.preventDefault()
    first.focus()
  }
}
watch([open, isMobile], async ([isOpen, mobile], previous) => {
  if (isOpen && mobile) {
    if (!bodyLocked) {
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      bodyLocked = true
    }
    await nextTick()
    closeButton.value?.focus({ preventScroll: true })
    revealActiveLink()
  } else {
    unlockBody()
    if (previous?.[0] && mobile) {
      await nextTick()
      menuButton.value?.focus({ preventScroll: true })
    }
  }
})
watch(collapsed, async (value) => {
  try {
    localStorage.setItem(preferenceKey, value ? '1' : '0')
  } catch {
    /* Navigation works without storage. */
  }
  await nextTick()
  revealActiveLink()
})
watch(
  () => route.fullPath,
  async () => {
    closeNavigation()
    await nextTick()
    revealActiveLink()
  },
)
onMounted(() => {
  media.addEventListener('change', changeViewport)
  window.addEventListener('keydown', handleKeys)
  nextTick(revealActiveLink)
})
onUnmounted(() => {
  media.removeEventListener('change', changeViewport)
  window.removeEventListener('keydown', handleKeys)
  unlockBody()
})
</script>

<template>
  <div class="studio studio-shell" :class="{ 'is-sidebar-collapsed': collapsed }">
    <button
      v-if="open && isMobile"
      type="button"
      class="studio-nav-backdrop"
      aria-label="关闭导航遮罩"
      @click="closeNavigation"
    ></button>
    <aside
      id="studio-navigation"
      ref="sidebar"
      class="studio-sidebar studio-nav"
      :class="{ open }"
      :role="isMobile && open ? 'dialog' : undefined"
      :aria-modal="isMobile && open ? true : undefined"
      aria-label="创作空间导航"
    >
      <div class="studio-nav-brand-row">
        <RouterLink
          to="/"
          class="studio-nav-brand"
          :aria-label="`${site.site_name}，返回博客`"
          @click="closeNavigation"
          ><BrandMark :size="36" /><span class="studio-nav-brand-copy"
            ><strong :title="site.site_name">{{ site.site_name }}</strong
            ><small>创作空间</small></span
          ></RouterLink
        ><button
          ref="closeButton"
          type="button"
          class="studio-nav-close"
          aria-label="收起后台导航"
          @click="closeNavigation"
        >
          <AppIcon name="close" :size="19" />
        </button>
      </div>
      <RouterLink
        v-if="isAuthor"
        :to="{ name: 'ArticleEdit' }"
        class="studio-nav-create"
        :class="{ 'is-active': route.name === 'ArticleEdit' }"
        aria-label="写新文章"
        :aria-current="route.name === 'ArticleEdit' ? 'page' : undefined"
        :title="compact ? '写新文章' : undefined"
        @click="closeNavigation"
        ><AppIcon name="edit" :size="19" /><span>写新文章</span></RouterLink
      >
      <nav ref="navScroll" class="studio-nav-scroll" aria-label="后台主导航">
        <section
          v-for="group in groups"
          :key="group.id"
          class="studio-nav-group"
          :aria-labelledby="group.id"
        >
          <h2 :id="group.id" class="studio-nav-caption">
            <span>{{ group.label }}</span>
          </h2>
          <RouterLink
            v-for="link in group.links"
            :key="link.path"
            :to="link.path"
            class="studio-nav-link"
            :class="{ 'is-active': active(link) }"
            :aria-current="active(link) ? 'page' : undefined"
            :aria-label="link.label"
            :title="compact ? link.label : undefined"
            @click="closeNavigation"
            ><span class="studio-nav-icon"><AppIcon :name="link.icon" :size="18" /></span
            ><span class="studio-nav-label">{{ link.label }}</span
            ><span v-if="active(link)" class="studio-nav-current" aria-hidden="true"></span
          ></RouterLink>
        </section>
      </nav>
      <footer class="studio-nav-footer">
        <RouterLink
          :to="{ name: 'Account' }"
          class="studio-nav-account"
          :class="{ 'is-active': route.name === 'Account' }"
          :aria-current="route.name === 'Account' ? 'page' : undefined"
          aria-label="我的账号"
          :title="compact ? `${nickname} · 我的账号` : undefined"
          @click="closeNavigation"
          ><span class="studio-nav-avatar" aria-hidden="true">{{ initial }}</span
          ><span class="studio-nav-account-copy"
            ><strong>{{ nickname }}</strong
            ><small>{{ roleName }} · 我的账号</small></span
          ><AppIcon name="arrow" :size="15" /></RouterLink
        ><RouterLink
          to="/"
          class="studio-nav-home"
          aria-label="返回博客"
          :title="compact ? '返回博客' : undefined"
          @click="closeNavigation"
          ><AppIcon name="home" :size="17" /><span>返回博客</span><AppIcon name="arrow" :size="14"
        /></RouterLink>
      </footer>
    </aside>
    <div class="studio-main" :inert="isMobile && open ? '' : null">
      <header class="studio-header">
        <div class="studio-header-left">
          <button
            type="button"
            class="studio-toggle studio-collapse-toggle"
            :aria-label="collapsed ? '展开导航栏' : '折叠导航栏'"
            :title="collapsed ? '展开导航栏' : '折叠导航栏'"
            :aria-expanded="!collapsed"
            aria-controls="studio-navigation"
            @click="collapsed = !collapsed"
          >
            <AppIcon name="arrow" :size="18" /></button
          ><button
            ref="menuButton"
            type="button"
            class="studio-toggle studio-menu-toggle"
            aria-label="展开后台导航"
            :aria-expanded="open"
            aria-controls="studio-navigation"
            @click="open = !open"
          >
            <AppIcon name="menu" :size="20" />
          </button>
          <div class="studio-page-heading">
            <small>DEVLOG / 创作空间</small><strong>{{ route.meta.title || '我的空间' }}</strong>
          </div>
        </div>
        <div class="studio-header-actions">
          <button
            class="studio-toggle"
            type="button"
            :aria-label="isDark ? '切换浅色' : '切换深色'"
            @click="toggleTheme"
          >
            <AppIcon :name="isDark ? 'sun' : 'moon'" :size="19" /></button
          ><span class="studio-header-name">{{ nickname }}</span
          ><button class="text-button" type="button" @click="logout">退出</button>
        </div>
      </header>
      <RouterView :key="route.name === 'ArticleEdit' ? route.fullPath : route.name" />
    </div>
  </div>
</template>
