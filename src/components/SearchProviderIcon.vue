<script setup>
import { GithubOutlined, WeiboOutlined } from '@ant-design/icons-vue'
defineProps({ provider: { type: String, required: true }, fallback: { type: String, default: '' } })
</script>

<template>
  <GithubOutlined v-if="provider === 'github'" />
  <WeiboOutlined v-else-if="provider === 'weibo'" />
  <svg v-else-if="provider === 'baidu'" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <ellipse cx="5" cy="8" rx="2.5" ry="3.4" transform="rotate(-25 5 8)" />
    <ellipse cx="10" cy="4.7" rx="2.2" ry="3.1" />
    <ellipse cx="15.2" cy="5.4" rx="2.2" ry="3.1" transform="rotate(20 15.2 5.4)" />
    <ellipse cx="19.4" cy="9.4" rx="2.2" ry="3.1" transform="rotate(30 19.4 9.4)" />
    <path d="M5.8 17.5c0-2.8 3.6-7.1 6.1-7.1s6.3 4.2 6.3 7.1c0 3-3.9 2.3-6.2 2.3s-6.2.7-6.2-2.3Z" />
  </svg>
  <svg v-else-if="provider === 'bing'" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="m5 2 5 2v11l4 2.5 4-2.4-5-2.4-1.5-5L21 13v5l-7 4-9-5V2Z" />
  </svg>
  <svg
    v-else-if="provider === 'bilibili'"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <rect x="3" y="7" width="18" height="14" rx="4" />
    <path d="m7 3 4 4m6-4-4 4M8 12v3m8-3v3m-6 3h4" />
  </svg>
  <svg
    v-else-if="provider === 'so360'"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M4 16c4-11 10-13 15-7M3 10c5 5 10 6 18 3M6 19c5-3 10-8 12-13" />
  </svg>
  <span v-else>{{ fallback }}</span>
</template>

<style scoped>
svg {
  width: 1em;
  height: 1em;
}
</style>
