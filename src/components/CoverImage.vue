<script setup>
import { computed, ref, watch } from 'vue'
import { assetUrl } from '@/api/request'
const props = defineProps({
  path: { type: String, default: '' },
  seed: { type: String, default: '' },
  title: { type: String, default: '' },
  alt: { type: String, default: '' },
})
const failed = ref(false)
watch(
  () => props.path,
  () => (failed.value = false),
)
const url = computed(() =>
  !failed.value && props.path ? assetUrl(props.path) : '/images/landscape.webp',
)
const position = computed(
  () => `${(Array.from(props.seed).reduce((a, c) => a + c.charCodeAt(0), 0) % 3) * 50}% center`,
)
</script>
<template>
  <img
    class="cover-img"
    :src="url"
    :alt="alt || title"
    :style="{ objectPosition: position }"
    loading="lazy"
    decoding="async"
    @error="failed = true"
  />
</template>
