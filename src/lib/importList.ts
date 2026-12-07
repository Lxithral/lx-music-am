import { api } from './api'
import type { MusicInfo, Source } from './types'

/** The first URL in pasted text (apps share "分享歌单《…》: https://…"), else the text itself (a bare id). */
export function extractLink(text: string): string {
  const t = text.trim()
  return t.match(/https?:\/\/[^\s"'<>，。]+/)?.[0] ?? t
}

/** Which platform a playlist link belongs to; null for a bare id. */
export function detectSource(link: string): Source | null {
  const l = link.toLowerCase()
  if (/(^|\.|\/)(163\.com|163cn\.tv|126\.net)/.test(l)) return 'wy'
  if (/(^|\.|\/)qq\.com/.test(l)) return 'tx'
  if (/(^|\.|\/)(kuwo\.cn|bodian)/.test(l)) return 'kw'
  if (/(^|\.|\/)kugou\.com/.test(l)) return 'kg'
  if (/(^|\.|\/)migu\.cn/.test(l)) return 'mg'
  return null
}

export interface FetchedList { name: string; songs: MusicInfo[] }

/** Every song of a platform playlist, page by page (most platforms give 1000 a page). */
export async function fetchWholeList(source: Source, id: string, onProgress?: (have: number, total: number) => void): Promise<FetchedList> {
  const first = await api.songlistDetail(source, id, 1)
  const songs = [...first.list]
  const seen = new Set(songs.map(s => s.id))
  onProgress?.(songs.length, first.total)
  for (let page = 2; songs.length < first.total && page <= 30; page++) {
    const r = await api.songlistDetail(source, id, page)
    const fresh = r.list.filter(s => !seen.has(s.id))
    if (!fresh.length) break
    fresh.forEach(s => seen.add(s.id))
    songs.push(...fresh)
    onProgress?.(songs.length, first.total)
  }
  return { name: first.info.name || '导入的歌单', songs }
}
