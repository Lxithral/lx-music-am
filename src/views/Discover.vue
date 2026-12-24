<script setup lang="ts">
import { computed, onActivated, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api, cached } from '../lib/api'
import type { MusicInfo } from '../lib/types'
import { discover, recommend } from '../stores/discover'
import { createPlaylist, library } from '../stores/library'
import { playList } from '../stores/player'
import { toast } from '../stores/ui'
import Icon from '../components/Icon.vue'
import Segmented from '../components/Segmented.vue'
import SongTable from '../components/SongTable.vue'

const router = useRouter()

const from = computed(() => {
  const names = discover.seeds.map(s => `「${s.name}」`)
  if (discover.single) return `和${names[0]}相似的歌`
  return names.length > 3 ? `根据你听过的${names.slice(0, 3).join('')}等 ${names.length} 首歌` : `根据你听过的${names.join('')}`
})
const hasSeeds = computed(() => library.recent.some(s => s.source !== 'local') || library.liked.list.some(s => s.source !== 'local'))

function save() {
  const name = discover.single ? `${discover.seeds[0].name} 的相似歌曲` : `为你推荐 ${new Date().getMonth() + 1}月${new Date().getDate()}日`
  const l = createPlaylist(name, discover.songs)
  toast(`已存为「${l.name}」，共 ${l.list.length} 首`)
  void router.push(`/library/list/${l.id}`)
}

// The first visit (or the first one after something was played) draws by itself.
onActivated(() => {
  if (!discover.seeds.length && hasSeeds.value) void recommend()
})

const REGIONS = [
  { value: 5, label: '最新' },
  { value: 1, label: '内地' },
  { value: 6, label: '港台' },
  { value: 2, label: '欧美' },
  { value: 4, label: '韩国' },
  { value: 3, label: '日本' },
]
const region = ref(5)
const fresh = ref<MusicInfo[]>([])
const freshLoading = ref(false)
const freshError = ref('')
const all = ref(false)
const shown = computed(() => (all.value ? fresh.value : fresh.value.slice(0, 15)))

watch(
  region,
  async r => {
    all.value = false
    fresh.value = []
    freshError.value = ''
    freshLoading.value = true
    try {
      const list = await cached(`new:${r}`, () => api.newSongs(r), 60 * 60_000)
      if (r === region.value) fresh.value = list
    } catch (e) {
      if (r === region.value) freshError.value = e instanceof Error ? e.message : String(e)
    } finally {
      if (r === region.value) freshLoading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="page">
    <h1 class="page-title">发现</h1>

    <h2 class="section-title first">为你推荐</h2>
    <template v-if="discover.seeds.length">
      <p class="from">{{ from }}</p>
      <div class="bar">
        <button class="pill-btn" :disabled="!discover.songs.length" @click="playList(discover.songs, 0)"><Icon name="play" :size="14" />播放</button>
        <button class="pill-btn ghost" :disabled="discover.loading || !hasSeeds" @click="recommend()">
          <span v-if="discover.loading" class="spin" /><Icon v-else name="shuffle" :size="14" />换一批
        </button>
        <button class="pill-btn ghost" :disabled="!discover.songs.length" @click="save"><Icon name="plus" :size="14" :stroke="2.2" />存为播放列表</button>
      </div>
      <SongTable v-if="discover.songs.length" :songs="discover.songs" />
      <div v-else-if="discover.loading" class="rows"><div v-for="i in 6" :key="i" class="skeleton row" /></div>
      <div v-else class="empty small"><b>{{ discover.error ? '加载失败' : '没有找到相似的歌' }}</b>{{ discover.error || '换一批，或换一首歌试试。' }}</div>
    </template>
    <div v-else class="empty small"><b>还不知道你喜欢什么</b>先播放或喜欢几首歌，这里就会推荐相似的歌。</div>

    <div class="new-head">
      <h2 class="section-title">新歌速递</h2>
      <Segmented v-model="region" :options="REGIONS" />
    </div>
    <template v-if="fresh.length">
      <SongTable :songs="shown" />
      <div class="foot"><button v-if="shown.length < fresh.length" class="more" @click="all = true">显示全部 {{ fresh.length }} 首</button></div>
    </template>
    <div v-else-if="freshLoading" class="rows"><div v-for="i in 8" :key="i" class="skeleton row" /></div>
    <div v-else class="empty small"><b>加载失败</b>{{ freshError }}</div>
  </div>
</template>

<style scoped>
.section-title.first {
  margin-top: 0;
  margin-bottom: 4px;
}
.from {
  margin: 0 0 14px;
  color: var(--text-2);
}
.bar {
  display: flex;
  gap: 10px;
  margin-bottom: 16px;
}
.pill-btn:disabled {
  opacity: 0.5;
}
.pill-btn .spin {
  width: 12px;
  height: 12px;
}
.new-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 40px;
  margin-bottom: 12px;
}
.new-head .section-title {
  margin: 0;
}
.rows {
  display: grid;
  gap: 8px;
}
.skeleton.row {
  height: 42px;
}
.empty.small {
  padding: 36px 0;
}
.foot {
  height: 54px;
  display: grid;
  place-items: center;
}
.more {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--accent);
}
.more:hover {
  text-decoration: underline;
}
</style>
