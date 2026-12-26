<script setup lang="ts">
import { computed, ref } from 'vue'
import { api } from '../lib/api'
import { QUALITY_NAMES, SOURCE_NAMES } from '../lib/types'
import type { DownloadTask } from '../lib/types'
import { activeDownloads, cancelWaitingDownloads, clearDownloads, downloadState, openDownloadFolder, refreshDownloads, retryDownload, waitingDownloads } from '../stores/download'
import { playList } from '../stores/player'
import { toast } from '../stores/ui'
import Cover from '../components/Cover.vue'
import Icon from '../components/Icon.vue'

const tasks = computed(() => downloadState.tasks)
const running = computed(() => activeDownloads())
const waiting = computed(() => waitingDownloads())

type TabId = 'all' | 'running' | 'done' | 'error'
const tab = ref<TabId>('all')
const tabs: { id: TabId; label: string }[] = [
  { id: 'all', label: '所有任务' },
  { id: 'running', label: '正在下载' },
  { id: 'done', label: '下载完成' },
  { id: 'error', label: '出错' },
]
const shown = computed(() => {
  if (tab.value === 'all') return tasks.value
  if (tab.value === 'running') return tasks.value.filter(t => t.state === 'waiting' || t.state === 'running')
  if (tab.value === 'done') return tasks.value.filter(t => t.state === 'done')
  return tasks.value.filter(t => t.state === 'error' || t.state === 'skipped')
})

const stateText: Record<DownloadTask['state'], string> = {
  waiting: '排队中',
  running: '下载中',
  done: '已完成',
  error: '下载失败',
  skipped: '已存在，跳过',
}

function percent(t: DownloadTask) {
  if (t.state !== 'running' || !t.total) return 0
  return Math.min(100, Math.round((t.done / t.total) * 100))
}
function sizeText(bytes: number) {
  if (!bytes) return ''
  const mb = bytes / 1024 / 1024
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`
}
async function reveal(t: DownloadTask) {
  if (!t.path) return
  try {
    await api.openPath(t.path, true)
  } catch (err) {
    toast(err instanceof Error ? err.message : String(err), 'error', 4000)
  }
}

/** Plays a finished download through the local library (the files live in a
 *  local folder, so tags come from the file itself). */
async function play(t: DownloadTask) {
  if (!t.path) return
  try {
    const song = await api.localSong(t.path)
    playList([song], 0)
  } catch (err) {
    toast(err instanceof Error ? err.message : String(err), 'error', 4000)
  }
}
</script>

<template>
  <div class="page">
    <div class="head">
      <h1 class="page-title">下载管理</h1>
      <div class="actions">
        <button v-if="waiting" class="pill-btn small ghost" @click="cancelWaitingDownloads()">取消等待中的 {{ waiting }} 首</button>
        <button class="pill-btn small ghost" @click="openDownloadFolder()"><Icon name="folder" :size="14" />下载文件夹</button>
        <button class="pill-btn small ghost" :disabled="running > 0" @click="refreshDownloads()"><Icon name="repeat" :size="14" />刷新</button>
        <button class="pill-btn small ghost" :disabled="!tasks.length" @click="clearDownloads()"><Icon name="trash" :size="14" />清除记录</button>
      </div>
    </div>

    <div class="tabs">
      <button v-for="t in tabs" :key="t.id" class="tab" :class="{ on: tab === t.id }" @click="tab = t.id">
        {{ t.label }}<span class="n">{{ t.id === 'all' ? tasks.length : t.id === 'running' ? tasks.filter(x => x.state === 'waiting' || x.state === 'running').length : t.id === 'done' ? tasks.filter(x => x.state === 'done').length : tasks.filter(x => x.state === 'error' || x.state === 'skipped').length }}</span>
      </button>
    </div>

    <div v-if="!shown.length" class="empty">
      <Icon name="download" :size="34" />
      <p>{{ tasks.length ? '这个分类里没有任务' : '还没有下载任务' }}</p>
      <p class="muted">在歌曲右键菜单或歌单里选择「下载」，文件会保存到设置里的下载文件夹。</p>
    </div>
    <div v-else class="list">
      <div v-for="t in shown" :key="t.id" class="task" :class="t.state">
        <Cover class="thumb" :src="t.pic" :source="t.source" :px="96" :radius="6" />
        <div class="meta">
          <div class="title">
            <span class="name">{{ t.name }}</span>
            <span v-if="t.singer" class="muted"> · {{ t.singer }}</span>
          </div>
          <div class="sub">
            <span class="tag">{{ SOURCE_NAMES[t.source] }}</span>
            <span class="tag">{{ QUALITY_NAMES[t.quality] }}</span>
            <span class="state">{{ stateText[t.state] }}</span>
            <span v-if="t.state === 'running' && t.total" class="muted">{{ sizeText(t.done) }} / {{ sizeText(t.total) }}</span>
          </div>
          <div v-if="t.error" class="error">{{ t.error }}</div>
        </div>
        <div v-if="t.state === 'running'" class="bar"><span :style="{ width: `${percent(t)}%` }" /></div>
        <template v-if="t.state === 'done' && t.path">
          <button class="reveal" title="播放" @click="play(t)"><Icon name="play" :size="15" /></button>
          <button class="reveal" title="在文件夹中显示" @click="reveal(t)"><Icon name="folder" :size="15" /></button>
        </template>
        <button v-if="t.state === 'error'" class="reveal" title="重试" @click="retryDownload(t)"><Icon name="refresh" :size="15" /></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 16px;
  margin: 0 0 18px;
}
.head .page-title {
  margin: 0;
  white-space: nowrap;
}
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 14px;
}
.tab {
  height: 28px;
  padding: 0 12px;
  border-radius: 14px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--fill);
  color: var(--text);
  font-size: 12.5px;
  white-space: nowrap;
}
.tab:hover {
  background: var(--fill-strong);
}
.tab.on {
  background: var(--text);
  color: var(--bg);
}
.tab .n {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  display: inline-grid;
  place-items: center;
  background: var(--fill-strong);
  color: var(--text-2);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.tab.on .n {
  background: color-mix(in srgb, var(--bg) 22%, transparent);
  color: inherit;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-left: auto;
}
.actions .pill-btn {
  flex: none;
  white-space: nowrap;
}
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 64px 20px;
  color: var(--text-3);
  text-align: center;
}
.empty p {
  margin: 0;
}
.list {
  border-radius: 10px;
  background: var(--row-alt);
  box-shadow: inset 0 0 0 1px var(--sep);
  overflow: hidden;
}
.task {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  position: relative;
}
.task + .task {
  border-top: 1px solid var(--sep);
}
.thumb {
  width: 40px;
  flex: none;
}
.meta {
  flex: 1;
  min-width: 0;
}
.title {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.name {
  font-weight: 600;
}
.sub {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-2);
}
.tag {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--fill);
  font-size: 11px;
}
.state {
  font-size: 12px;
}
.task.done .state {
  color: #1f9d48;
}
.task.error .state {
  color: #e5383b;
}
.error {
  margin-top: 4px;
  font-size: 12px;
  color: #e5383b;
  user-select: text;
}
.bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--fill);
}
.bar span {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.4s ease;
}
.reveal {
  width: 30px;
  height: 30px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  color: var(--text-2);
}
.reveal:hover {
  background: var(--fill);
}
</style>
