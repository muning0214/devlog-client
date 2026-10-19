import { computed, ref } from 'vue'
import { fetchSettings } from '@/api/settings'

export const DEFAULT_ABOUT =
  '## 你好，很高兴遇见你\n\n这里收藏我的技术探索、阅读笔记与生活片段。\n\n慢慢写，慢慢走，让每一个普通日子都有迹可循。'
export const DEFAULT_SITE = {
  site_name: 'DevLog',
  tagline: '记录，让热爱有迹可循',
  author_name: '站长',
  author_bio: '写代码，读好书，也认真感受生活。',
  email: '',
  github: '',
  avatar_path: '',
  hero_title: '山川有信，代码有诗',
  hero_subtitle: '记录技术的探索，也收藏生活的微光。',
  hero_image: '',
  announcement: '欢迎来到我的小小世界。愿这里的文字，与你不期而遇。',
  footer_text: '保持热爱，奔赴山海。',
  icp: '',
  about_md: DEFAULT_ABOUT,
}
const raw = ref(null),
  loading = ref(false),
  error = ref('')
let inflight = null,
  loaded = false
async function load(force = false) {
  if (inflight) return inflight
  if (loaded && !force) return
  loading.value = true
  error.value = ''
  inflight = fetchSettings()
    .then((value) => {
      raw.value = value
      loaded = true
    })
    .catch((e) => {
      error.value = e.message
    })
    .finally(() => {
      loading.value = false
      inflight = null
    })
  return inflight
}
export const ensureSiteSettingsLoaded = () => load()
export function useSiteSettings() {
  return {
    site: computed(() => {
      const resolved = { ...DEFAULT_SITE, ...raw.value }
      for (const key of ['site_name', 'author_name', 'hero_title', 'hero_subtitle', 'about_md']) {
        if (!resolved[key]?.trim()) resolved[key] = DEFAULT_SITE[key]
      }
      return { ...resolved, raw: raw.value }
    }),
    loading,
    error,
    reload: () => load(true),
  }
}
