<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ text: string; speed?: number }>(), { speed: 30 })

const GAP = 40
const root = ref<HTMLElement>()
const primary = ref<HTMLElement>()
const scrolling = ref(false)
const distance = ref(0)
const duration = ref(0)
let raf = 0
let observer: ResizeObserver | null = null

/** Only long text gets a duplicate and the marquee animation. */
function measure() {
  cancelAnimationFrame(raf)
  if (scrolling.value) {
    scrolling.value = false
    // Let Vue remove the clone before measuring again.
    nextTick(() => schedule())
  } else schedule()
}

function schedule() {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(() => {
    const el = root.value
    const text = primary.value
    if (!el || !text) return
    const textWidth = text.getBoundingClientRect().width
    if (textWidth > el.clientWidth + 0.5) {
      const d = textWidth + GAP
      distance.value = d
      duration.value = Math.max(4, d / props.speed + 1.5)
      scrolling.value = true
    }
  })
}

watch(
  () => props.text,
  () => measure(),
)
watch(
  () => props.speed,
  () => measure(),
)

onMounted(() => {
  observer = new ResizeObserver(() => measure())
  if (root.value) observer.observe(root.value)
  measure()
  document.fonts?.ready.then(() => measure()).catch(() => {})
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  observer?.disconnect()
})
</script>

<template>
  <span ref="root" class="scroll-text" :class="{ scrolling }">
    <span
      class="track"
      :style="scrolling ? { '--marquee-distance': `-${distance}px`, '--marquee-duration': `${duration}s`, '--marquee-gap': `${GAP}px` } : undefined"
    >
      <span ref="primary" class="item">{{ text }}</span>
      <span v-if="scrolling" class="item clone" :style="{ marginLeft: `${GAP}px` }" aria-hidden="true">{{ text }}</span>
    </span>
  </span>
</template>

<style scoped>
.scroll-text {
  display: block;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
}
.track {
  display: flex;
  width: max-content;
  margin: 0 auto;
}
.item {
  flex: none;
  white-space: nowrap;
}
.scrolling .track {
  margin: 0;
  animation: scroll-text-marquee var(--marquee-duration) linear infinite;
  will-change: transform;
}
@keyframes scroll-text-marquee {
  0%,
  8% {
    transform: translateX(0);
  }
  92%,
  100% {
    transform: translateX(var(--marquee-distance));
  }
}
@media (prefers-reduced-motion: reduce) {
  .scrolling .track {
    animation-duration: calc(var(--marquee-duration) * 2);
  }
}
</style>
