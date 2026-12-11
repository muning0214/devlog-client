import { ref, watch } from 'vue'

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
  ['steam', 'illustration', 'landscape'].includes(initial.background)
    ? initial.background
    : 'steam',
)
const shade = ref(Number.isFinite(initial.shade) ? Math.max(15, Math.min(65, initial.shade)) : 28)
watch([petals, background, shade], () => {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ petals: petals.value, background: background.value, shade: shade.value }),
    )
  } catch {
    /* Local preferences are optional. */
  }
})

export function usePortalPreferences() {
  return { petals, background, shade }
}
