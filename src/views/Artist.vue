<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, cached } from '../lib/api'
import type { ArtistDetail, Source } from '../lib/types'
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
const page = ref(1)
const data = ref<ArtistDetail | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

async function load(reset = false) {
  if (!name.value && !id.value) return
  if (reset) {
    seq++
    data.value = null
    page.value = 1
    error.value = ''
  }
  const my = seq
  loading.value = true
  try {
    const r = await cached(
      `artist:${source.value}:${id.value}:${name.value}:${page.value}`,
      () => api.artistDetail(source.value, id.value, name.value, page.value, 30),
    )
    if (my !== seq) return
    data.value = r
  } catch (e) {
    if (my === seq) error.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (my === seq) loading.value = false
  }
}

const allPage = computed(() => {
  const d = data.value
  if (!d) return 1
  return Math.max(1, Math.ceil(d.total / Math.max(1, d.limit || 30)))
})
function goPage(p: number) {
  const target = Math.min(Math.max(1, p), allPage.value)
  if (target !== page.value) {
    page.value = target
    void load()
  }
  document.querySelector('main.main')?.scrollTo({ top: 0, behavior: 'smooth' })
}

watch(() => [source.value, id.value, name.value], () => load(true), { immediate: true })

function goPageAlbum(album: { id: string; name: string; singer: string }) {
  void router.push({ path: `/album/${source.value}/${encodeURIComponent(album.id)}`, query: { name: album.name, singer: album.singer } })
}
</script>

<template>
  <div class="page">
    <button class="back" @click="router.back()"><Icon name="chevronLeft" :size="18" :stroke="2" /></button>
    <template v-if="data">
      <header class="hdr">
        <div class="art">
          <Cover :src="data.artist.pic" :source="source" :px="600" :radius="999" :seed="data.artist.name" icon="user" eager />
        </div>
        <div class="info">
          <div class="kicker">{{ SOURCE_NAMES[source] }} · 歌手</div>
          <h1 class="title ellipsis">{{ data.artist.name }}</h1>
          <div v-if="data.artist.alias" class="alias">{{ data.artist.alias }}</div>
          <div class="meta">
            <span v-if="data.artist.songCount">{{ data.artist.songCount.toLocaleString() }} 首</span>
            <span v-if="data.artist.albumCount">{{ data.artist.albumCount }} 张专辑</span>
            <span>{{ data.total.toLocaleString() }} 首热门歌曲</span>
          </div>
          <div class="btns">
            <button class="pill-btn" :disabled="!data.songs.length" @click="playList(data.songs, 0)"><Icon name="play" :size="14" />播放</button>
            <button class="pill-btn" :disabled="!data.songs.length" @click="shufflePlay(data.songs)"><Icon name="shuffle" :size="15" />随机播放</button>
          </div>
          <p v-if="data.artist.desc" class="desc">{{ data.artist.desc }}</p>
        </div>
      </header>

      <template v-if="data.albums.length">
        <h2 class="section-title">专辑</h2>
        <div class="album-grid">
          <button v-for="a in data.albums" :key="`${a.source}:${a.id}`" class="album-card" @click="goPageAlbum(a)">
            <Cover :src="a.pic" :source="a.source" :px="240" :radius="10" :seed="a.name + a.singer" icon="album" />
            <div class="a-name ellipsis">{{ a.name }}</div>
            <div class="a-sub ellipsis">{{ a.publishTime || a.singer }}</div>
          </button>
        </div>
      </template>

      <h2 class="section-title">热门歌曲</h2>
      <SongTable v-if="data.songs.length" :songs="data.songs" show-source />
      <div v-else-if="!loading && !error" class="empty"><b>没有歌曲</b>换个平台试试。</div>
      <div v-if="error" class="empty"><b>加载出错了</b>{{ error }}</div>
      <div v-if="allPage > 1" class="foot pager">
        <button class="pg-btn" :disabled="page <= 1 || loading" @click="goPage(page - 1)">上一页</button>
        <span class="pg-info">第 {{ page }} / {{ allPage }} 页</span>
        <button class="pg-btn" :disabled="page >= allPage || loading" @click="goPage(page + 1)">下一页</button>
        <span v-if="loading" class="spin" />
      </div>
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
  font-size: 30px;
  line-height: 1.2;
}
.alias {
  color: var(--text-2);
  font-size: 13px;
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
.desc {
  margin: 18px 0 0;
  max-height: 5.2em;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.6;
}
.album-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 18px;
  margin-bottom: 24px;
}
.album-card {
  min-width: 0;
  padding: 0;
  background: none;
  text-align: left;
}
.album-card:hover .a-name {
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
  color: var(--text-2);
}
.foot {
  height: 70px;
  display: grid;
  place-items: center;
}
.pager {
  display: flex;
  align-items: center;
  gap: 10px;
}
.pg-btn {
  height: 30px;
  padding: 0 14px;
  border-radius: 8px;
  background: var(--fill);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
}
.pg-btn:hover:not(:disabled) {
  background: var(--fill-strong);
  color: var(--text);
}
.pg-btn:disabled {
  opacity: 0.4;
}
.pg-info {
  min-width: 80px;
  text-align: center;
  color: var(--text-3);
  font-size: 12px;
}
</style>
