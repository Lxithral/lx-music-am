import { reactive, watch } from 'vue'
import { api } from '../lib/api'
import type { MusicInfo } from '../lib/types'
import { library } from './library'
import { current } from './player'

interface Entry {
  count: number
  ms: number
  songs: MusicInfo[]
}
interface Totals {
  count: number
  ms: number
}

const MAX_TRACKS = 2000

export const stats = reactive({
  total: { count: 0, ms: 0 } as Totals,
  songs: new Map<string, Entry & { song: MusicInfo }>(),
  artists: new Map<string, Entry>(),
  sources: new Map<string, Totals>(),
  sessions: new Map<string, { song: MusicInfo; startedAt: number; lastAt: number }>(),
})

let loaded = false

interface SavedStats {
  total: Totals
  songs: [string, Entry & { song: MusicInfo }][]
  artists: [string, Entry][]
  sources: [string, Totals][]
}

async function load() {
  try {
    const saved = await api.storeGet<SavedStats>('listenStats')
    if (saved) {
      stats.total = saved.total ?? { count: 0, ms: 0 }
      stats.songs = new Map(saved.songs ?? [])
      stats.artists = new Map(saved.artists ?? [])
      stats.sources = new Map(saved.sources ?? [])
    }
  } catch (e) {
    console.warn('listenStats', e)
  }
  loaded = true
}

const save = (() => {
  let timer: number | undefined
  return () => {
    if (!loaded) return
    window.clearTimeout(timer)
    timer = window.setTimeout(async () => {
      const payload: SavedStats = {
        total: { ...stats.total },
        songs: [...stats.songs.entries()].slice(0, MAX_TRACKS),
        artists: [...stats.artists.entries()].slice(0, 400),
        sources: [...stats.sources.entries()],
      }
      try {
        await api.storeSet('listenStats', payload)
      } catch {
        /* ignore */
      }
    }, 800)
  }
})()

watch(stats, save, { deep: true })

const songKey = (s: MusicInfo) => s.id
const artistKey = (s: MusicInfo) => s.singer.trim() || '未知歌手'

function addMs(key: string, ms: number, song: MusicInfo | null) {
  if (ms <= 0) return
  stats.total.ms += ms
  stats.total.count++
  const src = stats.sources.get(song?.source ?? 'other') ?? { count: 0, ms: 0 }
  src.count++
  src.ms += ms
  stats.sources.set(song?.source ?? 'other', src)
  if (!song) return
  const e = stats.songs.get(key) ?? { count: 0, ms: 0, songs: [], song }
  e.count++
  e.ms += ms
  e.song = song
  if (!e.songs.some(x => x.id === song.id)) e.songs.push(song)
  stats.songs.set(key, e)
  const ak = artistKey(song)
  const ae = stats.artists.get(ak) ?? { count: 0, ms: 0, songs: [] }
  ae.count++
  ae.ms += ms
  if (!ae.songs.some(x => x.id === song.id)) ae.songs.push(song)
  stats.artists.set(ak, ae)
}

/** Reports `song` starting to play. Call once per `load`. */
export function reportPlay(song: MusicInfo) {
  stats.sessions.set(song.id, { song, startedAt: Date.now(), lastAt: Date.now() })
}

/** Reports progress; split every minute so long sessions persist partial time. */
export function reportProgress(_seconds: number) {
  const song = current.value
  const session = song ? stats.sessions.get(song.id) : null
  if (!song || !session) return
  const now = Date.now()
  const add = Math.round((now - session.lastAt) / 1000)
  session.lastAt = now
  if (add <= 0) return
  addMs(songKey(song), add * 1000, song)
}

/** Reports that `song` stopped playing (manual skip or end). */
export function reportStop(song: MusicInfo | null, reason: 'skip' | 'ended' | 'app') {
  if (!song) return
  const session = stats.sessions.get(song.id)
  if (!session) return
  const now = Date.now()
  const add = Math.round((now - session.lastAt) / 1000)
  if (add > 0) addMs(songKey(song), add * 1000, song)
  if (reason === 'ended') {
    stats.total.count++
    const e = stats.songs.get(songKey(song))
    if (e) e.count++
    const ak = artistKey(song)
    const ae = stats.artists.get(ak)
    if (ae) ae.count++
  }
  stats.sessions.delete(song.id)
}

export function topSongs(limit = 10) {
  return [...stats.songs.entries()]
    .map(([_, e]) => ({ song: e.song, count: e.count, ms: e.ms }))
    .sort((a, b) => b.ms - a.ms || b.count - a.count)
    .slice(0, limit)
}

void load()
