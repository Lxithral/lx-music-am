<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, cached } from '../lib/api'
import type { AlbumDetail, Source } from '../lib/types'
import { SOURCE_NAMES } from '../lib/types'
import { playList, shufflePlay } from '../stores/player'
import Cover from '../components/Cover.vue'
import Icon from '../components/Icon.vue'
import SongTable from '../components/SongTable.vue'

const route = useRoute()
const router = useRouter()
const source = computed(() => String(route.params.source) as Source)
const id = computed(() => String(route.params.id ?? ''))
const name = computed(() => String(route.query.name ?? '').trim())
const singer = computed(() => String(route.query.singer ?? '').trim())
const data = ref<AlbumDetail | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

async function load(reset = false) {
  if (!name.value) return
  if (reset) {
    seq++
    data.value = null
    error.value = ''
  }
  const my = seq
  loading.value = true
  try {
    const r = await cached(`album:${source.value}:${id.value}:${name.value}:${singer.value}`, () =>
      api.albumDetail(source.value, id.value, name.value, singer.value),
    )
    if (my !== seq) return
    data.value = r
  } catch (e) {
    if (my === seq) error.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (my === seq) loading.value = false
  }
}

watch(() => [source.value, id.value, name.value, singer.value], () => load(true), { immediate: true })

function openArtist() {
  const artist = data.value?.album.singer || singer.value
  if (!artist) return
  void router.push({ path: `/artist/${source.value}/`, query: { name: artist } })
}
</script>

<template>
  <div class="page">
    <button class="back" @click="router.back()"><Icon name="chevronLeft" :size="18" :stroke="2" /></button>
    <template v-if="data">
      <header class="hdr">
        <div class="art">
          <Cover :src="data.album.pic" :source="source" :px="600" :radius="10" :seed="data.album.name + data.album.singer" icon="album" eager />
        </div>
        <div class="info">
          <div class="kicker">{{ SOURCE_NAMES[source] }} · 专辑</div>
          <h1 class="title">{{ data.album.name || name }}</h1>
          <button v-if="data.album.singer || singer" class="artist ellipsis" @click="openArtist">{{ data.album.singer || singer }}</button>
          <div class="meta">
            <span v-if="data.album.publishTime">{{ data.album.publishTime.slice(0, 10) }}</span>
            <span>{{ data.songs.length }} 首</span>
          </div>
          <div class="btns">
            <button class="pill-btn" :disabled="!data.songs.length" @click="playList(data.songs, 0)"><Icon name="play" :size="14" />播放</button>
            <button class="pill-btn" :disabled="!data.songs.length" @click="shufflePlay(data.songs)"><Icon name="shuffle" :size="15" />随机播放</button>
          </div>
        </div>
      </header>
      <SongTable v-if="data.songs.length" :songs="data.songs" show-source />
      <div v-else-if="!loading && !error" class="empty"><b>没有歌曲</b>换个平台试试。</div>
      <div v-if="error" class="empty"><b>加载出错了</b>{{ error }}</div>
    </template>
    <div v-else-if="loading" class="empty"><span class="spin" /></div>
    <div v-else-if="error" class="empty"><b>加载出错了</b>{{ error }}</div>
  </div>
</template>

<style scoped>
.back {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--text-2);
  margin: -6px 0 6px -6px;
}
.back:hover {
  background: var(--fill);
  color: var(--text);
}
.hdr {
  display: flex;
  gap: 28px;
  align-items: flex-start;
  margin-bottom: 26px;
}
.art {
  width: 180px;
  flex: none;
}
.kicker {
  margin-top: 4px;
  font-size: 12px;
  font-weight: 700;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.title {
  margin: 6px 0 4px;
  font-size: 28px;
  line-height: 1.2;
}
.artist {
  padding: 0;
  background: none;
  border: none;
  font: inherit;
  font-size: 14px;
  color: var(--text-2);
}
.artist:hover {
  color: var(--accent);
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 10px;
  color: var(--text-2);
  font-size: 12.5px;
}
.btns {
  display: flex;
  gap: 10px;
  margin-top: 16px;
}
</style>
