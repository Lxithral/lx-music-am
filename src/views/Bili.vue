<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { api, openExternal } from '../lib/api'
import type { BiliPage, BiliSearchItem, BiliTask, BiliVideo } from '../lib/types'
import { bili, changeDir, clearTasks, loadDir, playTask, refreshTasks, startDownload } from '../stores/bili'
import DlState from '../components/DlState.vue'
import Icon from '../components/Icon.vue'
import { toast } from '../stores/ui'

const LINK = /b23\.tv|bili(?:22|23|33|2233)\.cn|bilibili\.com|\b[Bb][Vv]1[0-9A-Za-z]{9}\b/

const input = ref<HTMLInputElement>()
const text = ref('')
const focused = ref(false)
const busy = ref(false)
const error = ref('')
const video = ref<BiliVideo | null>(null)
const results = ref<BiliSearchItem[]>([])
const keyword = ref('')
const page = ref(1)
const pages = ref(0)
const total = ref(0)
const more = ref(false)
let seq = 0
const streamUrl = ref('')
const streamTitle = ref('')
const streamLoading = ref(false)
const audioEl = ref<HTMLAudioElement | null>(null)

async function preview(item: BiliSearchItem, page = 1) {
  streamLoading.value = true
  try {
    const s = await api.biliAudioUrl(item.bvid, page)
    streamUrl.value = s.url
    streamTitle.value = `${s.title}${s.page > 1 ? ` P${s.page}` : ''}`
    await nextTick()
    void audioEl.value?.play()
  } catch (err) {
    toast(err instanceof Error ? err.message : String(err), 'error', 4000)
  } finally {
    streamLoading.value = false
  }
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const multi = computed(() => (video.value?.pages.length ?? 0) > 1)
const finished = computed(() => bili.tasks.some(t => t.state === 'done' || t.state === 'error'))
const idle = computed(() => !video.value && !results.value.length && !bili.tasks.length && !busy.value && !error.value)

const taskFor = (bvid: string, p: number) => bili.tasks.find(t => t.id === `${bvid}-${p}`)
/** The single-part video's task, for the header button. */
const mainTask = computed(() => (video.value && !multi.value ? taskFor(video.value.bvid, video.value.pages[0]?.page ?? 1) : undefined))
const mainLabel = computed(() => {
  const t = mainTask.value
  if (t?.state === 'done') return '播放'
  if (t?.state === 'running') return t.total ? `下载中 ${Math.floor((t.done * 100) / t.total)}%` : '下载中'
  if (t?.state === 'queued') return '等待下载'
  return '下载音频'
})

async function go() {
  const t = text.value.trim()
  if (!t || busy.value) return
  const my = ++seq
  busy.value = true
  error.value = ''
  try {
    const r = await api.biliFind(t)
    if (my !== seq) return
    if (r.kind === 'video') {
      video.value = r.video
      results.value = []
    } else {
      video.value = null
      results.value = r.result.items
      keyword.value = r.keyword
      page.value = r.result.page
      pages.value = r.result.pages
      total.value = r.result.total
      if (!results.value.length) error.value = `没有找到与「${r.keyword}」相关的视频。`
    }
  } catch (e) {
    if (my === seq) error.value = msg(e)
  } finally {
    if (my === seq) busy.value = false
  }
}

function onPaste() {
  // A pasted link (or share text) goes straight through; typed keywords wait for Return.
  setTimeout(() => LINK.test(text.value) && go())
}

function clear() {
  seq++
  text.value = ''
  error.value = ''
  busy.value = false
  video.value = null
  results.value = []
  input.value?.focus()
}

async function open(item: BiliSearchItem) {
  if (video.value?.bvid === item.bvid) return
  const my = ++seq
  busy.value = true
  error.value = ''
  try {
    const v = await api.biliVideo(item.bvid)
    if (my !== seq) return
    video.value = v
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (e) {
    if (my === seq) error.value = msg(e)
  } finally {
    if (my === seq) busy.value = false
  }
}

async function loadMore() {
  if (more.value || page.value >= pages.value) return
  more.value = true
  try {
    const r = await api.biliSearch(keyword.value, page.value + 1)
    const have = new Set(results.value.map(x => x.bvid))
    results.value.push(...r.items.filter(x => !have.has(x.bvid)))
    page.value = r.page
    pages.value = r.pages
  } catch (e) {
    error.value = msg(e)
  } finally {
    more.value = false
  }
}

function mainAction() {
  const v = video.value
  if (!v) return
  const t = mainTask.value
  if (t?.state === 'done') void playTask(t)
  else if (!t || t.state === 'error') void startDownload(v.bvid)
}

function downloadAll() {
  const v = video.value
  if (!v) return
  const todo = v.pages.filter(p => !taskFor(v.bvid, p.page) || taskFor(v.bvid, p.page)?.state === 'error')
  if (todo.length) void startDownload(v.bvid, todo.map(p => p.page))
}

const dlPart = (p: BiliPage) => video.value && startDownload(video.value.bvid, [p.page])
const retry = (t: BiliTask) => startDownload(t.bvid, [t.page])

/** Bilibili's image service crops to size; the original is the fallback. */
const thumb = (url: string, w: number, h: number) => (url ? `${url}@${w}w_${h}h_1c.jpg` : '')
function fallback(e: Event, url: string) {
  const img = e.target as HTMLImageElement
  if (url && img.src !== url) img.src = url
}

function clock(s: number) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
function count(n: number) {
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`
  return String(n)
}
function status(t: BiliTask) {
  if (t.state === 'running') {
    return t.total ? `${Math.floor((t.done * 100) / t.total)}% · ${(t.done / 1e6).toFixed(1)} / ${(t.total / 1e6).toFixed(1)} MB` : '下载中…'
  }
  if (t.state === 'queued') return '等待下载…'
  if (t.state === 'done') return `${t.owner}${t.existed ? ' · 之前已下载' : t.quality ? ` · ${t.quality}` : ''}`
  return t.error ?? '下载失败'
}
const short = (dir: string) => dir.replace(/^\/Users\/[^/]+/, '~').replace(/^[A-Za-z]:\\Users\\[^\\]+/, '~')

onMounted(() => {
  void refreshTasks()
  void loadDir()
  input.value?.focus()
})
</script>

<template>
  <div class="page">
    <h1 class="page-title">B站下载</h1>
    <div v-if="streamTitle" class="preview-bar">
      <span class="ellipsis">{{ streamTitle }}</span>
      <audio v-if="streamUrl" ref="audioEl" :src="streamUrl" controls />
    </div>
    <form class="field" :class="{ focused }" @submit.prevent="go">
      <Icon name="search" :size="15" :stroke="2" />
      <input
        ref="input"
        v-model="text"
        placeholder="粘贴 B站链接或分享文字，或输入关键词"
        spellcheck="false"
        @focus="focused = true"
        @blur="focused = false"
        @paste="onPaste"
        @keydown.esc="clear"
      />
      <span v-if="busy" class="spin" />
      <button v-else-if="text" type="button" class="clear" title="清除" @click="clear"><Icon name="x" :size="8" :stroke="3.2" /></button>
    </form>
    <p v-if="error" class="err">{{ error }}</p>

    <template v-if="video">
      <header class="hdr">
        <div class="art">
          <img :src="thumb(video.pic, 640, 400)" referrerpolicy="no-referrer" alt="" @error="fallback($event, video.pic)" />
        </div>
        <div class="info">
          <h2 class="title">{{ video.title }}</h2>
          <div class="sub">{{ video.owner }}</div>
          <div class="meta">
            哔哩哔哩 · {{ multi ? `${video.pages.length} 个分P · ` : '' }}{{ clock(video.duration) }} · {{ video.bvid }}
          </div>
          <div class="btns">
            <button
              v-if="!multi"
              class="pill-btn"
              :disabled="mainTask?.state === 'queued' || mainTask?.state === 'running'"
              @click="mainAction"
            >
              <Icon :name="mainTask?.state === 'done' ? 'play' : 'download'" :size="15" :stroke="2" />{{ mainLabel }}
            </button>
            <button v-else class="pill-btn" @click="downloadAll"><Icon name="download" :size="15" :stroke="2" />全部下载</button>
            <button class="pill-btn ghost" :disabled="streamLoading" @click="preview({ bvid: video.bvid, title: video.title, author: video.owner, pic: video.pic, duration: video.duration, play: 0 }, video.pages[0]?.page ?? 1)">
              <span v-if="streamLoading" class="spin" /><Icon v-else name="play" :size="14" />试听
            </button>
            <button class="round" title="在浏览器中打开" @click="openExternal(`https://www.bilibili.com/video/${video.bvid}`)">
              <Icon name="link" :size="16" />
            </button>
          </div>
        </div>
      </header>
      <div v-if="multi" class="table parts">
        <div class="trow head"><div class="c-num" /><div>分P</div><div class="c-time">时长</div><div /></div>
        <div v-for="p in video.pages" :key="p.cid" class="trow" @dblclick="dlPart(p)">
          <div class="c-num">{{ p.page }}</div>
          <div class="name ellipsis" :title="p.part">{{ p.part || video.title }}</div>
          <div class="c-time">{{ clock(p.duration) }}</div>
          <DlState :task="taskFor(video.bvid, p.page)" @download="dlPart(p)" @play="playTask(taskFor(video!.bvid, p.page)!)" />
        </div>
      </div>
    </template>

    <section v-if="results.length" class="block">
      <h2 class="section-title">视频<span class="count">「{{ keyword }}」· {{ total > 999 ? '1000+' : total }} 个结果</span></h2>
      <div class="table results">
        <div class="trow head"><div /><div>标题</div><div>UP主</div><div class="c-num r">播放</div><div class="c-time">时长</div><div /></div>
        <div v-for="r in results" :key="r.bvid" class="trow" :class="{ sel: video?.bvid === r.bvid }" @click="open(r)">
          <img class="thumb" :src="thumb(r.pic, 160, 100)" referrerpolicy="no-referrer" loading="lazy" alt="" @error="fallback($event, r.pic)" />
          <div class="name ellipsis" :title="r.title">{{ r.title }}</div>
          <div class="sub2 ellipsis">{{ r.author }}</div>
          <div class="c-num r">{{ count(r.play) }}</div>
          <div class="c-time">{{ clock(r.duration) }}</div>
          <DlState :task="taskFor(r.bvid, 1)" @download="startDownload(r.bvid)" @play="playTask(taskFor(r.bvid, 1)!)" />
        </div>
      </div>
      <div class="foot">
        <span v-if="more" class="spin" />
        <button v-else-if="page < pages" class="more" @click="loadMore">显示更多</button>
      </div>
    </section>

    <section v-if="bili.tasks.length" class="block">
      <h2 class="section-title">
        下载<span class="grow" />
        <button v-if="finished" class="link" @click="clearTasks">清除已完成</button>
      </h2>
      <div class="table downloads">
        <div v-for="t in bili.tasks" :key="t.id" class="trow" @dblclick="t.state === 'done' && playTask(t)">
          <img class="thumb" :src="thumb(t.pic, 160, 100)" referrerpolicy="no-referrer" alt="" @error="fallback($event, t.pic)" />
          <div class="two">
            <div class="name ellipsis" :title="t.title">{{ t.title }}</div>
            <div class="sub2 ellipsis" :class="{ bad: t.state === 'error' }" :title="t.error ?? t.tagError ?? ''">{{ status(t) }}</div>
          </div>
          <DlState :task="t" @download="retry(t)" @play="playTask(t)" />
        </div>
      </div>
    </section>

    <div v-if="idle" class="empty">
      <b>从 B站找音乐</b>
      粘贴视频链接或 App 里分享出来的整段文字，或者输入关键词搜索。<br />只下载音频，下载好的歌在「本地音乐」里播放。
    </div>

    <p class="where">
      下载的音频保存在 <span :title="bili.dir">{{ short(bili.dir) }}</span>，也会出现在
      <RouterLink to="/library/local">本地音乐</RouterLink> 里。
      <button class="link" @click="changeDir">更改位置</button>
    </p>
  </div>
</template>

<style scoped>
.preview-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 0 14px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--fill);
}
.preview-bar span {
  min-width: 0;
  font-size: 12.5px;
  color: var(--text-2);
}
.preview-bar audio {
  height: 30px;
}
.field {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 640px;
  height: 36px;
  padding: 0 10px 0 12px;
  border-radius: 10px;
  background: var(--fill);
  color: var(--text-2);
  transition: box-shadow 0.15s, background 0.15s;
}
.field.focused {
  background: var(--bg-elev);
  box-shadow: 0 0 0 3.5px var(--accent-soft), 0 0 0 1px var(--accent);
}
.field input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: none;
  font: inherit;
  font-size: 14px;
  color: var(--text);
  user-select: text;
}
.field input::placeholder {
  color: var(--text-3);
}
.field .spin {
  width: 15px;
  height: 15px;
}
.clear {
  width: 16px;
  height: 16px;
  flex: none;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--text-3);
  color: var(--bg);
}
.err {
  margin: 10px 2px 0;
  font-size: 12.5px;
  color: #e5383b;
  word-break: break-word;
}

/* Video header, like an album page. */
.hdr {
  display: flex;
  gap: 28px;
  align-items: flex-end;
  margin: 30px 0 26px;
}
.art {
  width: 320px;
  flex: none;
  aspect-ratio: 16 / 10;
  border-radius: 10px;
  overflow: hidden;
  background: var(--placeholder);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.1);
}
.art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.info {
  flex: 1;
  min-width: 0;
  padding-bottom: 4px;
}
.title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.sub {
  margin-top: 4px;
  font-size: 20px;
  font-weight: 500;
  color: var(--accent);
}
.meta {
  margin-top: 6px;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--text-2);
  text-transform: uppercase;
}
.btns {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 18px;
}
.btns .pill-btn {
  min-width: 112px;
}
.pill-btn:disabled {
  opacity: 0.55;
  pointer-events: none;
}
.round {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--accent);
  background: var(--fill);
}
.round:hover {
  background: var(--fill-strong);
}

/* Tables, like the song lists. */
.block {
  margin-top: 8px;
}
.section-title .count {
  margin-left: 10px;
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--text-3);
}
.section-title .grow {
  flex: 1;
}
.trow {
  display: grid;
  align-items: center;
  column-gap: 14px;
  height: 50px;
  padding: 0 10px;
  border-radius: 7px;
}
.trow:nth-child(odd):not(.head) {
  background: var(--row-alt);
}
.trow:not(.head):hover {
  background: var(--row-hover);
}
.trow.head {
  height: 30px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-3);
  border-bottom: 1px solid var(--sep);
  border-radius: 0;
  margin-bottom: 4px;
}
.trow.sel,
.trow.sel:hover {
  background: var(--accent);
  color: #fff;
}
.trow.sel .sub2,
.trow.sel .c-num,
.trow.sel .c-time,
.trow.sel :deep(.st) {
  color: rgba(255, 255, 255, 0.88);
}
.parts .trow {
  grid-template-columns: 28px minmax(0, 1fr) 56px 28px;
}
.results .trow {
  grid-template-columns: 64px minmax(0, 2.6fr) minmax(0, 1fr) 64px 56px 28px;
  cursor: default;
}
.downloads .trow {
  grid-template-columns: 64px minmax(0, 1fr) 28px;
  height: 54px;
}
.thumb {
  width: 64px;
  height: 40px;
  object-fit: cover;
  border-radius: 5px;
  background: var(--placeholder);
}
.name {
  font-size: 13px;
}
.sub2 {
  font-size: 12.5px;
  color: var(--text-2);
}
.sub2.bad {
  color: #e5383b;
}
.two {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.c-num,
.c-time {
  font-size: 12.5px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.c-num {
  text-align: center;
}
.c-num.r,
.c-time {
  text-align: right;
}
.foot {
  height: 54px;
  display: grid;
  place-items: center;
}
.more,
.link {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--accent);
}
.more:hover,
.link:hover {
  text-decoration: underline;
}
.empty {
  padding: 80px 0 40px;
}
.where {
  margin: 28px 2px 0;
  font-size: 12px;
  color: var(--text-3);
}
.where a {
  color: var(--text-2);
}
.where a:hover {
  color: var(--accent);
}
.where .link {
  margin-left: 6px;
  font-size: 12px;
}
</style>
