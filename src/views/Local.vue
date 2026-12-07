<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { addLocalDir, local, removeLocalDir, scanLocal } from '../stores/local'
import { playList, shufflePlay } from '../stores/player'
import SongTable from '../components/SongTable.vue'
import Icon from '../components/Icon.vue'

const filter = ref('')
const songs = computed(() => {
  const q = filter.value.trim().toLowerCase()
  if (!q) return local.songs
  return local.songs.filter(s => `${s.name} ${s.singer} ${s.meta.albumName}`.toLowerCase().includes(q))
})
const short = (dir: string) => dir.replace(/^\/Users\/[^/]+/, '~')

onMounted(() => {
  if (!local.scanned) void scanLocal()
})
</script>

<template>
  <div class="page">
    <h1 class="page-title">本地音乐</h1>
    <div class="bar">
      <button class="pill-btn" :disabled="!songs.length" @click="playList(songs, 0)"><Icon name="play" :size="14" />播放</button>
      <button class="pill-btn" :disabled="!songs.length" @click="shufflePlay(songs)"><Icon name="shuffle" :size="15" />随机播放</button>
      <button class="pill-btn ghost" @click="addLocalDir"><Icon name="plus" :size="14" :stroke="2.2" />添加文件夹</button>
      <button class="pill-btn ghost" :disabled="local.scanning || !local.dirs.length" @click="scanLocal">
        <span v-if="local.scanning" class="spin" />重新扫描
      </button>
      <input v-if="local.songs.length" v-model="filter" class="filter" placeholder="筛选歌名、歌手、专辑" spellcheck="false" />
    </div>
    <div v-if="local.dirs.length" class="dirs">
      <span v-for="d in local.dirs" :key="d" class="dir" :title="d">
        <span class="ellipsis">{{ short(d) }}</span>
        <button title="移除这个文件夹（不会删除文件）" @click="removeLocalDir(d)"><Icon name="x" :size="10" :stroke="2.4" /></button>
      </span>
      <span class="count">{{ local.songs.length }} 首</span>
    </div>

    <SongTable v-if="songs.length" :songs="songs" />
    <div v-else-if="local.error" class="empty"><b>扫描出错了</b>{{ local.error }}</div>
    <div v-else-if="local.scanning" class="empty"><span class="spin" /></div>
    <div v-else-if="!local.dirs.length" class="empty">
      <b>还没有添加音乐文件夹</b>
      添加一个放着 MP3、M4A、FLAC、WAV、OGG 的文件夹，里面的歌（包括子文件夹）都会出现在这里。同名的 .lrc 文件会作为歌词。
    </div>
    <div v-else-if="filter" class="empty"><b>没有匹配的歌</b></div>
    <div v-else class="empty"><b>这些文件夹里没有找到音频文件</b></div>
  </div>
</template>

<style scoped>
.bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.filter {
  margin-left: auto;
  width: 200px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--sep);
  border-radius: 8px;
  background: var(--fill);
  color: var(--text);
  font: inherit;
  font-size: 12px;
  outline: none;
  user-select: text;
}
.filter:focus {
  border-color: var(--accent);
}
.dirs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 16px;
}
.dir {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 360px;
  height: 24px;
  padding: 0 4px 0 10px;
  border-radius: 12px;
  background: var(--fill);
  font-size: 12px;
  color: var(--text-2);
}
.dir button {
  width: 18px;
  height: 18px;
  flex: none;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--text-3);
}
.dir button:hover {
  background: var(--fill-strong);
  color: var(--text);
}
.count {
  font-size: 12px;
  color: var(--text-3);
}
.pill-btn .spin {
  width: 12px;
  height: 12px;
}
</style>
