<script setup>
import { appUrl } from '@/utils/paths'

defineProps({
  size: { type: Number, default: 40 },
  label: { type: String, default: '' },
})
</script>

<template>
  <span
    class="brand-mark"
    :style="{ width: `${size}px`, height: `${size}px` }"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : true"
  >
    <img
      class="brand-mark__image"
      :src="appUrl('brand/devlog-mark.svg')"
      width="64"
      height="64"
      alt=""
      draggable="false"
    />
  </span>
</template>

<style scoped>
.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  vertical-align: middle;
  line-height: 0;
}
.brand-mark > .brand-mark__image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 0;
}
</style>
