import type { Router } from 'vue-router'
import type { MusicInfo } from '../lib/types'
import { api } from '../lib/api'
import { recommend } from './discover'
import { addToList, createPlaylist, isLiked, library, moveInList, removeFromList, toggleLike } from './library'
import { enqueueDownloads } from './download'
import { addToQueue, playNext, playSong } from './player'
import { confirmDialog, openMenu, promptDialog, toast, ui, type MenuItem } from './ui'
import { deleteLocalSongs } from './local'

/** Right-click / "…" menu for one or more songs. */
export function songMenu(
  e: MouseEvent,
  songs: MusicInfo[],
  opts: { router?: Router; listId?: string; index?: number; total?: number; extra?: MenuItem[]; nowPlaying?: boolean } = {},
) {
  if (!songs.length) return
  const one = songs.length === 1 ? songs[0] : null
  const liked = one ? isLiked(one) : false
  const items: MenuItem[] = []
  if (opts.nowPlaying) {
    items.push({ label: '音效设置…', action: () => (ui.soundEffect = true) }, { divider: true, label: '' })
  }
  if (one) {
    if (!opts.nowPlaying) {
      items.push({ label: '播放', action: () => playSong(one) })
      items.push({ label: '下一首播放', action: () => playNext(one) })
    }
  }
  if (!opts.nowPlaying) items.push({ label: '添加到待播歌单', action: () => addToQueue(songs) })
  const online = songs.filter(s => s.source !== 'local')
  if (online.length) items.push({ label: online.length > 1 ? `下载 ${online.length} 首` : '下载', action: () => void enqueueDownloads(online) })
  if (!opts.nowPlaying || online.length) items.push({ divider: true, label: '' })
  if (one) items.push({ label: liked ? '取消喜欢' : '喜欢', action: () => toggleLike(one) })
  items.push({
    label: '添加到歌单',
    openOnClick: true,
    children: [
      {
        label: '新建歌单…',
        action: async () => {
          const fallback = one ? one.name : `新建歌单 ${library.playlists.length + 1}`
          const name = await promptDialog({ title: '新建歌单', value: fallback, placeholder: '给歌单起个名字', okLabel: '创建' })
          if (name === null) return
          const l = createPlaylist(name || fallback, songs)
          toast(`已创建「${l.name}」`)
        },
      },
      ...(library.playlists.length ? [{ divider: true, label: '' }] : []),
      ...library.playlists.map(l => ({
        label: l.name,
        action: () => {
          const n = addToList(l.id, songs)
          toast(n ? `已添加到「${l.name}」` : '歌曲已在歌单里')
        },
      })),
    ],
  })
  if (opts.listId) {
    if (opts.index != null) {
      items.push({ divider: true, label: '' })
      items.push({ label: '上移', disabled: opts.index <= 0, action: () => moveInList(opts.listId!, opts.index!, opts.index! - 1) })
      items.push({
        label: '下移',
        disabled: opts.total != null && opts.index >= opts.total - 1,
        // `moveInList` takes an insertion slot in the original list, so moving
        // down one row means inserting after the next row (index + 2).
        action: () => moveInList(opts.listId!, opts.index!, opts.index! + 2),
      })
    }
    items.push({ label: '从这个歌单移除', danger: true, action: () => removeFromList(opts.listId!, songs.map(s => s.id)) })
  }
  if (one && opts.router) {
    items.push({ divider: true, label: '' })
    items.push({
      label: '查找相似歌曲',
      action: () => {
        void recommend(one)
        void opts.router!.push('/discover')
      },
    })
    items.push({
      label: `查看歌手「${one.singer.split('、')[0]}」`,
      action: () => opts.router!.push({ path: `/artist/${one.source}/`, query: { name: one.singer.split('、')[0] } }),
    })
    if (one.meta.albumName) {
      items.push({
        label: `查看专辑「${one.meta.albumName}」`,
        action: () =>
          opts.router!.push({
            path: `/album/${one.source}/`,
            query: { name: one.meta.albumName, singer: one.singer.split('、')[0] },
          }),
      })
    }
  }
  if (one?.source === 'local') {
    items.push({ divider: true, label: '' })
    items.push({ label: '编辑信息…', action: () => (ui.editSong = one) })
    items.push({
      label: '在文件夹中显示',
      action: () => {
        void api.openPath(one.meta.songId, true).catch(err => toast(err instanceof Error ? err.message : String(err), 'error', 4000))
      },
    })
  }
  const localSongs = songs.filter(s => s.source === 'local')
  if (localSongs.length) {
    if (one?.source !== 'local') items.push({ divider: true, label: '' })
    items.push({
      label: localSongs.length > 1 ? `删除本地文件（${localSongs.length} 首）` : '删除本地文件',
      danger: true,
      action: async () => {
        const ok = await confirmDialog(
          localSongs.length > 1 ? `确定把 ${localSongs.length} 首本地歌曲移到回收站？` : `确定把《${localSongs[0].name}》移到回收站？`,
          { okLabel: '删除', danger: true },
        )
        if (!ok) return
        try {
          await deleteLocalSongs(localSongs)
        } catch (err) {
          toast(err instanceof Error ? err.message : String(err), 'error', 4000)
        }
      },
    })
  }
  if (one) {
    items.push({
      label: '复制歌名',
      action: () => {
        void navigator.clipboard?.writeText(`${one.name} - ${one.singer}`)
        toast('已复制')
      },
    })
  }
  if (opts.extra?.length) items.push({ divider: true, label: '' }, ...opts.extra)
  const anchor = e.type === 'click' && e.currentTarget instanceof Element ? e.currentTarget : null
  openMenu(e, items, { anchor })
}
