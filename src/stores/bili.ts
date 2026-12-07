import { reactive } from 'vue'
import { api, pickFolder } from '../lib/api'
import type { BiliTask } from '../lib/types'
import { local } from './local'
import { playList } from './player'
import { toast } from './ui'

/** Bilibili downloads: the task list (kept by Rust) and where files go. */
export const bili = reactive({
  tasks: [] as BiliTask[],
  dir: '',
})

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const handled = new Set<string>()
let timer = 0

/** Polls the task list while anything is queued or running. */
export async function refreshTasks() {
  window.clearTimeout(timer)
  try {
    bili.tasks = await api.biliTasks()
  } catch {
    return
  }
  for (const t of bili.tasks) {
    if (t.state !== 'done' || !t.path || handled.has(t.id)) continue
    handled.add(t.id)
    if (!t.existed) toast(`已下载「${t.title}」`)
    void addToLocal(t.path)
  }
  if (bili.tasks.some(t => t.state === 'queued' || t.state === 'running')) {
    timer = window.setTimeout(refreshTasks, 600)
  }
}

/** Shows a finished download in 本地音乐 without a full rescan. */
async function addToLocal(path: string) {
  try {
    const song = await api.localSong(path)
    if (local.scanned && !local.songs.some(s => s.id === song.id)) local.songs.push(song)
    local.dirs = await api.localDirs()
  } catch {
    // The next scan picks it up.
  }
}

export async function startDownload(bvid: string, pages: number[] = []) {
  try {
    bili.tasks = await api.biliDownload(bvid, pages)
    void refreshTasks()
  } catch (e) {
    toast(msg(e), 'error', 4000)
  }
}

export async function playTask(t: BiliTask) {
  if (!t.path) return
  try {
    playList([await api.localSong(t.path)], 0)
  } catch (e) {
    toast(msg(e), 'error', 4000)
  }
}

export async function clearTasks() {
  bili.tasks = await api.biliClearTasks()
}

export async function loadDir() {
  try {
    bili.dir = await api.biliDir()
  } catch {
    // Shown as empty; downloading reports the real error.
  }
}

export async function changeDir() {
  try {
    const dir = await pickFolder()
    if (dir) bili.dir = await api.biliSetDir(dir)
  } catch (e) {
    toast(msg(e), 'error', 4000)
  }
}
