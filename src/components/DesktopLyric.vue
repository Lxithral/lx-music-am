<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { activeIndex } from '../lib/lyric'
import { current, now, player } from '../stores/player'
import { settings } from '../stores/settings'
import { openMenu, ui } from '../stores/ui'
import Icon from './Icon.vue'

const tick = ref(0)
let raf = 0
const loop = () => {
  raf = requestAnimationFrame(() => {
    tick.value++
    loop()
  })
}
loop()
onBeforeUnmount(() => cancelAnimationFrame(raf))

const visible = computed(() => settings.desktopLyric && !ui.nowPlaying && !document.hidden)
const t = computed(() => now() - settings.lyricOffset)
const idx = computed(() => (tick.value, activeIndex(player.lyric.lines, t.value)))
const line = computed(() => player.lyric.lines[idx.value])
const nextLine = computed(() => {
  const l = player.lyric.lines[idx.value + 1]
  return settings.desktopLyricDual && l?.text ? l : null
})
const font = computed(() => `calc(22px * ${settings.desktopLyricScale})`)
const opacity = computed(() => settings.desktopLyricOpacity)

const dragging = ref(false)
const dragStart = ref({ x: 0, y: 0, left: 0, top: 0 })
const pos = ref({ left: 60, top: 60 })

function startDrag(e: PointerEvent) {
  if (settings.desktopLyricLocked) return
  dragging.value = true
  dragStart.value = { x: e.clientX, y: e.clientY, left: pos.value.left, top: pos.value.top }
}
function onDrag(e: PointerEvent) {
  if (!dragging.value) return
  pos.value = {
    left: Math.max(0, Math.min(window.innerWidth - 120, dragStart.value.left + e.clientX - dragStart.value.x)),
    top: Math.max(0, Math.min(window.innerHeight - 60, dragStart.value.top + e.clientY - dragStart.value.y)),
  }
}
function endDrag() {
  dragging.value = false
}
window.addEventListener('pointermove', onDrag)
window.addEventListener('pointerup', endDrag)
onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onDrag)
  window.removeEventListener('pointerup', endDrag)
})

function menu(e: MouseEvent) {
  ui.menu = null
  void import('@tauri-apps/api/webviewWindow').then(({ getCurrentWebviewWindow }) => void getCurrentWebviewWindow())
  openMenu(e, [
    { label: '隐藏桌面歌词', action: () => (settings.desktopLyric = false) },
    { label: '锁定歌词', checked: settings.desktopLyricLocked, defer: true, action: () => (settings.desktopLyricLocked = !settings.desktopLyricLocked) },
    { label: '双行歌词', checked: settings.desktopLyricDual, defer: true, action: () => (settings.desktopLyricDual = !settings.desktopLyricDual) },
  ])
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="desktop-lyric"
      :class="{ locked: settings.desktopLyricLocked, dragging }"
      :style="{ left: pos.left + 'px', top: pos.top + 'px', fontSize: font, opacity }"
      @pointerdown="startDrag"
      @contextmenu="menu"
    >
      <div v-if="!settings.desktopLyricLocked" class="tools">
        <button title="锁定" @click.stop="settings.desktopLyricLocked = true"><Icon name="lock" :size="13" /></button>
        <button title="隐藏" @click.stop="settings.desktopLyric = false"><Icon name="x" :size="13" /></button>
      </div>
      <div class="line current ellipsis">{{ line?.text || (player.lyric.loading ? '加载歌词中…' : '暂无歌词') }}</div>
      <div v-if="nextLine" class="line next ellipsis">{{ nextLine.text }}</div>
    </div>
  </Teleport>
</template>

<style scoped>
.desktop-lyric {
  position: fixed;
  z-index: 999;
  min-width: 240px;
  max-width: min(860px, calc(100vw - 40px));
  padding: 8px 14px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.24);
  backdrop-filter: blur(8px);
  color: #fff;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
  cursor: move;
  user-select: none;
}
.desktop-lyric.locked {
  cursor: default;
  pointer-events: none;
}
.tools {
  position: absolute;
  right: 4px;
  top: -28px;
  display: none;
  gap: 4px;
}
.desktop-lyric:hover .tools {
  display: flex;
}
.tools button {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  display: grid;
  place-items: center;
}
.line {
  line-height: 1.5;
  font-weight: 600;
}
.line.current {
  color: var(--accent);
}
.line.next {
  opacity: 0.85;
  font-weight: 400;
}
</style>
