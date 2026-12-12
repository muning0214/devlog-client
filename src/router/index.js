import { createRouter, createWebHistory } from 'vue-router'
import { message } from 'ant-design-vue'
import { setUnauthorizedHandler } from '@/api/request'
import { useUserStore } from '@/store/user'

const explore = () => import('@/views/blog/Explore.vue')
const routes = [
  {
    path: '/',
    alias: '/nav',
    name: 'Portal',
    component: () => import('@/views/Portal.vue'),
    meta: { title: '首页' },
  },
  {
    path: '/',
    component: () => import('@/components/BlogLayout.vue'),
    children: [
      {
        path: 'blog',
        name: 'Home',
        component: () => import('@/views/blog/Home.vue'),
        meta: { title: '阅读' },
      },
      {
        path: 'articles',
        name: 'ArticleList',
        component: () => import('@/views/blog/ArticleList.vue'),
        meta: { title: '字里行间', description: '关于技术，关于生活，关于那些值得记录的瞬间。' },
      },
      {
        path: 'article/:slug',
        name: 'ArticleDetail',
        component: () => import('@/views/blog/ArticleDetail.vue'),
        meta: { title: '慢慢读，不着急' },
      },
      {
        path: 'archives',
        name: 'Archives',
        component: explore,
        meta: {
          title: '时光归档',
          description: '翻过时间的书页，每一篇都是走过的路。',
          explore: 'archives',
        },
      },
      {
        path: 'categories',
        name: 'Categories',
        component: explore,
        meta: { title: '分类手记', explore: 'categories' },
      },
      {
        path: 'tags',
        name: 'Tags',
        component: explore,
        meta: { title: '标签漫游', explore: 'tags' },
      },
      {
        path: 'moments',
        name: 'Moments',
        component: explore,
        meta: {
          title: '生活碎片',
          description: '一些心情，一些日常，一些不想忘记的小美好。',
          explore: 'moments',
        },
      },
      {
        path: 'links',
        name: 'Links',
        component: explore,
        meta: {
          title: '友链花园',
          description: '以文字为桥，去朋友的世界里坐坐。',
          explore: 'links',
        },
      },
      {
        path: 'about',
        name: 'About',
        component: () => import('@/views/blog/About.vue'),
        meta: { title: '关于这座小岛', description: '世界很大，很高兴在这里遇见你。' },
      },
    ],
  },
  { path: '/login', name: 'Login', component: () => import('@/views/Login.vue') },
  {
    path: '/auth/github/callback',
    name: 'GithubCallback',
    component: () => import('@/views/GithubCallback.vue'),
  },
  {
    path: '/admin',
    component: () => import('@/components/AdminLayout.vue'),
    redirect: '/admin/dashboard',
    meta: { requiresAuth: true },
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/admin/Dashboard.vue'),
        meta: { requiresAuthor: true, title: '创作航线' },
      },
      {
        path: 'articles',
        name: 'ArticleManager',
        component: () => import('@/views/admin/ArticleManager.vue'),
        meta: { requiresAuthor: true, title: '文章管理' },
      },
      {
        path: 'article/edit/:id?',
        name: 'ArticleEdit',
        component: () => import('@/views/admin/ArticleEdit.vue'),
        meta: { requiresAuthor: true, title: '文章编辑' },
      },
      {
        path: 'manage/:section(categories|tags|comments|links|moments)',
        name: 'Manage',
        component: () => import('@/views/admin/Manage.vue'),
        meta: { requiresAdmin: true, title: '内容管理' },
      },
      {
        path: 'settings',
        name: 'SiteSettings',
        component: () => import('@/views/admin/SiteSettings.vue'),
        meta: { requiresAdmin: true, title: '站点设置' },
      },
      {
        path: 'account',
        name: 'Account',
        component: () => import('@/views/admin/Account.vue'),
        meta: { title: '我的账号' },
      },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'NotFound', component: () => import('@/views/NotFound.vue') },
]
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    if (to.name === 'ArticleList' && to.query.q) return { el: '#main-content', top: 85 }
    if (to.path === from.path && to.name === 'ArticleList') return { el: '#main-content', top: 75 }
    return { top: 0 }
  },
})
router.beforeEach(async (to) => {
  const store = useUserStore()
  if (to.meta.requiresAuth || to.path === '/login') await store.ensureLoaded()
  const user = store.state.user
  if (to.meta.requiresAuth && !user) return { name: 'Login', query: { redirect: to.fullPath } }
  if (to.meta.requiresAdmin && user?.role !== 'ADMIN') {
    message.warning('此页面需要管理员权限')
    return '/admin/account'
  }
  if (to.meta.requiresAuthor && !['AUTHOR', 'ADMIN'].includes(user?.role)) {
    message.warning('此页面需要作者权限')
    return '/admin/account'
  }
  if (to.path === '/login' && user)
    return ['ADMIN', 'AUTHOR'].includes(user.role) ? '/admin/dashboard' : '/admin/account'
})
setUnauthorizedHandler(() => {
  useUserStore().clear()
  const current = router.currentRoute.value
  if (current.meta.requiresAuth) {
    message.warning('登录已过期，请重新登录')
    router.replace({ name: 'Login', query: { redirect: current.fullPath } })
  }
})
export default router
