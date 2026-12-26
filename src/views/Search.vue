<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { cached } from '../lib/api'
import { hotSearchAll, searchAlbumsAll, searchAll, searchArtistsAll, searchPlaylistsAll } from '../lib/aggregate'
import type { AlbumItem, ArtistItem, MusicInfo, SongListItem, Source } from '../lib/types'
import { SOURCE_NAMES } from '../lib/types'
import { pushHistory, settings } from '../stores/settings'
import { playList, shufflePlay } from '../stores/player'
import SongTable from '../components/SongTable.vue'
import Cover from '../components/Cover.vue'
import Icon from '../components/Icon.vue'
import SourceSwitch from '../components/SourceSwitch.vue'

const route = useRoute()
const router = useRouter()
const q = computed(() => String(route.query.q ?? '').trim())
const songs = ref<MusicInfo[]>([])
const page = ref(1)
const allPage = ref(1)
const loading = ref(false)
const error = ref('')
const hot = ref<string[]>([])
// Remember the platform filter across searches and restarts; "全部" is still
// one of the possible remembered values.
const active = ref<Source | 'all'>(settings.lastSource)
watch(active, v => (settings.lastSource = v))
let seq = 0
const initialType = String(route.query.type ?? '')
const type = ref<'music' | 'songlist' | 'artist' | 'album'>(
  initialType === 'songlist' || initialType === 'artist' || initialType === 'album' ? initialType : 'music',
)
const lists = ref<SongListItem[]>([])
const listPage = ref(1)
const listAllPage = ref(1)
const listLoading = ref(false)
const listError = ref('')
let listSeq = 0
const artists = ref<ArtistItem[]>([])
const artistPage = ref(1)
const artistAllPage = ref(1)
const artistLoading = ref(false)
const artistError = ref('')
let artistSeq = 0
const albums = ref<AlbumItem[]>([])
const albumPage = ref(1)
const albumAllPage = ref(1)
const albumLoading = ref(false)
const albumError = ref('')
let albumSeq = 0

const filtered = computed(() => (active.value === 'all' ? songs.value : songs.value.filter(s => s.source === active.value)))
const filteredLists = computed(() => (active.value === 'all' ? lists.value : lists.value.filter(l => l.source === active.value)))
const filteredArtists = computed(() => (active.value === 'all' ? artists.value : artists.value.filter(a => a.source === active.value)))
const filteredAlbums = computed(() => (active.value === 'all' ? albums.value : albums.value.filter(a => a.source === active.value)))
const curPage = computed(() => ({ music: page.value, songlist: listPage.value, artist: artistPage.value, album: albumPage.value })[type.value])
const curAllPage = computed(() => ({ music: allPage.value, songlist: listAllPage.value, artist: artistAllPage.value, album: albumAllPage.value })[type.value])
const curLoading = computed(() => ({ music: loading.value, songlist: listLoading.value, artist: artistLoading.value, album: albumLoading.value })[type.value])
const curCount = computed(
  () => ({ music: filtered.value.length, songlist: filteredLists.value.length, artist: filteredArtists.value.length, album: filteredAlbums.value.length })[type.value],
)
const curTotal = computed(() => ({ music: songs.value.length, songlist: lists.value.length, artist: artists.value.length, album: albums.value.length })[type.value])

/** Loads exactly one page; search is paged, not infinite, like the original app. */
async function fetchSongs(target: number) {
  if (!q.value) return
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const r = await searchAll(q.value, target, 30)
    if (my !== seq) return
    const seen = new Set<string>()
    songs.value = r.list.filter(s => {
      const k = `${s.source}:${s.id}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    page.value = target
    allPage.value = Math.max(target, r.allPage || 1)
    if (!songs.value.length && target > 1) {
      allPage.value = target - 1
      return fetchSongs(target - 1)
    }
  } catch (e) {
    if (my === seq) error.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (my === seq) loading.value = false
  }
}

async function fetchLists(target: number) {
  if (!q.value) return
  const my = ++listSeq
  listLoading.value = true
  listError.value = ''
  try {
    const r = await searchPlaylistsAll(q.value, target, 30)
    if (my !== listSeq) return
    const seen = new Set<string>()
    lists.value = r.list.filter(l => {
      const k = `${l.source}:${l.id}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    listPage.value = target
    listAllPage.value = Math.max(target, r.allPage || 1)
    if (!lists.value.length && target > 1) {
      listAllPage.value = target - 1
      return fetchLists(target - 1)
    }
  } catch (e) {
    if (my === listSeq) listError.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (my === listSeq) listLoading.value = false
  }
}

async function fetchArtists(target: number) {
  if (!q.value) return
  const my = ++artistSeq
  artistLoading.value = true
  artistError.value = ''
  try {
    const r = await searchArtistsAll(q.value, target, 20)
    if (my !== artistSeq) return
    const seen = new Set<string>()
    artists.value = r.list.filter(a => {
      const k = `${a.source}:${a.id}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    artistPage.value = target
    artistAllPage.value = Math.max(target, r.allPage || 1)
    if (!artists.value.length && target > 1) {
      artistAllPage.value = target - 1
      return fetchArtists(target - 1)
    }
  } catch (e) {
    if (my === artistSeq) artistError.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (my === artistSeq) artistLoading.value = false
  }
}

async function fetchAlbums(target: number) {
  if (!q.value) return
  const my = ++albumSeq
  albumLoading.value = true
  albumError.value = ''
  try {
    const r = await searchAlbumsAll(q.value, target, 20)
    if (my !== albumSeq) return
    const seen = new Set<string>()
    albums.value = r.list.filter(a => {
      const k = `${a.source}:${a.id}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    albumPage.value = target
    albumAllPage.value = Math.max(target, r.allPage || 1)
    if (!albums.value.length && target > 1) {
      albumAllPage.value = target - 1
      return fetchAlbums(target - 1)
    }
  } catch (e) {
    if (my === albumSeq) albumError.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (my === albumSeq) albumLoading.value = false
  }
}

function reload() {
  if (type.value === 'music') {
    page.value = 1
    void fetchSongs(1)
  } else if (type.value === 'songlist') {
    listPage.value = 1
    void fetchLists(1)
  } else if (type.value === 'artist') {
    artistPage.value = 1
    void fetchArtists(1)
  } else {
    albumPage.value = 1
    void fetchAlbums(1)
  }
}

function goPage(p: number) {
  if (type.value === 'music') {
    const target = Math.min(Math.max(1, p), Math.max(1, allPage.value))
    if (target !== page.value) void fetchSongs(target)
  } else if (type.value === 'songlist') {
    const target = Math.min(Math.max(1, p), Math.max(1, listAllPage.value))
    if (target !== listPage.value) void fetchLists(target)
  } else if (type.value === 'artist') {
    const target = Math.min(Math.max(1, p), Math.max(1, artistAllPage.value))
    if (target !== artistPage.value) void fetchArtists(target)
  } else {
    const target = Math.min(Math.max(1, p), Math.max(1, albumAllPage.value))
    if (target !== albumPage.value) void fetchAlbums(target)
  }
  document.querySelector('main.main')?.scrollTo({ top: 0, behavior: 'smooth' })
}

watch(q, () => {
  if (q.value) pushHistory(q.value)
  reload()
}, { immediate: true })
watch(type, reload)

function openList(l: SongListItem) {
  void router.push({ path: `/playlist/${l.source}/${encodeURIComponent(l.id)}` })
}
function openArtist(a: ArtistItem) {
  void router.push({ path: `/artist/${a.source}/${encodeURIComponent(a.id)}`, query: { name: a.name } })
}
function openAlbum(a: AlbumItem) {
  void router.push({ path: `/album/${a.source}/${encodeURIComponent(a.id)}`, query: { name: a.name, singer: a.singer } })
}

onMounted(() => {
  cached('hot:all', hotSearchAll).then(h => (hot.value = h)).catch(() => {})
})
const go = (t: string) => router.push({ path: '/search', query: { q: t } })
</script>

<template>
  <div class="page">
    <template v-if="q">
      <div class="head">
        <h1 class="page-title ellipsis">“{{ q }}”</h1>
        <div class="actions" v-if="type === 'music' && filtered.length">
          <button class="pill-btn" @click="playList(filtered, 0)"><Icon name="play" :size="14" />播放</button>
          <button class="pill-btn" @click="shufflePlay(filtered)"><Icon name="shuffle" :size="15" />随机播放</button>
        </div>
      </div>
      <div class="bar">
        <div class="type-tabs">
          <button :class="{ on: type === 'music' }" @click="type = 'music'">单曲</button>
          <button :class="{ on: type === 'songlist' }" @click="type = 'songlist'">歌单</button>
          <button :class="{ on: type === 'artist' }" @click="type = 'artist'">歌手</button>
          <button :class="{ on: type === 'album' }" @click="type = 'album'">专辑</button>
        </div>
        <Transition name="fade-blur">
          <SourceSwitch v-if="settings.showSourceSwitch" v-model="active" all />
        </Transition>
        <span v-if="curCount" class="count">本页 {{ curCount.toLocaleString() }} 个结果</span>
      </div>
      <template v-if="type === 'music'">
        <div v-if="filtered.length" :key="active" class="results">
          <SongTable :songs="filtered" show-source />
        </div>
        <div v-else-if="songs.length && !loading" class="empty">
          <b>这个来源暂时没有结果</b>已加载 {{ songs.length.toLocaleString() }} 首其他来源的歌。<button class="link" @click="active = 'all'">看全部</button>
        </div>
        <div v-else-if="!loading && !error" class="empty"><b>没有结果</b>换个关键词试试。</div>
        <div v-if="error" class="empty"><b>搜索出错了</b>{{ error }}</div>
      </template>
      <template v-else-if="type === 'songlist'">
        <div v-if="filteredLists.length" :key="active" class="cards">
          <button v-for="l in filteredLists" :key="`${l.source}:${l.id}`" class="card" @click="openList(l)">
            <Cover :src="l.img" :source="l.source" :px="240" :radius="10" :seed="l.id" icon="playlist" class="c-cover" />
            <div class="c-name">{{ l.name }}</div>
            <div class="c-sub ellipsis">{{ l.author || '未知创建者' }}</div>
            <div class="c-meta">
              <span v-if="l.total">{{ l.total.toLocaleString() }} 首</span>
              <span v-if="l.playCount">{{ l.playCount }} 播放</span>
              <span v-if="active === 'all'" class="c-src">{{ SOURCE_NAMES[l.source] }}</span>
            </div>
          </button>
        </div>
        <div v-else-if="lists.length && !listLoading" class="empty">
          <b>这个来源暂时没有结果</b>已加载 {{ lists.length.toLocaleString() }} 个其他来源的歌单。<button class="link" @click="active = 'all'">看全部</button>
        </div>
        <div v-else-if="!listLoading && !listError" class="empty"><b>没有结果</b>换个关键词试试。</div>
        <div v-if="listError" class="empty"><b>搜索出错了</b>{{ listError }}</div>
      </template>
      <template v-else-if="type === 'artist'">
        <div v-if="filteredArtists.length" :key="active" class="cards people">
          <button v-for="a in filteredArtists" :key="`${a.source}:${a.id}`" class="card" @click="openArtist(a)">
            <Cover :src="a.pic" :source="a.source" :px="300" :radius="999" :seed="a.name" icon="user" class="c-cover" />
            <div class="c-name ellipsis">{{ a.name }}</div>
            <div class="c-sub ellipsis">{{ a.alias || SOURCE_NAMES[a.source] }}</div>
            <div class="c-meta">
              <span v-if="a.songCount">{{ a.songCount.toLocaleString() }} 首</span>
              <span v-if="a.albumCount">{{ a.albumCount }} 张专辑</span>
              <span v-if="active === 'all'" class="c-src">{{ SOURCE_NAMES[a.source] }}</span>
            </div>
          </button>
        </div>
        <div v-else-if="artists.length && !artistLoading" class="empty">
          <b>这个来源暂时没有结果</b>已加载 {{ artists.length.toLocaleString() }} 位其他来源的歌手。<button class="link" @click="active = 'all'">看全部</button>
        </div>
        <div v-else-if="!artistLoading && !artistError" class="empty"><b>没有结果</b>换个关键词试试。</div>
        <div v-if="artistError" class="empty"><b>搜索出错了</b>{{ artistError }}</div>
      </template>
      <template v-else>
        <div v-if="filteredAlbums.length" :key="active" class="cards">
          <button v-for="a in filteredAlbums" :key="`${a.source}:${a.id}`" class="card" @click="openAlbum(a)">
            <Cover :src="a.pic" :source="a.source" :px="300" :radius="10" :seed="a.name + a.singer" icon="album" class="c-cover" />
            <div class="c-name ellipsis">{{ a.name }}</div>
            <div class="c-sub ellipsis">{{ a.singer || '未知歌手' }}</div>
            <div class="c-meta">
              <span v-if="a.songCount">{{ a.songCount }} 首</span>
              <span v-if="a.publishTime">{{ a.publishTime.slice(0, 10) }}</span>
              <span v-if="active === 'all'" class="c-src">{{ SOURCE_NAMES[a.source] }}</span>
            </div>
          </button>
        </div>
        <div v-else-if="albums.length && !albumLoading" class="empty">
          <b>这个来源暂时没有结果</b>已加载 {{ albums.length.toLocaleString() }} 张其他来源的专辑。<button class="link" @click="active = 'all'">看全部</button>
        </div>
        <div v-else-if="!albumLoading && !albumError" class="empty"><b>没有结果</b>换个关键词试试。</div>
        <div v-if="albumError" class="empty"><b>搜索出错了</b>{{ albumError }}</div>
      </template>
      <div v-if="curTotal || curLoading" class="foot pager">
        <button class="pg-btn" :disabled="curPage <= 1 || curLoading" @click="goPage(1)">首页</button>
        <button class="pg-btn" :disabled="curPage <= 1 || curLoading" @click="goPage(curPage - 1)">上一页</button>
        <span class="pg-info">第 {{ curPage }} / {{ curAllPage }} 页</span>
        <button class="pg-btn" :disabled="curPage >= curAllPage || curLoading" @click="goPage(curPage + 1)">下一页</button>
        <button class="pg-btn" :disabled="curPage >= curAllPage || curLoading" @click="goPage(curAllPage)">尾页</button>
        <span v-if="curLoading" class="spin" />
      </div>
    </template>
    <template v-else>
      <h1 class="page-title">搜索</h1>
      <div v-if="settings.searchHistory.length">
        <h2 class="section-title">最近搜索</h2>
        <div class="chips">
          <button v-for="t in settings.searchHistory" :key="t" class="chip" @click="go(t)">{{ t }}</button>
          <button class="chip ghost" @click="settings.searchHistory = []">清除</button>
        </div>
      </div>
      <h2 class="section-title">热门搜索</h2>
      <div class="hot">
        <button v-for="(t, i) in hot.slice(0, 30)" :key="t" class="hot-item" @click="go(t)">
          <span class="rank" :class="{ top: i < 3 }">{{ i + 1 }}</span><span class="ellipsis">{{ t }}</span>
        </button>
      </div>
      <div ref="sentinel" />
    </template>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  gap: 18px;
}
.head .page-title {
  flex: 1;
  min-width: 0;
}
.actions {
  display: flex;
  gap: 10px;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  margin-bottom: 14px;
  min-height: 18px;
}
.count {
  color: var(--text-2);
  font-size: 12px;
}
.results {
  animation: fadein 0.24s ease;
}
@keyframes fadein {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
.link {
  margin-left: 8px;
  color: var(--accent);
  font-weight: 600;
}
button.link {
  background: none;
  border: none;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.foot {
  height: 70px;
  display: grid;
  place-items: center;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: center;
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
  min-width: 90px;
  text-align: center;
  color: var(--text-3);
  font-size: 12px;
}
.end {
  color: var(--text-3);
  font-size: 12px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip.ghost {
  background: none;
  color: var(--accent);
}
.hot {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 2px 24px;
}
.hot-item {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
  padding: 0 10px;
  border-radius: 8px;
  text-align: left;
  font-size: 14px;
  border-bottom: 1px solid var(--sep);
}
.hot-item:hover {
  background: var(--fill);
}
.rank {
  width: 20px;
  font-weight: 700;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.rank.top {
  color: var(--accent);
}
.type-tabs {
  display: flex;
  gap: 6px;
}
.type-tabs button {
  height: 26px;
  padding: 0 14px;
  border-radius: 8px;
  background: var(--fill);
  color: var(--text-2);
  font-size: 13px;
  font-weight: 600;
}
.type-tabs button.on {
  background: var(--accent);
  color: #fff;
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
  gap: 20px 18px;
  animation: fadein 0.24s ease;
}
.cards.people {
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  text-align: center;
}
.cards.people .c-meta {
  justify-content: center;
}
.card {
  min-width: 0;
  padding: 0;
  background: none;
  text-align: left;
}
.c-cover {
  width: 100%;
  aspect-ratio: 1;
}
.c-name {
  margin-top: 10px;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 38px;
}
.card:hover .c-name {
  color: var(--accent);
}
.c-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-2);
}
.c-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-3);
}
.c-src {
  color: var(--accent);
}
</style>
