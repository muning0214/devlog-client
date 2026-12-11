<script setup>
defineProps({
  items: { type: Array, default: () => [] },
  active: { type: String, default: '' },
})
defineEmits(['select'])
</script>
<template>
  <nav class="article-toc" aria-label="文章目录">
    <h2 class="article-toc__title">目录</h2>
    <ol v-if="items.length" class="article-toc__list">
      <li v-for="item in items" :key="item.id" :class="`article-toc__level-${item.level}`">
        <a
          :href="`#${item.id}`"
          :class="{ 'is-active': active === item.id }"
          :aria-current="active === item.id ? 'location' : undefined"
          @click.prevent="$emit('select', item.id)"
          >{{ item.text }}</a
        >
      </li>
    </ol>
    <p v-else class="article-toc__empty">这篇文章没有分节标题。</p>
  </nav>
</template>
