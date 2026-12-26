<script setup lang="ts">
import { computed } from 'vue'
import { stats } from '../stores/stats'
import { SOURCE_NAMES } from '../lib/types'
import type { MusicInfo, SongSource } from '../lib/types'
import { playList } from '../stores/player'
import { library } from '../stores/library'
import { topSongs as topSongsFromStats } from '../stores/stats'
import Cover from '../components/Cover.vue'
import Icon from '../components/Icon.vue'
import SongTable from '../components/SongTable.vue'

const fmt = (ms: number) => {
  const h = Math.floor(ms / 3600000)
  const m = Math.round((ms % 3600000) / 60000)
  return h ? `${h} 小时 ${m} 分` : `${m} 分钟`
}
const topSongs = computed(() => topSongsFromStats(15))
const topArtists = computed(() => [...stats.artists.entries()].sort((a, b) => b[1].ms - a[1].ms).slice(0, 12))
const bySource = computed(() =>
  [...stats.sources.entries()].sort((a, b) => b[1].ms - a[1].ms).map(([k, v]) => ({ key: k, ...v })),
)
function play(songs: MusicInfo[]) {
  void playList(songs, 0)
}
</script>

<template>
  <div class="page">
    <h1 class="page-title">听歌统计</h1>
    <div class="cards">
      <div class="card">
        <div class="k">累计播放</div>
        <div class="v">{{ stats.total.count.toLocaleString() }} 首</div>
        <div class="s">{{ fmt(stats.total.ms) }}</div>
      </div>
      <div class="card">
        <div class="k">最近播放</div>
        <div class="v">{{ library.recent.length }} 首</div>
        <div class="s">{{ library.recent.length ? library.recent[0].name : '—' }}</div>
      </div>
      <div class="card">
        <div class="k">喜欢的音乐</div>
        <div class="v">{{ library.liked.list.length }} 首</div>
        <div class="s">最多听 {{ topSongs.length ? topSongs[0].song.name : '—' }}</div>
      </div>
      <div class="card">
        <div class="k">收听平台</div>
        <div class="v">{{ bySource.length }} 个</div>
        <div class="s">{{ bySource.length ? SOURCE_NAMES[bySource[0].key as SongSource] : '—' }}</div>
      </div>
    </div>

    <h2 class="section-title">听歌排行</h2>
    <SongTable v-if="topSongs.length" :songs="topSongs.map(x => x.song)" show-source />
    <div v-else class="empty"><b>还没有统计数据</b>播放几首歌后这里会显示排行。</div>

    <h2 class="section-title">歌手</h2>
    <div v-if="topArtists.length" class="grid">
      <button v-for="[name, v] in topArtists" :key="name" class="artist-card" @click="play(v.songs)">
        <Cover :src="v.songs[0]?.meta.picUrl" :source="v.songs[0]?.source" :px="300" :radius="999" :seed="name" icon="user" />
        <div class="a-name ellipsis">{{ name }}</div>
        <div class="a-sub">{{ v.count.toLocaleString() }} 次 · {{ fmt(v.ms) }}</div>
      </button>
    </div>
    <div v-else class="empty"><b>暂无歌手数据</b></div>

    <h2 class="section-title">平台</h2>
    <div v-if="bySource.length" class="bars">
      <div v-for="s in bySource" :key="s.key" class="bar">
        <div class="b-label">{{ SOURCE_NAMES[s.key as SongSource] }}</div>
        <div class="b-track"><div class="b-fill" :style="{ width: `${Math.max(4, Math.round((s.ms / stats.total.ms) * 100))}%` }" /></div>
        <div class="b-value">{{ s.count.toLocaleString() }} · {{ fmt(s.ms) }}</div>
      </div>
    </div>
    <div v-else class="empty"><b>暂无平台数据</b></div>
  </div>
</template>

<style scoped>
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 14px;
  margin-bottom: 12px;
}
.card {
  padding: 14px 18px;
  border-radius: 12px;
  background: var(--fill);
}
.k {
  font-size: 12px;
  color: var(--text-2);
}
.v {
  margin-top: 4px;
  font-size: 20px;
  font-weight: 700;
}
.s {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-3);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 16px;
  text-align: center;
}
.artist-card {
  padding: 0;
  background: none;
}
.artist-card:hover .a-name {
  color: var(--accent);
}
.a-name {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 500;
}
.a-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-3);
}
.bars {
  display: grid;
  gap: 10px;
  margin-top: 6px;
}
.bar {
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr) 130px;
  align-items: center;
  gap: 14px;
}
.b-label {
  font-size: 12.5px;
  font-weight: 600;
}
.b-track {
  height: 10px;
  border-radius: 6px;
  background: var(--fill);
  overflow: hidden;
}
.b-fill {
  height: 100%;
  border-radius: 6px;
  background: var(--accent);
}
.b-value {
  font-size: 12px;
  color: var(--text-3);
  text-align: right;
}
</style>
