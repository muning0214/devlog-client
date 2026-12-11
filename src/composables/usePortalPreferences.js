import { ref, watch } from 'vue'
import { DEFAULT_SEARCH_PROVIDER, SEARCH_PROVIDERS } from '@/utils/searchProviders'

const key = 'devlog-portal-preferences-v1'
function saved() {
  try {
    return JSON.parse(localStorage.getItem(key)) || {}
  } catch {
    return {}
  }
}
const initial = saved()
const petals = ref(initial.petals !== false)
const background = ref(
  ['illustration', 'landscape'].includes(initial.background) ? initial.background : 'illustration',
)
const shade = ref(Number.isFinite(initial.shade) ? Math.max(15, Math.min(65, initial.shade)) : 28)
const searchProvider = ref(
  initial.searchProvider === 'site' ||
    SEARCH_PROVIDERS.some((provider) => provider.id === initial.searchProvider)
    ? initial.searchProvider
    : DEFAULT_SEARCH_PROVIDER,
)
watch([petals, background, shade, searchProvider], () => {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        petals: petals.value,
        background: background.value,
        shade: shade.value,
        searchProvider: searchProvider.value,
      }),
    )
  } catch {
    /* Local preferences are optional. */
  }
})

export function usePortalPreferences() {
  return { petals, background, shade, searchProvider }
}
