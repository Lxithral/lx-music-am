<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { isTauri } from './lib/api'
import { importAudioFiles } from './lib/importer'
import Sidebar from './components/Sidebar.vue'
import TopBar from './components/TopBar.vue'
import NowPlaying from './components/NowPlaying.vue'
import LyricsView from './components/LyricsView.vue'
import QueuePanel from './components/QueuePanel.vue'
import ContextMenu from './components/ContextMenu.vue'
import Toasts from './components/Toasts.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import PromptDialog from './components/PromptDialog.vue'
import SoundEffects from './components/SoundEffects.vue'
import ImportPlaylist from './components/ImportPlaylist.vue'
import EditInfo from './components/EditInfo.vue'
import Icon from './components/Icon.vue'
import DesktopLyric from './components/DesktopLyric.vue'
import MiniPlayer from './components/MiniPlayer.vue'
import CommandPalette from './components/CommandPalette.vue'
import { ui } from './stores/ui'
import { settings } from './stores/settings'
import { installSoftHotkeys, syncGlobalHotkeys } from './lib/hotkeys'
import { startI18n } from './lib/i18n'
import { initSoundEffects } from './lib/soundEngine'

const route = useRoute()
const router = useRouter()
const content = ref<HTMLElement>()
const scrollMemo = new Map<string, number>()
let lastPath = route.fullPath
const dragActive = ref(false)
const dropList = ref<string | null>(null)
let unlistenDrop: (() => void) | null = null
const sideOpen = computed(() => !!ui.sidePanel && (ui.sidePanel !== 'lyrics' || settings.showLyricPanel))
const blockNativeMenu = (e: MouseEvent) => {
  const target = e.target instanceof Element ? e.target : null
  if (!target?.closest('input, textarea, [contenteditable="true"]')) e.preventDefault()
}

function dropTargetAt(x: number, y: number): HTMLElement | null {
  const el = document.elementFromPoint(x, y)
  return (el?.closest?.('[data-drop-list]') as HTMLElement | null) ?? null
}
function highlight(target: HTMLElement | null) {
  document.querySelectorAll('[data-drop-active]').forEach(n => n.removeAttribute('data-drop-active'))
  if (target) target.setAttribute('data-drop-active', '')
  dropList.value = target?.dataset.dropList ?? null
}
function resetDrag() {
  dragActive.value = false
  dropList.value = null
  document.querySelectorAll('[data-drop-active]').forEach(n => n.removeAttribute('data-drop-active'))
}
async function setupDragDrop() {
  if (!isTauri) return
  try {
    const { getCurrentWebview } = await import('@tauri-apps/api/webview')
    unlistenDrop = await getCurrentWebview().onDragDropEvent(event => {
      const p = event.payload
      if (p.type === 'leave') {
        resetDrag()
        return
      }
      if (p.type === 'drop') {
        const dpr = window.devicePixelRatio || 1
        const target = dropTargetAt(p.position.x / dpr, p.position.y / dpr)
        const into = target?.dataset.dropList ?? null
        resetDrag()
        void importAudioFiles(p.paths ?? [], into)
        return
      }
      // enter / over
      dragActive.value = true
      const dpr = window.devicePixelRatio || 1
      highlight(dropTargetAt(p.position.x / dpr, p.position.y / dpr))
    })
  } catch (err) {
    console.warn('drag-drop unavailable', err)
  }
}

watch(
  () => route.fullPath,
  async path => {
    if (content.value) scrollMemo.set(lastPath, content.value.scrollTop)
    lastPath = path
    await nextTick()
    requestAnimationFrame(() => {
      if (content.value) content.value.scrollTop = scrollMemo.get(path) ?? 0
    })
  },
)

onMounted(() => {
  startI18n()
  initSoundEffects()
  void setupDragDrop()
  installSoftHotkeys()
  void syncGlobalHotkeys()
  watch(
    () => [settings.globalHotkeys, settings.globalHotkeyMap],
    () => void syncGlobalHotkeys(),
    { deep: true },
  )
  window.addEventListener('blur', () => document.documentElement.classList.add('window-blurred'))
  window.addEventListener('focus', () => document.documentElement.classList.remove('window-blurred'))
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      ui.commandPalette = !ui.commandPalette
    }
  })
  window.addEventListener('contextmenu', blockNativeMenu)
  // Tauri keeps rendering the webview while the window is minimised or hidden;
  // flag it so the ambient cover animation can stop instead of burning GPU.
  const syncHidden = () => document.documentElement.classList.toggle('window-hidden', document.hidden)
  document.addEventListener('visibilitychange', syncHidden)
  syncHidden()
  // Dismiss any focused text field on navigation: on touch-enabled machines the
  // Windows touch keyboard otherwise stays docked over the freshly opened page.
  router.afterEach(() => (document.activeElement as HTMLElement | null)?.blur?.())
})
onUnmounted(() => {
  unlistenDrop?.()
  window.removeEventListener('contextmenu', blockNativeMenu)
})
</script>

<template>
  <div class="app">
    <Sidebar />
    <div class="main">
      <TopBar />
      <div class="main-row">
        <main ref="content" class="content">
          <RouterView v-slot="{ Component, route: r }">
            <KeepAlive :max="10">
              <component :is="Component" :key="r.fullPath" />
            </KeepAlive>
          </RouterView>
        </main>
        <Transition name="side">
          <aside v-if="sideOpen" class="side">
            <div class="side-inner">
              <div class="side-head">
                <span>{{ ui.sidePanel === 'lyrics' ? '歌词' : '待播歌单' }}</span>
                <button v-if="ui.sidePanel === 'lyrics'" class="expand" title="全屏" @click="ui.nowPlaying = true">
                  <Icon name="maximize" :size="14" />
                </button>
              </div>
              <Transition name="panel-swap" mode="out-in">
                <LyricsView v-if="ui.sidePanel === 'lyrics'" compact />
                <QueuePanel v-else />
              </Transition>
            </div>
          </aside>
        </Transition>
      </div>
    </div>
    <NowPlaying />
    <ContextMenu />
    <Toasts />
    <ConfirmDialog />
    <PromptDialog />
    <SoundEffects />
    <ImportPlaylist />
    <EditInfo />
    <DesktopLyric />
    <MiniPlayer />
    <CommandPalette />
    <Transition name="drop">
      <div v-if="dragActive" class="drop-overlay">
        <div class="drop-card">
          <Icon :name="dropList ? 'plus' : 'download'" :size="38" />
          <b>{{ dropList ? '松手添加到这个歌单' : '松手导入音乐' }}</b>
          <span v-if="dropList">文件会复制到本地音乐文件夹，并加入这个歌单</span>
          <span v-else>音频文件加入「导入的音乐」，文件夹会变成一个歌单</span>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.app {
  height: 100%;
  display: flex;
  background: var(--bg);
}
.main {
  flex: 1;
  min-width: 0;
  background: var(--bg);
  display: flex;
  flex-direction: column;
}
.main-row {
  flex: 1;
  min-height: 0;
  display: flex;
}
.content {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}
.side {
  width: 320px;
  flex: none;
  overflow: hidden;
  border-left: 1px solid var(--sep);
  background: var(--bg);
}
.side-inner {
  width: 320px;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.side-head {
  height: 44px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px 0 20px;
  font-weight: 700;
  font-size: 15px;
}
.side-inner > :last-child {
  flex: 1;
  min-height: 0;
}
.expand {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  color: var(--text-2);
}
.expand:hover {
  background: var(--fill);
}
.side-enter-active,
.side-leave-active {
  transition: width 0.34s var(--ease-spring), opacity 0.26s ease, filter 0.3s ease;
}
.side-enter-from,
.side-leave-to {
  width: 0;
  opacity: 0;
  filter: blur(10px);
}
.drop-overlay {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--bg) 72%, transparent);
  backdrop-filter: blur(6px);
  pointer-events: none;
}
.drop-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 34px 46px;
  border-radius: 18px;
  background: var(--bg-elev);
  box-shadow: var(--shadow-pop), inset 0 0 0 2px var(--accent);
  color: var(--accent);
  text-align: center;
  max-width: 420px;
}
.drop-card b {
  font-size: 17px;
  color: var(--text);
}
.drop-card span {
  font-size: 12.5px;
  color: var(--text-2);
  line-height: 1.5;
}
.drop-enter-active,
.drop-leave-active {
  transition: opacity 0.18s ease;
}
.drop-enter-from,
.drop-leave-to {
  opacity: 0;
}

</style>
