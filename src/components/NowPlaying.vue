<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { img, isTauri, nativeLights, platform } from '../lib/api'
import { fmtTime } from '../lib/format'
import { isLiked, toggleLike } from '../stores/library'
import { current, cycleRepeat, next, player, prev, seek, setSleepTimer, sleep, toggle, toggleShuffle } from '../stores/player'
import { settings } from '../stores/settings'
import { songMenu } from '../stores/songMenu'
import { openChoiceMenu, openMenu, ui } from '../stores/ui'
import { QUALITY_NAMES, SOURCE_NAMES } from '../lib/types'
import ArtBackground from './ArtBackground.vue'
import Cover from './Cover.vue'
import Icon from './Icon.vue'
import LyricsView from './LyricsView.vue'
import QueuePanel from './QueuePanel.vue'
import Segmented from './Segmented.vue'
import Slider from './Slider.vue'
import TrafficLights from './TrafficLights.vue'
import WindowControls from './WindowControls.vue'

const router = useRouter()
const tab = ref<'lyrics' | 'queue'>('lyrics')
const scrub = ref<number | null>(null)
const shown = computed(() => scrub.value ?? player.time)
const cover = computed(() => player.cover || current.value?.meta.picUrl || '')
const bgSrc = computed(() => (cover.value && current.value ? img(cover.value, current.value.source, 300) : ''))
const hasLyrics = computed(() => player.lyric.loading || player.lyric.lines.length > 0)
const showLights = computed(() => !nativeLights && (platform !== 'windows' || settings.windowControls === 'left'))
const tabOptions = [
  { value: 'lyrics' as const, label: '歌词', icon: 'lyrics' },
  { value: 'queue' as const, label: '待播歌单', icon: 'queue' },
]
const speedOptions = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(value => ({ value, label: `${value}×` }))
const timerOptions = [
  { value: 0, label: '关闭定时停止' },
  { value: 15, label: '15 分钟后停止' },
  { value: 30, label: '30 分钟后停止' },
  { value: 60, label: '60 分钟后停止' },
  { value: 90, label: '90 分钟后停止' },
]
const timerTitle = computed(() => (sleep.minutes ? `定时停止：${sleep.minutes} 分钟后` : '定时停止'))
const fullscreen = ref(false)
let unlistenResize: (() => void) | undefined

function pickRate(e: MouseEvent) {
  openChoiceMenu(e, speedOptions, settings.playbackRate, value => (settings.playbackRate = value))
}
function pickTimer(e: MouseEvent) {
  const anchor = e.currentTarget instanceof Element ? e.currentTarget : null
  openMenu(
    e,
    [
      ...timerOptions.map(option => ({
        label: option.label,
        checked: sleep.minutes === option.value,
        defer: true,
        action: () => setSleepTimer(option.value),
      })),
      { divider: true, label: '' },
      {
        label: '播完当前歌曲后停止',
        checked: settings.stopAfterCurrent,
        defer: true,
        action: () => (settings.stopAfterCurrent = !settings.stopAfterCurrent),
      },
    ],
    { anchor },
  )
}

async function win() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  return getCurrentWindow()
}
async function refreshFullscreen() {
  if (!isTauri) return
  try {
    fullscreen.value = await (await win()).isFullscreen()
  } catch {
    /* window unavailable */
  }
}
async function toggleFullscreen() {
  if (!isTauri) return
  try {
    const w = await win()
    const next = !(await w.isFullscreen())
    await w.setFullscreen(next)
    fullscreen.value = next
  } catch (err) {
    console.warn('fullscreen', err)
  }
}
async function exitFullscreen() {
  if (!isTauri) return
  try {
    const w = await win()
    if (await w.isFullscreen()) await w.setFullscreen(false)
    fullscreen.value = false
  } catch {
    /* window unavailable */
  }
}
watch(
  () => ui.nowPlaying,
  open => {
    if (open) void refreshFullscreen()
    else if (fullscreen.value) void exitFullscreen()
  },
)
onMounted(async () => {
  if (!isTauri) return
  try {
    unlistenResize = await (await win()).onResized(() => void refreshFullscreen())
  } catch {
    /* window unavailable */
  }
})
onBeforeUnmount(() => unlistenResize?.())

function searchArtist() {
  if (!current.value) return
  ui.nowPlaying = false
  router.push({ path: '/search', query: { q: current.value.singer.split('、')[0] } })
}
</script>

<template>
  <Transition name="np">
    <div v-if="ui.nowPlaying" class="np">
      <ArtBackground :src="bgSrc" />
      <div class="top" :class="{ 'native-lights': nativeLights, win: platform === 'windows' }" data-tauri-drag-region>
        <TrafficLights v-if="showLights" class="lights" />
        <button class="round" title="收起" @click="ui.nowPlaying = false"><Icon name="chevronDown" :size="18" :stroke="2.2" /></button>
        <button class="round" :title="fullscreen ? '退出全屏' : '全屏'" :aria-label="fullscreen ? '退出全屏' : '全屏'" @click="toggleFullscreen">
          <Icon :name="fullscreen ? 'fullscreenExit' : 'fullscreen'" :size="16" :stroke="1.9" />
        </button>
        <div class="spacer" data-tauri-drag-region />
        <button class="round text" :class="{ on: settings.playbackRate !== 1 }" title="播放倍速" @click="pickRate">{{ settings.playbackRate }}×</button>
        <button class="round" :class="{ on: sleep.minutes > 0 }" :title="timerTitle" @click="pickTimer"><Icon name="clock" :size="16" /></button>
        <div class="tabs"><Segmented v-model="tab" :options="tabOptions" light /></div>
        <WindowControls v-if="platform === 'windows' && settings.windowControls !== 'left'" light class="wc" />
      </div>

      <div v-if="current" class="body" :class="{ single: tab === 'lyrics' && !hasLyrics }">
        <section class="left">
          <div class="art" :class="{ paused: !player.playing }">
            <Cover :src="cover" :source="current.source" :px="800" :radius="12" eager />
          </div>
          <div class="info">
            <div class="txt">
              <div class="name ellipsis" :title="current.name">{{ current.name }}</div>
              <button class="artist ellipsis" @click="searchArtist">{{ current.singer }}</button>
            </div>
            <button class="round small" :class="{ liked: isLiked(current) }" title="喜欢" @click="toggleLike(current)">
              <Icon :name="isLiked(current) ? 'heartFill' : 'heart'" :size="16" />
            </button>
            <button class="round small" title="更多" @click="songMenu($event, [current], { router, nowPlaying: true })">
              <Icon name="ellipsis" :size="18" />
            </button>
          </div>
          <Slider
            light
            :thick="5"
            :value="shown"
            :max="player.duration"
            :buffered="player.buffered"
            @input="v => (scrub = v)"
            @change="v => { seek(v); scrub = null }"
          />
          <div class="times">
            <span>{{ fmtTime(shown) }}</span>
            <span class="badge">
              {{ SOURCE_NAMES[current.source] }}<template v-if="player.quality"> · {{ QUALITY_NAMES[player.quality] }}</template><template v-if="player.fallback && player.via"> · {{ player.via }}</template>
            </span>
            <span>-{{ fmtTime(Math.max(0, player.duration - shown)) }}</span>
          </div>
          <div class="ctrls">
            <button class="c sm" :class="{ on: settings.shuffle }" title="随机播放" @click="toggleShuffle"><Icon name="shuffle" :size="20" /></button>
            <button class="c" title="上一首" @click="prev()"><Icon name="prev" :size="34" /></button>
            <button class="c big" @click="toggle">
              <span v-if="player.loading && !player.playing" class="spin light" />
              <Icon v-else :name="player.playing ? 'pause' : 'play'" :size="44" />
            </button>
            <button class="c" title="下一首" @click="next()"><Icon name="next" :size="34" /></button>
            <button class="c sm" :class="{ on: settings.repeat !== 'off' }" title="循环" @click="cycleRepeat">
              <Icon :name="settings.repeat === 'one' ? 'repeat1' : 'repeat'" :size="20" />
            </button>
          </div>
          <div class="vol">
            <Icon name="volumeLow" :size="16" />
            <Slider light :thick="5" :value="settings.volume" :max="1" @input="v => (settings.volume = v)" />
            <Icon name="volume" :size="18" />
          </div>
          <div v-if="player.error" class="err">{{ player.error }}</div>
        </section>
        <section class="right">
          <Transition name="panel-swap" mode="out-in">
            <LyricsView v-if="tab === 'lyrics'" light />
            <QueuePanel v-else light />
          </Transition>
        </section>
      </div>
      <div v-else class="nothing">
        <p>没有在播放的歌曲</p>
        <button class="round" @click="ui.nowPlaying = false">
          <Icon name="chevronDown" :size="18" :stroke="2.2" /> 返回
        </button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.np {
  position: fixed;
  inset: 0;
  z-index: 100;
  color: #fff;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #222;
}
.top {
  position: relative;
  z-index: 2;
  height: var(--toolbar-h);
  flex: none;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 18px;
}
/* Empty playback page: readable on top of the artwork instead of inheriting the
   animated background's own colours. */
.nothing {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: rgba(255, 255, 255, 0.72);
  font-size: 15px;
}
.nothing button {
  color: rgba(255, 255, 255, 0.9);
}
.lights {
  margin-right: 4px;
}
/* Leave room for the native macOS traffic lights. */
.top.native-lights {
  padding-left: 84px;
}
.wc {
  height: var(--toolbar-h);
  margin-left: 10px;
  margin-right: -18px;
}
.spacer {
  flex: 1;
  align-self: stretch;
}
.round {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: rgba(255, 255, 255, 0.9);
  background: rgba(255, 255, 255, 0.12);
}
.round:hover {
  background: rgba(255, 255, 255, 0.2);
}
.round.small {
  width: 30px;
  height: 30px;
  flex: none;
}
.round.liked {
  color: #fff;
  background: rgba(255, 255, 255, 0.28);
}
.round.text {
  width: auto;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.round.on {
  background: rgba(255, 255, 255, 0.28);
}
.tabs {
  display: flex;
  align-items: center;
}
.body {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(300px, 0.9fr) minmax(0, 1.25fr);
  /* Keep the single row at the body height: the lyrics column must scroll inside
     itself instead of stretching the row and pushing the left column's volume
     row past the window edge in short (non-maximized) windows. */
  grid-template-rows: minmax(0, 1fr);
  gap: 5vw;
  padding: 0 6vw 0 7vw;
}
.body.single {
  grid-template-columns: 1fr;
  justify-items: center;
}
.body.single .right {
  display: none;
}
.left {
  align-self: center;
  min-height: 0;
  width: 100%;
  max-width: min(440px, 56vh, calc(100vh - 360px));
  justify-self: center;
  padding-bottom: 4vh;
}
.art {
  width: 100%;
  border-radius: 12px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.38), 0 4px 12px rgba(0, 0, 0, 0.2);
  transition: transform 0.6s var(--ease-spring), box-shadow 0.6s;
}
.art.paused {
  transform: scale(0.86);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.3);
}
.art :deep(.cover) {
  width: 100%;
}
.info {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 28px 0 14px;
}
.txt {
  flex: 1;
  min-width: 0;
}
.name {
  font-family: var(--font-display);
  font-size: 21px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.artist {
  display: block;
  max-width: 100%;
  font-size: 18px;
  color: rgba(255, 255, 255, 0.66);
  text-align: left;
}
.artist:hover {
  color: #fff;
  text-decoration: underline;
}
.times {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 6px;
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: rgba(255, 255, 255, 0.56);
}
.badge {
  font-size: 10.5px;
  padding: 1px 7px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.12);
}
.ctrls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 18px 4px 22px;
}
.c {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  color: #fff;
  transition: transform 0.15s, background 0.15s;
}
.c:hover {
  background: rgba(255, 255, 255, 0.1);
}
.c:active {
  transform: scale(0.9);
}
.c.big {
  width: 72px;
  height: 72px;
}
.c.sm {
  width: 40px;
  height: 40px;
  color: rgba(255, 255, 255, 0.6);
}
.c.sm.on {
  color: #fff;
  background: rgba(255, 255, 255, 0.18);
}
.spin.light {
  width: 34px;
  height: 34px;
  border-width: 3px;
  border-color: rgba(255, 255, 255, 0.25);
  border-top-color: #fff;
}
.vol {
  display: flex;
  align-items: center;
  gap: 12px;
  color: rgba(255, 255, 255, 0.7);
}
.vol :deep(.slider) {
  flex: 1;
}
.err {
  margin-top: 14px;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 12.5px;
  background: rgba(0, 0, 0, 0.25);
}
.right {
  min-height: 0;
  height: 100%;
}
.nothing {
  position: relative;
  flex: 1;
  display: grid;
  place-items: center;
  font-size: 17px;
  color: rgba(255, 255, 255, 0.7);
}
.np-enter-active,
.np-leave-active {
  transition: transform 0.5s var(--ease-spring), opacity 0.35s ease;
}
.np-enter-from,
.np-leave-to {
  transform: translateY(100%);
  opacity: 0.6;
}
@media (max-width: 860px) {
  .body {
    grid-template-columns: 1fr;
  }
  .right {
    display: none;
  }
}

</style>
