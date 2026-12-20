<script setup lang="ts">
// Apple-style lyrics: the active line is anchored about a third down and the whole
// column glides as one block. Three dots sit at the top and fill up one by one
// during the intro, then the first line starts.
// Focus treatment ported from accompanist-lyrics-ui: focused lines scale to 1 and
// fade in (600ms LinearOutSlowIn), the rest settle at 0.98 / 0.4 alpha with a blur
// that grows 3px per line of distance. Scroll is a 650ms FastOutSlowIn glide.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { activeIndex } from '../lib/lyric'
import { current, now, player, seek } from '../stores/player'
import { settings } from '../stores/settings'

const props = withDefaults(defineProps<{ light?: boolean; compact?: boolean }>(), { light: false, compact: false })

const box = ref<HTMLElement>()
const lineEls = ref<HTMLElement[]>([])
const dotsEl = ref<HTMLElement>()
const dotsTop = ref(0)
const idx = ref(-1)
const tops = ref<number[]>([])
/** 0..1 progress through the intro before the first lyric line. */
const countdown = ref(0)
const height = ref(600)
const manual = ref(false)
const manualOffset = ref(0)
let manualTimer: ReturnType<typeof setTimeout> | undefined
let raf = 0
let ro: ResizeObserver | undefined
let wordEls: HTMLElement[] = []
let wordElsFor = -1
let lastWordAt = 0
let lyricDrag:
  | { pointerId: number; startY: number; startOffset: number; moved: boolean }
  | null = null
let suppressLyricClickUntil = 0

const lines = computed(() => player.lyric.lines)
const showCountdown = computed(() => idx.value < 0 && (lines.value[0]?.time ?? 0) > 3)

function measure() {
  tops.value = lineEls.value.map(el => el.offsetTop)
  dotsTop.value = dotsEl.value?.offsetTop ?? 0
  height.value = box.value?.clientHeight ?? 600
}
watch(
  () => [lines.value, settings.showTranslation, settings.showRoma, props.compact, settings.lyricScale],
  async () => {
    lineEls.value = []
    idx.value = -1
    await nextTick()
    measure()
  },
  { immediate: true },
)

const anchor = computed(() => height.value * (props.compact ? 0.28 : 0.34))
const baseY = computed(() => {
  // Before the first line, park the first line at the anchor; the dots are a
  // placeholder row at the anchor, exactly where the first lyric line will be.
  const top = idx.value >= 0 ? tops.value[idx.value] ?? 0 : dotsTop.value
  return anchor.value - top
})

// The whole column is moved as one block: every row (original text, translation,
// romaji) is welded to its line, so the sub-rows can never drift against the
// original while scrolling. While the user scrubs with the wheel the move is
// applied instantly instead of animating.
const innerStyle = computed(() => {
  const y = baseY.value - (manual.value ? manualOffset.value : 0)
  return {
    transform: `translate3d(0, ${y}px, 0)`,
    transition: manual.value ? 'none' : undefined,
  }
})

function lineStyle(i: number) {
  if (i === idx.value || manual.value) return {}
  const dist = Math.abs(i - idx.value)
  if (settings.perfMode) return { opacity: Math.max(0.3, 1 - dist * 0.12) }
  // Layered depth: lines drift away from the active row (a couple of pixels per
  // row, capped) while they fade and blur, so the column reads as a stack that
  // eases up line by line instead of one rigid block.
  const cap = Math.min(dist, 6)
  const dy = Math.min(cap, 4) * (i > idx.value ? 1 : -1) * 2
  const blur = settings.lyricBlur ? cap * (props.compact ? 1.1 : 2.6) : 0
  return {
    opacity: Math.max(0.3, 1 - cap * 0.11),
    transform: `translate3d(0, ${dy}px, 0) scale(${(1 - cap * 0.006).toFixed(3)})`,
    filter: blur ? `blur(${blur.toFixed(1)}px)` : undefined,
    // Line-by-line lag: rows farther from the active one settle a beat later, so
    // the column scrolls as a cascade instead of one rigid block.
    transitionDelay: `${Math.min(dist, 5) * 35}ms`,
  }
}

function onWheel(e: WheelEvent) {
  manual.value = true
  manualOffset.value = clampManual(manualOffset.value + e.deltaY)
  holdManual()
}

function clampManual(value: number): number {
  const maxTop = tops.value[tops.value.length - 1] ?? 0
  return Math.max(baseY.value - height.value * 0.8, Math.min(value, baseY.value + maxTop))
}

function holdManual() {
  clearTimeout(manualTimer)
  manualTimer = setTimeout(() => {
    manual.value = false
    manualOffset.value = 0
  }, 2600)
}

function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  if (!lines.value.length) return
  lyricDrag = { pointerId: e.pointerId, startY: e.clientY, startOffset: manualOffset.value, moved: false }
}

function onPointerMove(e: PointerEvent) {
  if (!lyricDrag || e.pointerId !== lyricDrag.pointerId) return
  const dy = e.clientY - lyricDrag.startY
  if (!lyricDrag.moved && Math.abs(dy) < 6) return
  if (!lyricDrag.moved) {
    lyricDrag.moved = true
    manual.value = true
    clearTimeout(manualTimer)
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  manualOffset.value = clampManual(lyricDrag.startOffset - dy)
  e.preventDefault()
}

function onPointerEnd(e: PointerEvent) {
  if (!lyricDrag || e.pointerId !== lyricDrag.pointerId) return
  const moved = lyricDrag.moved
  lyricDrag = null
  if (moved) {
    suppressLyricClickUntil = performance.now() + 350
    holdManual()
  }
}

function click(i: number) {
  if (performance.now() < suppressLyricClickUntil) return
  const l = lines.value[i]
  if (!l) return
  manual.value = false
  manualOffset.value = 0
  seek(l.time + settings.lyricOffset)
}

function tick() {
  raf = requestAnimationFrame(tick)
  const ls = lines.value
  if (!ls.length) return
  const t = now() - settings.lyricOffset
  const i = activeIndex(ls, t)
  if (i !== idx.value) {
    idx.value = i
    wordElsFor = -1
  }
  // Word-by-word fill on the active line.
  const line = ls[i]
  if (!settings.perfMode && line?.words && line.words.length && i >= 0) {
    // Re-query until every word span is in the DOM: the first frame after the
    // active line changes can run before Vue has swapped the spans in.
    if (wordElsFor !== i || wordEls.length !== line.words.length) {
      const el = lineEls.value[i]
      wordEls = el ? Array.from(el.querySelectorAll<HTMLElement>('.w')) : []
      wordElsFor = i
    }
    // Each word repaints a clipped gradient, which is costly at 4K; 30 Hz is
    // indistinguishable for the karaoke sweep and halves the paint work.
    const at = performance.now()
    if (wordEls.length && at - lastWordAt >= 33) {
      lastWordAt = at
      line.words.forEach((w, k) => {
        const p = w.end > w.start ? Math.min(1, Math.max(0, (t - w.start) / (w.end - w.start))) : t >= w.start ? 1 : 0
        const s = wordEls[k]
        if (s && s.dataset.p !== p.toFixed(3)) {
          s.dataset.p = p.toFixed(3)
          s.style.setProperty('--p', String(p))
        }
      })
    }
  }
  // Countdown dots above the lyrics fill up across the intro.
  const first = ls[0]
  if (i < 0 && first && first.time > 0) {
    const p = Math.min(1, Math.max(0, t / first.time))
    // The dots only switch at thirds; ~15 updates/s is plenty and avoids a
    // full component re-render on every animation frame.
    if (Math.abs(p - countdown.value) > 0.02) countdown.value = p
  } else if (countdown.value !== 0) {
    countdown.value = 0
  }
}

onMounted(() => {
  raf = requestAnimationFrame(tick)
  ro = new ResizeObserver(() => measure())
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
  clearTimeout(manualTimer)
})

function setRef(el: unknown, i: number) {
  if (el) lineEls.value[i] = el as HTMLElement
}

</script>

<template>
  <div
    ref="box"
    class="lyrics"
    :class="{ light, compact, manual }"
    :style="{ '--lyric-scale': settings.lyricScale }"
    @wheel.prevent="onWheel"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerEnd"
    @pointercancel="onPointerEnd"
  >
    <div v-if="!current" class="state">没有在播放</div>
    <div v-else-if="player.lyric.loading" class="state"><span class="spin" /></div>
    <div v-else-if="!lines.length" class="state">{{ player.lyric.error || '暂无歌词' }}</div>
    <div v-else class="inner" :style="innerStyle">
      <div ref="dotsEl" class="line dots-line" :class="{ active: idx < 0 && showCountdown, hidden: !showCountdown }">
        <span class="dots"><i v-for="k in 3" :key="k" :class="{ on: countdown * 3 >= k }" /></span>
      </div>
      <div
        v-for="(l, i) in lines"
        :key="i"
        :ref="el => setRef(el, i)"
        class="line"
        :class="{ active: i === idx, past: i < idx, gap: !l.text }"
        :style="lineStyle(i)"
        @click="click(i)"
      >
        <div v-if="!l.text" class="dots small"><i /><i /><i /></div>
        <div v-else class="main">
          <template v-if="l.words && i === idx && !settings.perfMode">
            <span v-for="(w, k) in l.words" :key="k" class="w">{{ w.text }}</span>
          </template>
          <template v-else>{{ l.text }}</template>
        </div>
        <div v-if="settings.showTranslation && l.trans" class="sub">{{ l.trans }}</div>
        <div v-if="settings.showRoma && l.roma" class="sub roma">{{ l.roma }}</div>
      </div>
      <div v-if="player.lyric.credits.length" class="credits">
        <div v-for="c in player.lyric.credits" :key="c">{{ c }}</div>
      </div>
      <div class="tail" />
    </div>
  </div>
</template>

<style scoped>
.lyrics {
  --hl: var(--text);
  --dim: var(--text-3);
  --base-size: 22px;
  --size: calc(var(--base-size) * var(--lyric-scale, 1));
  position: relative;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  /* Fade both ends: the lyric column is clipped at the toolbar's bottom edge,
     so without a top fade the first entering line shows a hard flat top. */
  mask-image: linear-gradient(to bottom, transparent 0, #000 15%, #000 82%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 15%, #000 82%, transparent 100%);
}
.lyrics.light {
  --hl: #fff;
  --dim: rgba(255, 255, 255, 0.34);
  --base-size: clamp(26px, 2.5vw, 40px);
}
.lyrics.compact {
  --base-size: 19px;
}
.inner {
  padding: 0 8% 0 4%;
  transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}
.compact .inner {
  padding: 0 18px;
}
.state {
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--dim);
  font-size: 15px;
  font-weight: 600;
}
.line {
  padding: calc(var(--size) * 0.42) 12px;
  margin: 0 -12px;
  border-radius: 12px;
  font-family: var(--font-display);
  font-size: var(--size);
  font-weight: 700;
  line-height: 1.22;
  letter-spacing: -0.012em;
  color: var(--dim);
  transform-origin: 0 50%;
  transition: color 0.35s ease, opacity 0.5s ease, filter 0.5s ease, transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
  cursor: pointer;
}
.line.active {
  color: var(--hl);
  transform: scale(1.03);
  transition: color 0.35s ease, opacity 0.5s ease, filter 0.5s ease, transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}
.credits {
  margin-top: 28px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.7;
  color: var(--dim);
}
.sub {
  margin-top: 4px;
  font-size: 0.62em;
  font-weight: 600;
  line-height: 1.3;
  opacity: 0.85;
}
.roma {
  font-size: 0.5em;
}
.w {
  display: inline-block;
  white-space: pre;
  --p: 0;
  --x: calc(var(--p) * 130% - 15%);
  color: transparent;
  background-image: linear-gradient(90deg, var(--hl) calc(var(--x) - 15%), var(--dim) calc(var(--x) + 15%));
  -webkit-background-clip: text;
  background-clip: text;
  transform: translateY(calc(var(--p) * -0.05em));
}
.line.active .sub {
  color: var(--hl);
  opacity: 0.7;
}
.dots-line {
  cursor: default;
}
.dots-line.hidden {
  visibility: hidden;
}
.dots-line .dots i {
  opacity: 0.5;
  transition: background 0.35s ease, opacity 0.35s ease, transform 0.35s ease;
}
.dots-line.active .dots i.on {
  background: var(--hl);
  opacity: 1;
  transform: scale(1.12);
}
.dots {
  display: inline-flex;
  gap: calc(var(--size) * 0.3);
  padding: 8px 0;
  --p: 0;
}
.dots i {
  width: calc(var(--size) * 0.34);
  height: calc(var(--size) * 0.34);
  border-radius: 50%;
  background: var(--dim);
}
.line.gap.active .dots i {
  background: var(--hl);
}
.dots.small {
  transform: scale(0.8);
  transform-origin: left center;
}
.tail {
  height: 70vh;
}
</style>
