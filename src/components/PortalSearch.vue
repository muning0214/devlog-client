<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { usePortalPreferences } from '@/composables/usePortalPreferences'
import { SEARCH_PROVIDERS, buildSearchUrl } from '@/utils/searchProviders'
import AppIcon from './AppIcon.vue'
import SearchProviderIcon from './SearchProviderIcon.vue'

const emit = defineEmits(['open-change'])
const router = useRouter()
const { searchProvider } = usePortalPreferences()
const root = ref(null)
const input = ref(null)
const keyword = ref('')
const open = ref(false)
let suppressFocus = false
const current = computed(() =>
  SEARCH_PROVIDERS.find((provider) => provider.id === searchProvider.value),
)
const currentLabel = computed(() => current.value?.label || '站内文章')
function show() {
  if (suppressFocus) return
  if (!open.value) {
    open.value = true
    emit('open-change', true)
  }
}
function close(restoreFocus = false) {
  if (open.value) {
    open.value = false
    emit('open-change', false)
  }
  if (restoreFocus) {
    suppressFocus = true
    input.value?.focus({ preventScroll: true })
    suppressFocus = false
  }
}
function toggle() {
  if (open.value) close(true)
  else {
    show()
    input.value?.focus({ preventScroll: true })
  }
}
function selectProvider(id) {
  if (id !== 'site' && !SEARCH_PROVIDERS.some((provider) => provider.id === id)) return
  searchProvider.value = id
  show()
  input.value?.focus({ preventScroll: true })
}
function outside(event) {
  if (!root.value?.contains(event.target)) close()
}
function focusOut(event) {
  if (!root.value?.contains(event.relatedTarget)) close()
}
function search() {
  const text = keyword.value.trim()
  if (!text) {
    show()
    input.value?.focus({ preventScroll: true })
    return
  }
  if (searchProvider.value === 'site') {
    close()
    router.push({ name: 'ArticleList', query: { q: text } })
  } else {
    window.open(buildSearchUrl(searchProvider.value, text), '_blank', 'noopener,noreferrer')
    close()
    input.value?.blur()
  }
}
onMounted(() => document.addEventListener('pointerdown', outside))
onUnmounted(() => {
  document.removeEventListener('pointerdown', outside)
  emit('open-change', false)
})
</script>

<template>
  <section
    ref="root"
    class="portal-search-area"
    :class="{ 'is-open': open }"
    aria-label="起始页搜索"
    @focusout="focusOut"
    @keydown.esc.stop.prevent="close(true)"
  >
    <form class="portal-search" role="search" @submit.prevent="search">
      <button
        type="button"
        class="search-emblem"
        aria-label="选择搜索引擎"
        :title="'当前搜索：' + currentLabel"
        :aria-expanded="open"
        aria-controls="portal-search-providers"
        @click="toggle"
      >
        <span
          v-if="current"
          class="provider-mark"
          :class="'provider-mark--' + current.id"
          aria-hidden="true"
          ><SearchProviderIcon :provider="current.id" :fallback="current.mark"
        /></span>
        <AppIcon v-else name="book" :size="21" />
      </button>
      <input
        ref="input"
        v-model="keyword"
        type="search"
        maxlength="100"
        aria-label="搜索关键词"
        aria-describedby="portal-search-hint"
        placeholder="搜点什么吧"
        enterkeyhint="search"
        autocomplete="off"
        @focus="show"
        @click="show"
      />
      <button type="submit" aria-label="提交搜索" :title="'使用' + currentLabel + '搜索'">
        <AppIcon name="search" :size="22" />
      </button>
    </form>
    <span id="portal-search-hint" class="search-sr-only"
      >当前使用{{ currentLabel }}。按 Enter 搜索，点击左侧图标切换搜索引擎，按 Escape 收起。</span
    >
    <div
      v-show="open"
      id="portal-search-providers"
      class="search-providers"
      role="group"
      aria-label="搜索引擎"
    >
      <div class="search-provider-grid">
        <button
          v-for="provider in SEARCH_PROVIDERS"
          :key="provider.id"
          type="button"
          :aria-pressed="searchProvider === provider.id"
          :class="{ 'is-selected': searchProvider === provider.id }"
          @click="selectProvider(provider.id)"
        >
          <span class="provider-mark" :class="'provider-mark--' + provider.id" aria-hidden="true"
            ><SearchProviderIcon :provider="provider.id" :fallback="provider.mark"
          /></span>
          <span>{{ provider.label }}</span>
        </button>
      </div>
      <button
        type="button"
        class="site-search-option"
        :class="{ 'is-selected': searchProvider === 'site' }"
        :aria-pressed="searchProvider === 'site'"
        @click="selectProvider('site')"
      >
        <AppIcon name="book" :size="18" />站内文章
      </button>
    </div>
  </section>
</template>

<style scoped>
.portal-search-area {
  --search-top: 48svh;
  --search-bar-height: 54px;
  position: absolute;
  top: var(--search-top);
  left: 50%;
  transform: translateX(-50%);
  width: min(850px, 70%);
  z-index: 4;
  font-family: inherit;
  color: #fff;
  transition: top 0.2s;
}
.portal-search-area.is-open {
  --search-top: 40svh;
  z-index: 6;
}
.portal-search {
  height: var(--search-bar-height);
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 18px;
  border-radius: 30px;
  background: #3a253c88;
  backdrop-filter: blur(16px);
}
.portal-search input {
  flex: 1;
  width: 0;
  min-width: 0;
  border: 0;
  padding: 8px 0;
  outline: none;
  box-shadow: none;
  background: transparent;
  color: #fff;
  text-align: center;
  font: inherit;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 1px;
}
.portal-search input:focus {
  outline: none;
}
.is-open .portal-search input {
  text-align: left;
}
.portal-search input::placeholder {
  color: #fff;
  opacity: 0.95;
}
.portal-search button {
  flex-shrink: 0;
  width: 30px;
  height: 38px;
  border: 0;
  padding: 0;
  background: transparent;
  color: #fff;
  display: grid;
  place-items: center;
}
.portal-search button:focus-visible,
.search-providers button:focus-visible {
  outline: 2px solid white;
  outline-offset: 3px;
}
.provider-mark {
  display: inline-grid;
  place-items: center;
  width: 21px;
  min-width: 21px;
  font:
    700 20px/1 Arial,
    sans-serif;
}
.provider-mark--bing {
  font-size: 26px;
  font-style: italic;
}
.provider-mark--zhihu {
  font-size: 14px;
  border: 1px solid currentColor;
  border-radius: 50%;
  height: 19px;
  width: 19px;
}
.search-providers {
  margin-top: 10px;
  padding: 12px;
  max-height: min(280px, calc(100svh - var(--search-top) - var(--search-bar-height) - 36px));
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: 18px;
  background: rgb(235 204 226 / 24%);
  backdrop-filter: blur(18px);
  scrollbar-width: thin;
}
.search-provider-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.search-providers button {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 49px;
  padding: 10px 18px;
  border: 0;
  border-radius: 12px;
  background: rgb(247 235 241 / 27%);
  color: #fff;
  font: inherit;
  font-size: 18px;
  font-weight: 700;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.search-providers button:hover {
  background: rgb(255 255 255 / 40%);
}
.search-providers button.is-selected {
  outline: 2px solid rgb(255 255 255 / 70%);
  outline-offset: 3px;
  background: rgb(255 255 255 / 43%);
}
.search-providers .site-search-option {
  margin-top: 12px;
  min-height: 34px;
  padding: 6px 12px;
  font-size: 13px;
  background: transparent;
}
.search-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@media (max-width: 760px) {
  .portal-search-area {
    --search-bar-height: 50px;
    width: calc(100% - 40px);
  }
  .portal-search {
    gap: 9px;
    padding: 0 14px;
  }
  .portal-search input {
    font-size: 16px;
  }
  .search-providers {
    padding: 10px;
    border-radius: 14px;
  }
  .search-provider-grid {
    gap: 9px;
  }
  .search-providers button {
    gap: 5px;
    padding: 9px 7px;
    min-height: 44px;
    font-size: 14px;
    border-radius: 9px;
  }
  .provider-mark {
    min-width: 16px;
    width: 16px;
    font-size: 16px;
  }
  .provider-mark--bing {
    font-size: 21px;
  }
  .provider-mark--zhihu {
    font-size: 12px;
    width: 16px;
    height: 16px;
  }
}
@media (max-height: 560px) {
  .portal-search-area {
    --search-bar-height: 44px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .portal-search-area {
    transition: none;
  }
}
</style>
