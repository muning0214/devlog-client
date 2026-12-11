import { onMounted, onUnmounted, ref, unref, watch } from 'vue'

// Keep a single timeout alive: type, wait, erase, wait, then repeat.
export function useHeroTypewriter(source, enabled) {
  const text = ref('')
  let timer = null
  let mounted = false
  let media
  let characters = []
  let cursor = 0
  let direction = 1
  const stepMs = 100
  const pauseMs = 3000

  function stop() {
    if (timer !== null) window.clearTimeout(timer)
    timer = null
  }
  function schedule(delay) {
    timer = window.setTimeout(step, delay)
  }
  function step() {
    timer = null
    if (!mounted || !unref(enabled) || media?.matches) return
    cursor += direction
    text.value = characters.slice(0, cursor).join('')
    if (cursor === characters.length) {
      direction = -1
      schedule(pauseMs + stepMs)
    } else if (cursor === 0) {
      direction = 1
      schedule(pauseMs + stepMs)
    } else {
      schedule(stepMs)
    }
  }
  function restart() {
    stop()
    const complete = String(unref(source) || '')
    if (!mounted || !unref(enabled) || media?.matches) {
      text.value = complete
      return
    }
    characters = Array.from(complete)
    cursor = 0
    direction = 1
    text.value = ''
    if (characters.length) schedule(pauseMs + stepMs)
  }

  watch([source, enabled], restart)
  onMounted(() => {
    mounted = true
    media = window.matchMedia('(prefers-reduced-motion: reduce)')
    media.addEventListener('change', restart)
    restart()
  })
  onUnmounted(() => {
    mounted = false
    stop()
    media?.removeEventListener('change', restart)
  })
  return text
}
