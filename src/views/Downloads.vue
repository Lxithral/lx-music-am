<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { SongTask } from '../lib/types'
import { QUALITY_NAMES } from '../lib/types'
import {
  cancelQueued, changeDownloadDir, clearDownloads, downloads, loadDownloadDir, playDownload, refreshDownloads, retryDownload, retrying,
} from '../stores/download'
import { settings } from '../stores/settings'
import Cover from '../components/Cover.vue'
import DlState from '../components/DlState.vue'

const RANK = { running: 0, error: 1, queued: 2, done: 3 }
/** Running first, then what failed, what waits, and the latest finished ones. */
const tasks = computed(() => {
  const list = downloads.tasks.map((t, i) => ({ t, i }))
  list.sort((a, b) => RANK[a.t.state] - RANK[b.t.state] || (a.t.state === 'done' ? b.i - a.i : a.i - b.i))
  return list.map(x => x.t)
})
const count = (s: SongTask['state']) => downloads.tasks.filter(t => t.state === s).length
const queued = computed(() => count('queued'))
const finished = computed(() => count('done') + count('error'))

function status(t: SongTask) {
  if (t.state === 'running') {
    return t.total ? `${Math.floor((t.done * 100) / t.total)}% · ${(t.done / 1e6).toFixed(1)} / ${(t.total / 1e6).toFixed(1)} MB` : '正在获取链接…'
  }
  if (t.state === 'queued') return '等待下载'
  if (retrying.has(t.id)) return '正在找其他平台的版本…'
  if (t.state === 'error') return t.error ?? '下载失败'
  const parts = [t.singer || '未知歌手']
  if (t.existed) parts.push('之前已下载')
  else if (t.quality) parts.push(QUALITY_NAMES[t.quality])
  if (t.tagError) parts.push('标签没写进去')
  return parts.join(' · ')
}
const short = (dir: string) => dir.replace(/^\/Users\/[^/]+/, '~').replace(/^[A-Za-z]:\\Users\\[^\\]+/, '~')

onMounted(() => {
  void refreshDownloads()
  void loadDownloadDir()
})
</script>

<template>
  <div class="page">
    <h1 class="page-title">歌曲下载</h1>
    <div class="bar">
      <label for="dl-q">下载音质</label>
      <select id="dl-q" v-model="settings.downloadQuality" class="text-input">
        <option v-for="(name, q) in QUALITY_NAMES" :key="q" :value="q">{{ name }}</option>
      </select>
      <span class="grow" />
      <button v-if="queued" class="link" @click="cancelQueued">取消等待中的 {{ queued }} 首</button>
      <button v-if="finished" class="link" @click="clearDownloads">清除已完成</button>
    </div>

    <div v-if="tasks.length" class="table">
      <div v-for="t in tasks" :key="t.id" class="trow" @dblclick="t.state === 'done' && playDownload(t)">
        <Cover class="thumb" :src="t.pic" :source="t.source" :px="96" :radius="5" />
        <div class="two">
          <div class="name ellipsis" :title="t.name">{{ t.name }}</div>
          <div class="sub ellipsis" :class="{ bad: t.state === 'error' && !retrying.has(t.id) }" :title="t.error ?? t.tagError ?? t.path ?? ''">{{ status(t) }}</div>
        </div>
        <DlState :task="retrying.has(t.id) ? { ...t, state: 'queued' } : t" @download="retryDownload(t)" @play="playDownload(t)" />
      </div>
    </div>
    <div v-else class="empty">
      <b>还没有下载</b>
      右键一首歌选「下载」，或在歌单、排行榜的「⋯」里选「下载全部」。
    </div>

    <p class="where">
      歌曲保存在 <span :title="downloads.dir">{{ short(downloads.dir) }}</span>，带封面和歌词，也会出现在
      <RouterLink to="/library/local">本地音乐</RouterLink> 里。
      <button class="link" @click="changeDownloadDir">更改位置</button>
    </p>
  </div>
</template>

<style scoped>
.bar {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
}
.bar label {
  color: var(--text-2);
}
.grow {
  flex: 1;
}
.trow {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) 28px;
  align-items: center;
  column-gap: 14px;
  height: 54px;
  padding: 0 10px;
  border-radius: 7px;
}
.trow:nth-child(odd) {
  background: var(--row-alt);
}
.trow:hover {
  background: var(--row-hover);
}
.thumb {
  width: 40px;
}
.two {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.name {
  font-size: 13px;
}
.sub {
  font-size: 12.5px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.sub.bad {
  color: #e5383b;
}
.link {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--accent);
}
.link:hover {
  text-decoration: underline;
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
