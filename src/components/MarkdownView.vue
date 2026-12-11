<script setup>
import { onMounted, ref, watch } from 'vue'
import ImageLightbox from './ImageLightbox.vue'
import '@/assets/markdown-interactions.css'
import {
  buildToc,
  decorateCodeBlocks,
  finalizeContent,
  highlightAll,
  renderMarkdown,
} from '@/utils/markdown'

/**
 * Markdown 渲染组件。
 *
 * 顺序很重要：marked 解析 → DOMPurify 消毒（在 utils/markdown 里完成）→ v-html 写入 DOM
 * → 再对已落地的节点做代码块外壳、高亮与目录。
 * 高亮必须在 DOM 之后做，否则既躲不开 marked 各版本的 renderer 签名差异，
 * 也会被消毒器把高亮产生的 class 清掉。
 */
const props = defineProps({
  markdown: { type: String, default: '' },
  imagePreview: { type: Boolean, default: false },
})
const emit = defineEmits(['toc'])

const container = ref(null)
const html = ref('')
const preview = ref(null)

const openImage = (event) => {
  if (!props.imagePreview) return
  const target = event.target instanceof Element ? event.target.closest('img') : null
  if (!target || !container.value?.contains(target)) return
  if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return
  event.preventDefault()
  target.focus({ preventScroll: true })
  const images = Array.from(container.value.querySelectorAll('img'))
  preview.value = {
    index: images.indexOf(target),
    images: images.map((image) => ({ src: image.currentSrc || image.src, alt: image.alt })),
  }
}

watch(
  () => props.markdown,
  (md) => {
    preview.value = null
    html.value = renderMarkdown(md)
  },
  { immediate: true },
)

const apply = () => {
  const root = container.value
  if (!root) return
  if (!html.value) {
    emit('toc', [])
    return
  }
  finalizeContent(root)
  decorateCodeBlocks(root)
  highlightAll(root)
  root.querySelectorAll('img').forEach((image, index) => {
    if (props.imagePreview) {
      image.tabIndex = 0
      image.setAttribute('role', 'button')
      image.setAttribute('aria-label', `查看大图：${image.alt || `图片 ${index + 1}`}`)
    } else {
      image.removeAttribute('tabindex')
      image.removeAttribute('role')
      image.removeAttribute('aria-label')
    }
  })
  emit('toc', buildToc(root))
}

/**
 * 这里的时序有两个坑，都是端到端测试抓出来的：
 *
 * 1. `html` 是在 setup 阶段就被 immediate 的上一个 watcher 赋值的，
 *    所以不能指望「watch html 自动跑一次」——首次挂载时它还没注册，会被整个跳过。
 *    必须用 onMounted 显式跑一遍。
 * 2. 后续正文变化时，watch 的默认时机（pre）在 DOM 更新之前，
 *    会拿到旧 DOM 去做后处理，所以要 flush: 'post'。
 */
onMounted(apply)
watch(html, apply, { flush: 'post' })
watch(
  () => props.imagePreview,
  () => {
    preview.value = null
    apply()
  },
  { flush: 'post' },
)
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div
    ref="container"
    class="markdown"
    :class="{ 'markdown--image-preview': imagePreview }"
    @click="openImage"
    @keydown="openImage"
    v-html="html"
  />
  <ImageLightbox
    v-if="preview"
    :images="preview.images"
    :initial-index="preview.index"
    @close="preview = null"
  />
</template>
