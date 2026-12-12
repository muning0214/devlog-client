<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '@/store/user'
import { useSiteSettings } from '@/composables/useSiteSettings'
import { useTheme } from '@/composables/useTheme'
import AppIcon from './AppIcon.vue'
import BrandMark from './BrandMark.vue'
const route = useRoute(),
  router = useRouter(),
  store = useUserStore(),
  { site } = useSiteSettings(),
  { isDark, toggleTheme } = useTheme(),
  open = ref(false)
const author = computed(() => ['ADMIN', 'AUTHOR'].includes(store.state.user?.role)),
  admin = computed(() => store.state.user?.role === 'ADMIN')
const nav = [
  { path: '/admin/manage/categories', label: '文章分类', icon: 'grid' },
  { path: '/admin/manage/tags', label: '标签管理', icon: 'tag' },
  { path: '/admin/manage/comments', label: '评论审核', icon: 'chat' },
  { path: '/admin/manage/moments', label: '生活动态', icon: 'leaf' },
  { path: '/admin/manage/links', label: '友链管理', icon: 'link' },
  { path: '/admin/settings', label: '站点设置', icon: 'settings' },
]
async function logout() {
  await store.logout()
  router.push('/')
}
const closeOnEscape = (event) => {
  if (event.key === 'Escape') open.value = false
}
onMounted(() => window.addEventListener('keydown', closeOnEscape))
onUnmounted(() => window.removeEventListener('keydown', closeOnEscape))
watch(
  () => route.fullPath,
  () => {
    open.value = false
  },
)
</script>
<template>
  <div class="studio">
    <button
      v-if="open"
      class="studio-nav-backdrop"
      aria-label="关闭后台导航"
      @click="open = false"
    ></button>
    <aside id="studio-navigation" class="studio-sidebar" :class="{ open }">
      <RouterLink to="/" class="studio-brand"
        ><BrandMark :size="36" />{{ site.site_name }}<small>创作空间</small></RouterLink
      ><span class="nav-caption">我的空间</span>
      <nav @click="open = false">
        <template v-if="author"
          ><RouterLink to="/admin/dashboard"><AppIcon name="pin" />创作航线</RouterLink
          ><RouterLink to="/admin/articles"><AppIcon name="book" />文章管理</RouterLink
          ><RouterLink to="/admin/article/edit"
            ><AppIcon name="edit" />写一篇文章</RouterLink
          ></template
        ><template v-if="admin"
          ><span class="nav-caption">内容与站点</span
          ><RouterLink v-for="n in nav" :key="n.path" :to="n.path"
            ><AppIcon :name="n.icon" />{{ n.label }}</RouterLink
          ></template
        ><span class="nav-caption">个人</span
        ><RouterLink to="/admin/account"><AppIcon name="user" />我的账号</RouterLink
        ><RouterLink to="/"><AppIcon name="home" />返回博客</RouterLink>
      </nav>
      <div class="studio-sidebar-foot"><span class="status-dot">记录，正在发生</span></div>
    </aside>
    <div class="studio-main">
      <header class="studio-header">
        <button
          class="icon-btn mobile-toggle"
          aria-label="展开后台导航"
          :aria-expanded="open"
          aria-controls="studio-navigation"
          @click="open = !open"
        >
          <AppIcon name="menu" />
        </button>
        <div class="studio-page-heading">
          <small>DEVLOG / 创作空间</small><strong>{{ route.meta.title || '我的空间' }}</strong>
        </div>
        <div>
          <button class="icon-btn" aria-label="切换主题" @click="toggleTheme">
            <AppIcon :name="isDark ? 'sun' : 'moon'" /></button
          ><span>{{ store.state.user?.nickname }}</span
          ><button class="text-button" @click="logout">退出</button>
        </div>
      </header>
      <RouterView :key="route.name === 'ArticleEdit' ? route.fullPath : route.name" />
    </div>
  </div>
</template>

<style scoped>
.studio-page-heading {
  display: grid;
  gap: 2px;
}
.studio-page-heading small {
  font-size: 10px;
  letter-spacing: 1px;
  color: var(--text-soft);
}
.studio-page-heading strong {
  font-size: 17px;
  font-weight: 600;
}
.studio-header {
  min-height: 78px;
}
.studio-sidebar {
  border-right: 1px solid var(--border);
}
.studio-sidebar nav > a {
  border-radius: 8px;
}
.studio-nav-backdrop {
  display: none;
}
@media (max-width: 760px) {
  .studio-header {
    min-height: 64px;
  }
  .studio-nav-backdrop {
    display: block;
    position: fixed;
    inset: 64px 0 0;
    background: #10272b66;
    border: 0;
    z-index: 39;
  }
}
</style>
