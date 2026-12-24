import { reactive } from 'vue'
import { api, pickFolder } from '../lib/api'
import type { MusicInfo, SongTask } from '../lib/types'
import { addLocalFile } from './local'
import { ensureAlts, playList } from './player'
import { settings } from './settings'
import { toast } from './ui'

/** Song downloads: the task list (kept by Rust) and where files go. */
export const downloads = reactive({
  tasks: [] as SongTask[],
  dir: '',
})

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const active = (t: SongTask) => t.state === 'queued' || t.state === 'running'

/** The songs behind the tasks, for retries. */
const songs = new Map<string, MusicInfo>()
/** Failed songs being looked for on the other platforms right now. */
export const retrying = reactive(new Set<string>())
/** Failed songs already searched for on the other platforms. */
const searched = new Set<string>()
/** Tasks of the current batch whose end was not reported yet. */
const pending = new Set<string>()
let batch = { ok: 0, bad: 0, last: '' }
let timer = 0

/** Polls the task list while anything is queued, running or about to be retried. */
export async function refreshDownloads() {
  window.clearTimeout(timer)
  try {
    downloads.tasks = await api.songTasks()
  } catch {
    return
  }
  settle()
  if (downloads.tasks.some(active) || pending.size) timer = window.setTimeout(refreshDownloads, 600)
}

function settle() {
  for (const t of downloads.tasks) {
    if (active(t) || !pending.has(t.id)) continue
    const song = songs.get(t.id)
    if (t.state === 'error' && song && !searched.has(t.id)) {
      searched.add(t.id)
      void retryElsewhere(song)
      continue
    }
    if (retrying.has(t.id)) continue
    pending.delete(t.id)
    if (t.state === 'done') {
      batch.ok++
      batch.last = t.existed ? `「${t.name}」之前已经下载过` : `已下载「${t.name}」`
      if (t.path) void addLocalFile(t.path)
    } else {
      batch.bad++
      batch.last = `「${t.name}」下载失败：${t.error ?? ''}`
    }
  }
  if (pending.size || !(batch.ok + batch.bad)) return
  const { ok, bad, last } = batch
  batch = { ok: 0, bad: 0, last: '' }
  if (ok + bad === 1) toast(last, bad ? 'error' : 'info', bad ? 5000 : undefined)
  else toast(bad ? `下载完成 ${ok} 首，${bad} 首失败` : `下载完成 ${ok} 首`, bad ? 'error' : 'info', 4000)
}

/** Every known copy failed: look for the song on the other platforms, once. */
async function retryElsewhere(song: MusicInfo) {
  retrying.add(song.id)
  const known = song.alts?.length ?? 0
  await ensureAlts(song)
  try {
    if ((song.alts?.length ?? 0) > known) downloads.tasks = await api.songDownload([song], settings.downloadQuality)
  } catch {
    /* the first error stands */
  } finally {
    retrying.delete(song.id)
  }
}

export async function downloadSongs(list: MusicInfo[]) {
  const todo = list.filter(s => s.source !== 'local')
  if (!todo.length) return
  for (const s of todo) {
    songs.set(s.id, s)
    searched.delete(s.id)
    pending.add(s.id)
  }
  try {
    downloads.tasks = await api.songDownload(todo, settings.downloadQuality)
    toast(todo.length === 1 ? `开始下载「${todo[0].name}」` : `已加入下载：${todo.length} 首`)
  } catch (e) {
    for (const s of todo) pending.delete(s.id)
    toast(msg(e), 'error', 4000)
  }
  void refreshDownloads()
}

export function retryDownload(t: SongTask) {
  const song = songs.get(t.id)
  if (song) void downloadSongs([song])
}

export async function playDownload(t: SongTask) {
  if (!t.path) return
  try {
    playList([await api.localSong(t.path)], 0)
  } catch (e) {
    toast(msg(e), 'error', 4000)
  }
}

export async function clearDownloads() {
  downloads.tasks = await api.songClearTasks()
}

/** Drops what has not started; running downloads finish. */
export async function cancelQueued() {
  downloads.tasks = await api.songCancelQueued()
  const left = new Set(downloads.tasks.map(t => t.id))
  for (const id of pending) if (!left.has(id)) pending.delete(id)
}

export async function loadDownloadDir() {
  try {
    downloads.dir = await api.songDir()
  } catch {
    // Shown as empty; downloading reports the real error.
  }
}

export async function changeDownloadDir() {
  try {
    const dir = await pickFolder()
    if (dir) downloads.dir = await api.songSetDir(dir)
  } catch (e) {
    toast(msg(e), 'error', 4000)
  }
}
