<script setup lang="ts" generic="T extends string | number">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import Icon from './Icon.vue'

type Option = { value: T; label: string; icon?: string }
const props = withDefaults(defineProps<{ options: Option[]; light?: boolean }>(), { light: false })
const model = defineModel<T>({ required: true })

const root = ref<HTMLElement>()
const thumb = reactive({ left: 0, width: 0, ready: false })
let ro: ResizeObserver | undefined

function measure() {
  const el = root.value
  if (!el) return
  const buttons = el.querySelectorAll<HTMLButtonElement>('button[role=tab]')
  const index = props.options.findIndex(o => o.value === model.value)
  const active = buttons[index]
  if (!active) return
  const box = el.getBoundingClientRect()
  const rect = active.getBoundingClientRect()
  thumb.left = rect.left - box.left
  thumb.width = rect.width
}

watch(
  () => [model.value, props.options.map(o => `${o.label}:${o.value}`).join('|')],
  () => nextTick(measure),
)
onMounted(() => {
  measure()
  ro = new ResizeObserver(() => measure())
  if (root.value) ro.observe(root.value)
  requestAnimationFrame(() => (thumb.ready = true))
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="root" class="seg" :class="{ light, ready: thumb.ready }" role="tablist">
    <span class="thumb" :style="{ width: thumb.width + 'px', transform: `translateX(${thumb.left}px)` }" aria-hidden="true" />
    <button
      v-for="o in options"
      :key="String(o.value)"
      type="button"
      role="tab"
      :aria-selected="model === o.value"
      :class="{ on: model === o.value }"
      @click="model = o.value"
    >
      <Icon v-if="o.icon" :name="o.icon" :size="15" />
      <span>{{ o.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.seg {
  position: relative;
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border-radius: 8px;
  background: var(--fill);
}
.thumb {
  position: absolute;
  top: 2px;
  left: 0;
  height: calc(100% - 4px);
  border-radius: 6px;
  background: var(--bg-elev);
  box-shadow:
    0 1px 3px rgba(0, 0, 0, 0.14),
    0 0 0 0.5px rgba(0, 0, 0, 0.06);
  pointer-events: none;
}
.seg.ready .thumb {
  transition:
    transform 0.38s var(--ease-spring),
    width 0.38s var(--ease-spring);
}
button {
  position: relative;
  z-index: 1;
  height: 24px;
  padding: 0 14px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text);
  opacity: 0.78;
  white-space: nowrap;
  transition:
    color 0.2s,
    opacity 0.2s;
}
button:hover:not(.on) {
  opacity: 1;
}
button.on {
  opacity: 1;
}
:global(:root[data-theme='dark']) .seg:not(.light) .thumb {
  background: rgba(255, 255, 255, 0.18);
}
.seg.light {
  background: rgba(0, 0, 0, 0.16);
}
.seg.light .thumb {
  background: rgba(255, 255, 255, 0.2);
  box-shadow: none;
}
.seg.light button {
  color: rgba(255, 255, 255, 0.72);
  opacity: 1;
}
.seg.light button.on {
  color: #fff;
}
@media (prefers-reduced-motion: reduce) {
  .seg.ready .thumb {
    transition: none;
  }
}
</style>
