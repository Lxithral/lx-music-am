<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { addLocalDir, local, removeLocalDir, scanLocal } from '../stores/local'
import { playList, shufflePlay } from '../stores/player'
import SongTable from '../components/SongTable.vue'
import Icon from '../components/Icon.vue'

const filter = ref('')
const mode = ref<'songs' | 'artists' | 'albums'>('songs')
const selectedGroup = ref('')
const songs = computed(() => {
  const q = filter.value.trim().toLowerCase()
  if (!q) return local.songs
  return local.songs.filter(s => `${s.name} ${s.singer} ${s.meta.albumName}`.toLowerCase().includes(q))
})
const artistGroups = computed(() => {
  const map = new Map<string, typeof local.songs>()
  for (const s of songs.value) {
    const key = s.singer.trim() || '未知歌手'
    const arr = map.get(key) ?? []
    arr.push(s)
    map.set(key, arr)
  }
  return [...map.entries()].map(([name, list]) => ({ key: `artist:${name}`, name, list, sub: `${list.length} 首` })).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
})
const albumGroups = computed(() => {
  const map = new Map<string, typeof local.songs>()
  for (const s of songs.value) {
    const key = s.meta.albumName?.trim() || '未知专辑'
    const arr = map.get(key) ?? []
    arr.push(s)
    map.set(key, arr)
  }
  return [...map.entries()].map(([name, list]) => ({ key: `album:${name}`, name, list, sub: `${list.length} 首 · ${list[0]?.singer ?? ''}` })).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
})
const groups = computed(() => (mode.value === 'artists' ? artistGroups.value : albumGroups.value))
const groupSongs = computed(() => groups.value.find(g => g.name === selectedGroup.value)?.list ?? [])

function openGroup(group: { name: string; list: typeof local.songs }) {
  selectedGroup.value = group.name
  filter.value = ''
}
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
      <div v-if="local.songs.length" class="modes">
        <button :class="{ on: mode === 'songs' }" @click="mode = 'songs'">歌曲</button>
        <button :class="{ on: mode === 'artists' }" @click="mode = 'artists'">歌手</button>
        <button :class="{ on: mode === 'albums' }" @click="mode = 'albums'">专辑</button>
      </div>
    </div>
    <div v-if="local.dirs.length" class="dirs">
      <span v-for="d in local.dirs" :key="d" class="dir" :title="d">
        <span class="ellipsis">{{ short(d) }}</span>
        <button title="移除这个文件夹（不会删除文件）" @click="removeLocalDir(d)"><Icon name="x" :size="10" :stroke="2.4" /></button>
      </span>
      <span class="count">{{ local.songs.length }} 首</span>
    </div>

    <template v-if="mode !== 'songs' && selectedGroup">
      <button class="pill-btn small ghost" @click="selectedGroup = ''">返回{{ mode === 'artists' ? '歌手' : '专辑' }}列表</button>
      <SongTable :songs="groupSongs" />
    </template>
    <SongTable v-else-if="mode === 'songs' && songs.length" :songs="songs" />
    <div v-else-if="mode !== 'songs' && groups.length" class="groups">
      <button v-for="g in groups" :key="g.key" class="group-card" @click="openGroup(g)">
        <div class="g-name ellipsis">{{ g.name }}</div>
        <div class="g-sub ellipsis">{{ g.sub }}</div>
      </button>
    </div>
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
.modes {
  display: flex;
  gap: 6px;
}
.modes button {
  height: 26px;
  padding: 0 12px;
  border-radius: 8px;
  background: var(--fill);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
}
.modes button.on {
  background: var(--accent);
  color: #fff;
}
.groups {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}
.group-card {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--fill);
  text-align: left;
}
.group-card:hover {
  background: var(--fill-strong);
}
.g-name {
  font-size: 13px;
  font-weight: 600;
}
.g-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-3);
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
