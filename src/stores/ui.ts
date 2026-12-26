import { reactive } from 'vue'
import type { MusicInfo } from '../lib/types'

export interface Toast { id: number; text: string; kind: 'info' | 'error' }
export interface MenuItem {
  label: string
  action?: () => void
  danger?: boolean
  children?: MenuItem[]
  disabled?: boolean
  divider?: boolean
  checked?: boolean
  /** Submenu that opens on click instead of automatically on hover. */
  openOnClick?: boolean
  /** Runs after the menu has shrunk away, for settings that repaint their source. */
  defer?: boolean
}
export interface MenuAnchor {
  rect: { left: number; top: number; width: number; height: number }
  radius: number
}
export interface MenuState {
  x: number
  y: number
  items: MenuItem[]
  anchor: MenuAnchor | null
  anchorEl: Element | null
}

export const ui = reactive({
  nowPlaying: false,
  sidePanel: null as null | 'queue' | 'lyrics',
  toasts: [] as Toast[],
  menu: null as null | MenuState,
  newPlaylist: null as null | { songs: MusicInfo[] },
  confirm: null as null | ConfirmRequest,
  prompt: null as null | PromptRequest,
  importList: false,
  soundEffect: false,
  /** 命令面板。 */
  commandPalette: false,
  /** The local song whose info dialog is open. */
  editSong: null as MusicInfo | null,
})

export interface ConfirmRequest { message: string; okLabel: string; danger: boolean; resolve: (ok: boolean) => void }
export interface PromptRequest {
  title: string
  placeholder: string
  value: string
  okLabel: string
  resolve: (value: string | null) => void
}

/**
 * In-app replacement for `window.confirm`, which WKWebView (macOS) silently
 * answers with "cancel" because wry does not implement the JS dialog delegate.
 */
export function confirmDialog(message: string, opts: { okLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  ui.confirm?.resolve(false)
  return new Promise(resolve => {
    ui.confirm = {
      message,
      okLabel: opts.okLabel ?? '确定',
      danger: opts.danger ?? false,
      resolve: ok => {
        ui.confirm = null
        resolve(ok)
      },
    }
  })
}

/**
 * In-app replacement for `window.prompt` (also silently unsupported in WKWebView),
 * used for naming playlists. Resolves the trimmed text, or null on cancel.
 */
export function promptDialog(opts: { title: string; value?: string; placeholder?: string; okLabel?: string }): Promise<string | null> {
  ui.prompt?.resolve(null)
  return new Promise(resolve => {
    ui.prompt = {
      title: opts.title,
      placeholder: opts.placeholder ?? '',
      value: opts.value ?? '',
      okLabel: opts.okLabel ?? '确定',
      resolve: value => {
        ui.prompt = null
        resolve(value)
      },
    }
  })
}

let seq = 0
const MAX_TOASTS = 3
export function toast(text: string, kind: Toast['kind'] = 'info', ms = 2600) {
  const id = ++seq
  ui.toasts.push({ id, text, kind })
  // Only the newest three stay; older ones leave through the list's fade transition.
  if (ui.toasts.length > MAX_TOASTS) ui.toasts.splice(0, ui.toasts.length - MAX_TOASTS)
  setTimeout(() => {
    const i = ui.toasts.findIndex(t => t.id === id)
    if (i >= 0) ui.toasts.splice(i, 1)
  }, ms)
}

function anchorOf(el: Element | null | undefined): MenuAnchor | null {
  if (!el) return null
  const r = el.getBoundingClientRect()
  const radius = Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || Math.min(r.width, r.height) / 2
  return {
    rect: { left: r.left, top: r.top, width: r.width, height: r.height },
    radius: Math.min(radius, r.height / 2),
  }
}

/**
 * Opens the shared popup menu. With an `anchor` (a select-style trigger, either
 * the element itself or `{ anchor: element }`) the menu grows out of that
 * control instead of the pointer position.
 */
export function openMenu(e: MouseEvent, items: MenuItem[], anchor?: HTMLElement | { anchor?: Element | null } | null) {
  e.preventDefault()
  let el: Element | null = null
  if (anchor instanceof Element) el = anchor
  else if (anchor && 'anchor' in anchor) el = anchor.anchor ?? null
  ui.menu = { x: e.clientX, y: e.clientY, items, anchor: anchorOf(el), anchorEl: el }
}

export interface MenuChoice<T> {
  label: string
  value: T
}

/** A check-marked menu that grows out of the control that was clicked. */
export function openChoiceMenu<T>(e: MouseEvent, choices: MenuChoice<T>[], current: T, onPick: (value: T) => void) {
  const anchor = e.currentTarget instanceof Element ? e.currentTarget : null
  openMenu(
    e,
    choices.map(c => ({
      label: c.label,
      checked: c.value === current,
      defer: true,
      action: () => onPick(c.value),
    })),
    { anchor },
  )
}
