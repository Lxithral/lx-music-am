import { reactive } from 'vue'
import { songKey } from '../lib/aggregate'
import { api, cached } from '../lib/api'
import type { MusicInfo } from '../lib/types'
import { library } from './library'

/** Recommendations: songs like the ones played and liked, or like one song. */
export const discover = reactive({
  /** The songs these recommendations come from. */
  seeds: [] as MusicInfo[],
  /** Asked for from one song's menu, rather than drawn from the library. */
  single: false,
  songs: [] as MusicInfo[],
  loading: false,
  error: '',
})

const SEEDS = 6
let seq = 0

/** A few songs from the recent and liked lists; `skip` keeps the last ones out. */
function drawSeeds(skip: Set<string>): MusicInfo[] {
  const byKey = new Map<string, MusicInfo>()
  for (const s of [...library.recent.slice(0, 60), ...library.liked.list.slice(0, 200)]) {
    if (s.source !== 'local') byKey.set(songKey(s), s)
  }
  const all = [...byKey.values()]
  const fresh = all.filter(s => !skip.has(s.id))
  const pool = fresh.length >= SEEDS ? fresh : all
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, SEEDS)
}

/** Songs like `song`, or without one, like a new draw from the library. */
export async function recommend(song?: MusicInfo) {
  const my = ++seq
  const seeds = song ? [song] : drawSeeds(new Set(discover.seeds.map(s => s.id)))
  Object.assign(discover, { seeds, single: Boolean(song), songs: [], error: '', loading: seeds.length > 0 })
  if (!seeds.length) return
  const got = await Promise.allSettled(seeds.map(s => cached(`similar:${s.id}`, () => api.similarSongs(s), 60 * 60_000)))
  if (my !== seq) return
  const lists = got.map(r => (r.status === 'fulfilled' ? r.value : []))
  // Known songs are not a discovery; for one song's neighbours only itself is left out.
  const skip = new Set((song ? [song] : [...library.recent, ...library.liked.list]).map(songKey))
  const out: MusicInfo[] = []
  for (let i = 0; i < Math.max(0, ...lists.map(l => l.length)); i++) {
    for (const l of lists) {
      const s = l[i]
      if (!s || skip.has(songKey(s))) continue
      skip.add(songKey(s))
      out.push(s)
    }
  }
  const failed = got.find((r): r is PromiseRejectedResult => r.status === 'rejected')
  discover.songs = out
  discover.error = !out.length && failed ? (failed.reason instanceof Error ? failed.reason.message : String(failed.reason)) : ''
  discover.loading = false
}
