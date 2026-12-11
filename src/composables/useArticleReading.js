import { ref, watch } from 'vue'

const key = 'devlog_article_reading'
const themes = ['classic', 'chocolate', 'purple']
let stored = {}
try {
  stored = JSON.parse(localStorage.getItem(key) || '{}') || {}
} catch {
  /* 隐私模式或旧偏好失效时使用默认值 */
}
const theme = ref(themes.includes(stored.theme) ? stored.theme : 'chocolate')
const fontSize = ref([16, 18, 20].includes(stored.fontSize) ? stored.fontSize : 18)
watch([theme, fontSize], () => {
  try {
    localStorage.setItem(key, JSON.stringify({ theme: theme.value, fontSize: fontSize.value }))
  } catch {
    /* 不能写入浏览器存储时仍可在当前页面阅读 */
  }
})
export function useArticleReading() {
  return { theme, fontSize }
}
