<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  autofocus: Boolean,
  label: { type: String, default: '搜索文章关键词' },
})
const emit = defineEmits(['submitted'])
const route = useRoute()
const router = useRouter()
const keyword = ref('')
const input = ref(null)
watch(
  () => route.query.q,
  (value) => {
    keyword.value = String(value || '')
  },
  { immediate: true },
)
onMounted(async () => {
  if (props.autofocus) {
    await nextTick()
    input.value?.focus()
  }
})
function submit() {
  router.push({ name: 'ArticleList', query: { q: keyword.value.trim() || undefined } })
  emit('submitted')
}
</script>

<template>
  <form class="article-search-form" role="search" @submit.prevent="submit">
    <input
      ref="input"
      v-model="keyword"
      type="search"
      :aria-label="label"
      placeholder="搜索文章"
      maxlength="100"
      enterkeyhint="search"
    />
    <button type="submit" aria-label="提交文章搜索"><AppIcon name="search" :size="18" /></button>
  </form>
</template>

<style scoped>
.article-search-form {
  display: flex;
  align-items: center;
  border: 2px solid #f4dfbb;
  border-radius: 24px;
  min-width: 0;
  background: var(--bg-elev);
  transition: border-color 0.2s;
}
.article-search-form:focus-within {
  border-color: var(--accent);
}
.article-search-form input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  border-radius: inherit;
  background: transparent;
  padding: 7px 12px;
  color: var(--text);
  font-size: 13px;
}
.article-search-form input::placeholder {
  color: var(--text-soft);
}
.article-search-form button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border: 0;
  padding: 0;
  margin-right: 3px;
  background: transparent;
  color: #d9b578;
  border-radius: 50%;
}
.article-search-form button:hover {
  background: var(--accent-soft);
  color: var(--accent);
}
</style>
