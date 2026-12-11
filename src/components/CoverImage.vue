<script setup>
import { computed, ref, watch } from 'vue'
import { assetUrl } from '@/api/request'
import { appUrl } from '@/utils/paths'
const props = defineProps({
  path: { type: String, default: '' },
  seed: { type: String, default: '' },
  title: { type: String, default: '' },
  alt: { type: String, default: '' },
  eager: { type: Boolean, default: false },
})
const failed = ref(false)
watch(
  () => props.path,
  () => (failed.value = false),
)
const seedValue = computed(() =>
  Array.from(props.seed).reduce((sum, char) => sum + char.charCodeAt(0), 0),
)
const fallbackImages = [
  'images/landscape.webp',
  'images/portal-dusk.webp',
  'images/reading-sea.webp',
]
const url = computed(() =>
  !failed.value && props.path
    ? assetUrl(props.path)
    : appUrl(fallbackImages[seedValue.value % fallbackImages.length]),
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
    :loading="eager ? 'eager' : 'lazy'"
    :fetchpriority="eager ? 'high' : 'auto'"
    referrerpolicy="no-referrer"
    decoding="async"
    @error="failed = true"
  />
</template>
