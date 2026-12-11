<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'

const props = defineProps({
  images: { type: Array, required: true },
  initialIndex: { type: Number, default: 0 },
})
const emit = defineEmits(['close'])
const dialog = ref(null)
const index = ref(props.initialIndex)
const zoom = ref(1)
const pan = ref({ x: 0, y: 0 })
const current = computed(() => props.images[index.value])
let trigger, previousOverflow, previousPadding, gesture
const reset = () => {
  zoom.value = 1
  pan.value = { x: 0, y: 0 }
}
const move = (step) => {
  index.value = (index.value + step + props.images.length) % props.images.length
  reset()
}
const scale = (step) => {
  zoom.value = Math.min(4, Math.max(1, Math.round((zoom.value + step) * 100) / 100))
  if (zoom.value === 1) pan.value = { x: 0, y: 0 }
}
const onKey = (event) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopImmediatePropagation()
    emit('close')
  } else if (['ArrowLeft', 'ArrowRight', '+', '=', '-', '0'].includes(event.key)) {
    event.preventDefault()
    if (event.key === 'ArrowLeft') move(-1)
    else if (event.key === 'ArrowRight') move(1)
    else if (event.key === '-') scale(-0.25)
    else if (event.key === '0') reset()
    else scale(0.25)
  } else if (event.key === 'Tab') {
    const focusable = Array.from(dialog.value.querySelectorAll('button:not(:disabled)'))
    const first = focusable[0]
    const last = focusable.at(-1)
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
}
const startGesture = (event) => {
  if (event.button !== 0) return
  gesture = { x: event.clientX, y: event.clientY, pan: { ...pan.value } }
  event.currentTarget.setPointerCapture(event.pointerId)
}
const drag = (event) => {
  if (!gesture || zoom.value === 1) return
  pan.value = {
    x: gesture.pan.x + event.clientX - gesture.x,
    y: gesture.pan.y + event.clientY - gesture.y,
  }
}
const endGesture = (event) => {
  if (!gesture) return
  const dx = event.clientX - gesture.x
  const dy = event.clientY - gesture.y
  if (zoom.value === 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
    move(dx < 0 ? 1 : -1)
  }
  gesture = null
}
onMounted(async () => {
  trigger = document.activeElement
  previousOverflow = document.body.style.overflow
  previousPadding = document.body.style.paddingRight
  const scrollbar = window.innerWidth - document.documentElement.clientWidth
  if (scrollbar) document.body.style.paddingRight = `${scrollbar}px`
  document.body.style.overflow = 'hidden'
  document.addEventListener('keydown', onKey, true)
  await nextTick()
  dialog.value.querySelector('button').focus()
})
onUnmounted(() => {
  document.removeEventListener('keydown', onKey, true)
  document.body.style.overflow = previousOverflow
  document.body.style.paddingRight = previousPadding
  if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
})
</script>

<template>
  <Teleport to="body">
    <div
      ref="dialog"
      class="image-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="文章图片预览"
    >
      <div class="image-lightbox__toolbar">
        <span class="image-lightbox__count" aria-live="polite"
          >{{ index + 1 }} / {{ images.length }}</span
        >
        <button aria-label="缩小图片" :disabled="zoom <= 1" @click="scale(-0.25)">−</button>
        <button aria-label="复位图片" @click="reset">{{ Math.round(zoom * 100) }}%</button>
        <button aria-label="放大图片" :disabled="zoom >= 4" @click="scale(0.25)">＋</button>
        <button class="image-lightbox__close" aria-label="关闭图片预览" @click="emit('close')">
          ×
        </button>
      </div>
      <div
        class="image-lightbox__stage"
        :class="{ 'is-zoomed': zoom > 1 }"
        @pointerdown="startGesture"
        @pointermove="drag"
        @pointerup="endGesture"
        @pointercancel="gesture = null"
        @dblclick="zoom > 1 ? reset() : scale(1)"
      >
        <img
          :key="current.src"
          :src="current.src"
          :alt="current.alt"
          referrerpolicy="no-referrer"
          draggable="false"
          :style="{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }"
        />
      </div>
      <template v-if="images.length > 1">
        <button class="image-lightbox__previous" aria-label="上一张图片" @click="move(-1)">
          ‹
        </button>
        <button class="image-lightbox__next" aria-label="下一张图片" @click="move(1)">›</button>
      </template>
      <p class="image-lightbox__caption">{{ current.alt || `图片 ${index + 1}` }}</p>
    </div>
  </Teleport>
</template>

<style scoped>
.image-lightbox {
  position: fixed;
  inset: 0;
  z-index: 1400;
  color: white;
  background: #101116f2;
  isolation: isolate;
  font-family: Arial, 'Microsoft YaHei', sans-serif;
}
.image-lightbox button {
  min-width: 42px;
  height: 42px;
  border: 1px solid #ffffff30;
  border-radius: 8px;
  color: white;
  background: #ffffff1a;
  cursor: pointer;
  font-size: 20px;
  touch-action: manipulation;
}
.image-lightbox button:hover {
  background: #ffffff30;
}
.image-lightbox button:focus-visible {
  outline: 2px solid white;
  outline-offset: 3px;
}
.image-lightbox button:disabled {
  opacity: 0.35;
  cursor: default;
}
.image-lightbox__toolbar {
  position: absolute;
  z-index: 2;
  top: max(16px, env(safe-area-inset-top));
  right: 20px;
  left: 20px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}
.image-lightbox__count {
  margin-right: auto;
  font-size: 14px;
}
.image-lightbox__toolbar button[aria-label='复位图片'] {
  min-width: 66px;
  font-size: 14px;
}
.image-lightbox__stage {
  position: absolute;
  inset: 80px 65px 70px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  touch-action: none;
  user-select: none;
}
.image-lightbox__stage.is-zoomed {
  cursor: grab;
}
.image-lightbox__stage.is-zoomed:active {
  cursor: grabbing;
}
.image-lightbox__stage img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.image-lightbox__previous,
.image-lightbox__next {
  position: absolute;
  z-index: 2;
  top: calc(50% - 24px);
}
.image-lightbox__previous {
  left: 14px;
}
.image-lightbox__next {
  right: 14px;
}
.image-lightbox__caption {
  position: absolute;
  right: 60px;
  bottom: max(14px, env(safe-area-inset-bottom));
  left: 60px;
  max-height: 44px;
  margin: 0;
  overflow: auto;
  text-align: center;
  font-size: 14px;
  line-height: 1.5;
}
@media (max-width: 600px) {
  .image-lightbox__toolbar {
    right: 12px;
    left: 12px;
    gap: 6px;
  }
  .image-lightbox__stage {
    inset: 80px 10px 80px;
  }
  .image-lightbox__previous,
  .image-lightbox__next {
    top: auto;
    bottom: 18px;
  }
}
</style>
