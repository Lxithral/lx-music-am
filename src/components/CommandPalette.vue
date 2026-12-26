<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { library } from '../stores/library'
import { current, next, player, prev, seek, toggle, toggleShuffle } from '../stores/player'
import { settings } from '../stores/settings'
import { ui } from '../stores/ui'
import Icon from './Icon.vue'

const router = useRouter()
const q = ref('')
const idx = ref(0)
const input = ref<HTMLInputElement>()

interface Item {
  label: string
  hint?: string
  icon: string
  run: () => void
}

const actions = computed<Item[]>(() => [
  { label: '播放 / 暂停', icon: current.value && player.playing ? 'pause' : 'play', run: () => toggle() },
  { label: '上一首', icon: 'prev', run: () => prev() },
  { label: '下一首', icon: 'next', run: () => next() },
  { label: '随机播放当前歌单', icon: 'shuffle', run: () => toggleShuffle() },
  { label: '回到主页', icon: 'home', run: () => void router.push('/') },
  { label: '搜索', icon: 'search', run: () => void router.push('/search') },
  { label: '发现', icon: 'sparkle', run: () => void router.push('/discover') },
  { label: '歌单广场', icon: 'grid', run: () => void router.push('/browse') },
  { label: '排行榜', icon: 'chart', run: () => void router.push('/charts') },
  { label: '本地音乐', icon: 'folder', run: () => void router.push('/library/local') },
  { label: '听歌统计', icon: 'chart', run: () => void router.push('/library/stats') },
  { label: '设置', icon: 'gear', run: () => void router.push('/settings') },
  { label: '桌面歌词', icon: 'lyrics', run: () => (settings.desktopLyric = !settings.desktopLyric) },
  { label: '迷你播放器', icon: 'queue', run: () => (settings.miniPlayer = !settings.miniPlayer) },
])

const songs = computed<Item[]>(() => {
  const query = q.value.trim().toLowerCase()
  if (!query) return []
  return library.recent
    .concat(library.liked.list)
    .filter(s => `${s.name} ${s.singer}`.toLowerCase().includes(query))
    .slice(0, 8)
    .map(s => ({ label: s.name, hint: s.singer, icon: 'note', run: () => void player.queue.push(s) }))
})

const items = computed(() => [...songs.value, ...actions.value])
const filtered = computed(() => {
  const query = q.value.trim().toLowerCase()
  if (!query) return items.value
  return items.value.filter(i => `${i.label} ${i.hint ?? ''}`.toLowerCase().includes(query))
})

watch(ui, () => {
  if (!ui.commandPalette) return
  q.value = ''
  idx.value = 0
  void nextTick(() => input.value?.focus())
})
watch(filtered, () => (idx.value = Math.min(idx.value, Math.max(0, filtered.value.length - 1))))

function run(item: Item) {
  ui.commandPalette = false
  item.run()
}
function key(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    idx.value = Math.min(filtered.value.length - 1, idx.value + 1)
    e.preventDefault()
  } else if (e.key === 'ArrowUp') {
    idx.value = Math.max(0, idx.value - 1)
    e.preventDefault()
  } else if (e.key === 'Enter') {
    const item = filtered.value[idx.value]
    if (item) run(item)
  } else if (e.key === 'Escape') {
    ui.commandPalette = false
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="ui.commandPalette" class="overlay" @mousedown.self="ui.commandPalette = false">
        <div class="panel">
          <div class="box">
            <Icon name="search" :size="16" />
            <input ref="input" v-model="q" placeholder="搜索歌曲或执行命令" spellcheck="false" @keydown="key" />
          </div>
          <div class="list">
            <button v-for="(item, i) in filtered" :key="item.label" class="row" :class="{ on: i === idx }" @click="run(item)">
              <Icon :name="item.icon" :size="16" />
              <span class="label">{{ item.label }}</span>
              <span v-if="item.hint" class="hint">{{ item.hint }}</span>
            </button>
            <div v-if="!filtered.length" class="empty">没有匹配的结果</div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: start center;
  padding-top: 12vh;
  background: rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(4px);
}
.panel {
  width: min(560px, calc(100vw - 40px));
  border-radius: 14px;
  background: var(--bg-elev);
  box-shadow: var(--shadow-pop);
  overflow: hidden;
}
.box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--sep);
  color: var(--text-2);
}
.box input {
  flex: 1;
  border: 0;
  outline: 0;
  background: none;
  font-size: 15px;
  color: var(--text);
  user-select: text;
}
.list {
  max-height: 320px;
  overflow-y: auto;
}
.row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  text-align: left;
}
.row:hover,
.row.on {
  background: var(--accent);
  color: #fff;
}
.label {
  flex: 1;
  min-width: 0;
}
.hint {
  font-size: 12px;
  color: var(--text-3);
}
.row.on .hint {
  color: rgba(255, 255, 255, 0.8);
}
.empty {
  padding: 24px;
  text-align: center;
  color: var(--text-3);
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.14s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
