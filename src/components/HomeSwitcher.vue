<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

const props = defineProps({ idPrefix: { type: String, default: 'home-switcher' } })
const emit = defineEmits(['selected'])
const route = useRoute()
const root = ref(null)
const trigger = ref(null)
const panel = ref(null)
const open = ref(false)
let hoverTimer
const entries = [
  { name: 'Home', label: '博客', emoji: '🏡', routes: ['Home'] },
  { name: 'Portal', label: '起始页', emoji: '🔍', routes: ['Portal'] },
  { name: 'ArticleList', label: '内容', emoji: '🗂️', routes: ['ArticleList', 'ArticleDetail'] },
  { name: 'Categories', label: '专栏', emoji: '🏷️', routes: ['Categories', 'Tags'] },
]
const active = computed(() => entries.some((entry) => entry.routes.includes(route.name)))
function cancelHover() {
  window.clearTimeout(hoverTimer)
}
function close(restoreFocus = false) {
  cancelHover()
  open.value = false
  if (restoreFocus) trigger.value?.focus()
}
function hover(event) {
  if (event.pointerType !== 'mouse' || !window.matchMedia('(hover: hover)').matches) return
  cancelHover()
  hoverTimer = window.setTimeout(() => {
    open.value = true
  }, 120)
}
function leave(event) {
  if (event.pointerType !== 'mouse') return
  cancelHover()
  if (!panel.value?.contains(document.activeElement)) close()
}
function toggle() {
  cancelHover()
  open.value = !open.value
}
async function focusEntry(last = false) {
  cancelHover()
  open.value = true
  await nextTick()
  const links = panel.value?.querySelectorAll('a')
  links?.[last ? links.length - 1 : 0]?.focus()
}
function outside(event) {
  if (!root.value?.contains(event.target)) close()
}
function escape(event) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close(true)
  }
}
function focusOut(event) {
  if (!root.value?.contains(event.relatedTarget)) close()
}
function select() {
  close()
  emit('selected')
}
watch(
  () => route.fullPath,
  () => close(),
)
onMounted(() => {
  document.addEventListener('pointerdown', outside)
  document.addEventListener('keydown', escape)
})
onUnmounted(() => {
  cancelHover()
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('keydown', escape)
})
</script>

<template>
  <div
    ref="root"
    class="home-switcher"
    @pointerenter="hover"
    @pointerleave="leave"
    @focusout="focusOut"
    @keydown.esc.stop.prevent="close(true)"
  >
    <button
      :id="props.idPrefix + '-trigger'"
      ref="trigger"
      type="button"
      class="home-switcher-trigger"
      :class="{ 'is-active': active || open }"
      aria-label="切换首页"
      :aria-expanded="open"
      :aria-controls="props.idPrefix + '-panel'"
      @click="toggle"
      @keydown.down.prevent="focusEntry()"
      @keydown.up.prevent="focusEntry(true)"
    >
      <span aria-hidden="true">🏡</span> 首页
    </button>
    <div v-show="open" class="home-switcher-popover">
      <nav
        :id="props.idPrefix + '-panel'"
        ref="panel"
        class="home-switcher-panel"
        aria-label="首页切换"
      >
        <RouterLink
          v-for="entry in entries"
          :key="entry.name"
          :to="{ name: entry.name }"
          :class="{ 'is-current': entry.routes.includes(route.name) }"
          :aria-current="entry.routes.includes(route.name) ? 'page' : undefined"
          @click="select"
          ><span aria-hidden="true">{{ entry.emoji }}</span
          >{{ entry.label }}</RouterLink
        >
      </nav>
    </div>
  </div>
</template>

<style scoped>
.home-switcher {
  position: relative;
  display: flex;
  align-items: center;
  align-self: stretch;
  min-height: 44px;
  flex-shrink: 0;
  font-size: 16px;
}
.home-switcher-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 100%;
  min-height: 44px;
  padding: 0 3px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
.home-switcher-trigger.is-active,
.home-switcher-trigger:hover {
  color: #ffa51f;
}
.home-switcher-popover {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  width: 260px;
  max-width: calc(100vw - 48px);
  padding-top: 0;
  z-index: 55;
  text-shadow: none;
}
.home-switcher-panel {
  display: grid;
  gap: 7px;
  padding: 12px;
  max-height: min(310px, calc(100svh - 150px));
  overflow-y: auto;
  border-radius: 14px;
  background: rgb(119 118 111 / 56%);
  backdrop-filter: blur(16px);
  box-shadow: 0 7px 22px #0003;
}
.home-switcher-panel a {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 49px;
  padding: 10px 18px;
  border-radius: 10px;
  background: rgb(255 255 255 / 48%);
  color: #565654;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.5;
  text-decoration: none;
}
.home-switcher-panel a.is-current {
  background: rgb(255 255 255 / 72%);
}
.home-switcher-panel a:hover,
.home-switcher-panel a:focus-visible {
  background: #fff;
  color: #c67417;
}
:global(html[data-theme='dark']) .home-switcher-panel {
  background: rgb(37 44 49 / 88%);
}
:global(html[data-theme='dark']) .home-switcher-panel a {
  background: rgb(255 255 255 / 12%);
  color: #ebedf0;
}
:global(html[data-theme='dark']) .home-switcher-panel a:hover,
:global(html[data-theme='dark']) .home-switcher-panel a.is-current {
  background: rgb(255 255 255 / 23%);
}
@media (max-width: 900px) {
  .home-switcher {
    justify-content: center;
    font-size: 15px;
  }
  .home-switcher-popover {
    left: 0;
    transform: none;
  }
}
</style>
