<script setup>
defineProps({ enabled: { type: Boolean, default: true } })
// Deterministic variations keep the scene stable during rerenders and screenshots.
const petals = Array.from({ length: 48 }, (_, index) => ({
  left: ((index * 37 + 11) % 100) + '%',
  '--size': 5 + ((index * 7) % 9) + 'px',
  '--drift': -70 - ((index * 17) % 200) + 'px',
  '--duration': 12 + ((index * 3) % 14) + 's',
  '--delay': -(index * 1.7) + 's',
  '--spin': 90 + ((index * 53) % 360) + 'deg',
}))
</script>

<template>
  <div v-if="enabled" class="portal-petals" aria-hidden="true">
    <i v-for="(style, index) in petals" :key="index" class="petal" :style="style" />
  </div>
</template>

<style scoped>
.portal-petals {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 3;
}
.petal {
  position: absolute;
  top: -20px;
  width: var(--size);
  height: calc(var(--size) * 0.65);
  border-radius: 75% 15% 70% 35%;
  background: linear-gradient(135deg, #fff1f5, #fbbad3 70%, #e99fbe);
  opacity: 0.9;
  animation: petal-fall var(--duration) var(--delay) linear infinite;
}
@keyframes petal-fall {
  0% {
    transform: translate3d(0, -20px, 0) rotate(0deg);
  }
  40% {
    transform: translate3d(calc(var(--drift) * 0.35), 43svh, 0) rotate(var(--spin)) rotateY(120deg);
  }
  100% {
    transform: translate3d(var(--drift), calc(100svh + 40px), 0) rotate(calc(var(--spin) * 2))
      rotateY(260deg);
  }
}
@media (max-width: 760px) {
  .petal:nth-child(n + 25) {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .portal-petals {
    display: none;
  }
}
</style>
