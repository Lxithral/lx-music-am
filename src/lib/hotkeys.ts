// Software and global hotkeys.
//
// Software shortcuts are matched in the webview; global ones go through
// tauri-plugin-global-shortcut and keep working while the window is blurred.
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { isTauri } from './api'
import { current, next, player, prev, seek, toggle } from '../stores/player'
import { settings } from '../stores/settings'
import { toggleLike } from '../stores/library'
import { ui } from '../stores/ui'

export interface HotkeyAction {
  id: string
  label: string
  scope: 'soft' | 'global'
}

export const SOFT_ACTIONS: HotkeyAction[] = [
  { id: 'toggle', label: '播放 / 暂停', scope: 'soft' },
  { id: 'prev', label: '上一首', scope: 'soft' },
  { id: 'next', label: '下一首', scope: 'soft' },
  { id: 'rewind', label: '快退 5 秒', scope: 'soft' },
  { id: 'forward', label: '快进 5 秒', scope: 'soft' },
  { id: 'dislike', label: '不喜欢（下一首）', scope: 'soft' },
  { id: 'like', label: '喜欢 / 取消喜欢', scope: 'soft' },
  { id: 'focusSearch', label: '聚焦搜索', scope: 'soft' },
  { id: 'minimize', label: '最小化窗口', scope: 'soft' },
  { id: 'quit', label: '退出应用', scope: 'soft' },
]

export const GLOBAL_ACTIONS: HotkeyAction[] = [
  { id: 'restore', label: '最小化 / 恢复', scope: 'global' },
  { id: 'toggleShow', label: '显示 / 隐藏窗口', scope: 'global' },
  { id: 'quit', label: '退出应用', scope: 'global' },
  { id: 'toggle', label: '播放 / 暂停', scope: 'global' },
  { id: 'prev', label: '上一首', scope: 'global' },
  { id: 'next', label: '下一首', scope: 'global' },
  { id: 'forward', label: '快进 5 秒', scope: 'global' },
  { id: 'rewind', label: '快退 5 秒', scope: 'global' },
  { id: 'volumeUp', label: '音量 +', scope: 'global' },
  { id: 'volumeDown', label: '音量 -', scope: 'global' },
]

/** "Ctrl+ArrowLeft" -> "ctrl+arrowleft" so captured keys can be compared. */
export function normalizeAccel(s: string): string {
  return s
    .split('+')
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => p.toLowerCase().replace(/^(ctrl|control)$/, 'ctrl').replace(/^cmd$/, 'meta').replace(/^command$/, 'meta'))
    .sort()
    .join('+')
}

/** Builds an accelerator from a keyboard event, or null for modifier-only. */
export function accelFromEvent(e: KeyboardEvent): string | null {
  const mods: string[] = []
  if (e.ctrlKey) mods.push('Ctrl')
  if (e.metaKey) mods.push('Meta')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  const key = e.key
  if (!key || ['Control', 'Meta', 'Alt', 'Shift'].includes(key)) return null
  const name = key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key
  return [...mods, name].join('+')
}

function run(action: string) {
  switch (action) {
    case 'toggle':
      toggle()
      return
    case 'prev':
      prev()
      return
    case 'next':
    case 'dislike':
      next()
      return
    case 'like':
      if (current.value) toggleLike(current.value)
      return
    case 'rewind':
      seek(player.time - 5)
      return
    case 'forward':
      seek(player.time + 5)
      return
    case 'focusSearch':
      document.querySelector<HTMLInputElement>('.search input')?.focus()
      return
    case 'minimize':
      void getCurrentWebviewWindow().minimize()
      return
    case 'quit':
      void getCurrentWebviewWindow().close()
      return
    case 'restore': {
      const w = getCurrentWebviewWindow()
      void w.isMinimized().then(async min => {
        if (min) await w.unminimize()
        await w.setFocus()
      })
      return
    }
    case 'toggleShow': {
      const w = getCurrentWebviewWindow()
      void w.isVisible().then(async v => {
        if (v) await w.hide()
        else {
          await w.show()
          await w.setFocus()
        }
      })
      return
    }
    case 'volumeUp':
      settings.volume = Math.min(1, settings.volume + 0.05)
      return
    case 'volumeDown':
      settings.volume = Math.max(0, settings.volume - 0.05)
      return
  }
}

let installed = false
export function installSoftHotkeys() {
  if (installed) return
  installed = true
  window.addEventListener('keydown', e => {
    if (ui.soundEffect) return
    const t = e.target as HTMLElement
    if (t.closest('input, textarea, select, [contenteditable]')) return
    if (e.isComposing) return
    const accel = accelFromEvent(e)
    if (!accel) return
    const key = normalizeAccel(accel)
    const hit = Object.entries(settings.softHotkeys).find(([, a]) => a && normalizeAccel(a) === key)
    if (!hit) {
      if (e.key === 'Escape' && ui.nowPlaying) {
        ui.nowPlaying = false
        return
      }
      // Plain arrows still scrub while the full player is open.
      if (e.key === 'ArrowLeft' && ui.nowPlaying) seek(player.time - 5)
      if (e.key === 'ArrowRight' && ui.nowPlaying) seek(player.time + 5)
      return
    }
    e.preventDefault()
    run(hit[0])
  })
}

/* ---- global shortcuts ---- */
type ShortcutPlugin = {
  register: (accel: string, cb: () => void) => Promise<void>
  unregisterAll: () => Promise<void>
}
let pluginPromise: Promise<ShortcutPlugin | null> | null = null
function loadPlugin(): Promise<ShortcutPlugin | null> {
  pluginPromise ??= import('@tauri-apps/plugin-global-shortcut')
    .then(m => m as unknown as ShortcutPlugin)
    .catch(() => null)
  return pluginPromise
}

export async function syncGlobalHotkeys() {
  if (!isTauri) return
  const mod = await loadPlugin()
  if (!mod) return
  try {
    await mod.unregisterAll()
    if (!settings.globalHotkeys) return
    for (const [action, accel] of Object.entries(settings.globalHotkeyMap)) {
      if (!accel) continue
      try {
        await mod.register(accel, () => run(action))
      } catch (err) {
        console.warn('global hotkey', accel, err)
      }
    }
  } catch {
    /* plugin unavailable */
  }
}
