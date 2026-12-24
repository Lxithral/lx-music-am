<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'

/** One download's state as a small round control: download → progress ring → play (or retry). */
const props = defineProps<{
  task?: { state: 'queued' | 'running' | 'done' | 'error'; done: number; total: number | null; error: string | null }
}>()
const emit = defineEmits<{ download: []; play: [] }>()

const C = 2 * Math.PI * 7.5
const frac = computed(() => {
  const t = props.task
  return t?.total ? Math.min(1, t.done / t.total) : 0
})
const waiting = computed(() => props.task?.state === 'queued' || (props.task?.state === 'running' && !props.task.total))
const title = computed(() => {
  const t = props.task
  if (!t) return '下载音频'
  if (t.state === 'queued') return '等待下载'
  if (t.state === 'running') return `下载中 ${Math.floor(frac.value * 100)}%`
  if (t.state === 'done') return '播放'
  return `${t.error ?? '下载失败'}（点击重试）`
})
</script>

<template>
  <button v-if="!task" class="st dl" :title="title" @click.stop="emit('download')">
    <Icon name="download" :size="16" :stroke="1.9" />
  </button>
  <span v-else-if="task.state === 'queued' || task.state === 'running'" class="st ring" :class="{ waiting }" :title="title">
    <svg viewBox="0 0 20 20">
      <circle class="track" cx="10" cy="10" r="7.5" />
      <circle class="val" cx="10" cy="10" r="7.5" :stroke-dasharray="C" :stroke-dashoffset="waiting ? C * 0.72 : C * (1 - frac)" />
    </svg>
  </span>
  <button v-else-if="task.state === 'done'" class="st ok" :title="title" @click.stop="emit('play')">
    <Icon name="play" :size="13" />
  </button>
  <button v-else class="st bad" :title="title" @click.stop="emit('download')">
    <Icon name="repeat" :size="15" />
  </button>
</template>

<style scoped>
.st {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex: none;
}
.dl {
  color: var(--text-3);
}
.dl:hover,
.ok:hover,
.bad:hover {
  background: var(--fill-strong);
}
.dl:hover {
  color: var(--accent);
}
.ok {
  color: var(--accent);
}
.bad {
  color: #e5383b;
}
.ring svg {
  width: 20px;
  height: 20px;
  transform: rotate(-90deg);
}
.ring.waiting svg {
  animation: spin 0.9s linear infinite;
}
circle {
  fill: none;
  stroke-width: 2.2;
}
.track {
  stroke: var(--fill-strong);
}
.val {
  stroke: var(--accent);
  stroke-linecap: round;
  transition: stroke-dashoffset 0.3s;
}
</style>
