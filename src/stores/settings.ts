import { reactive, watch } from 'vue'
import { api, isTauri } from '../lib/api'
import type { DownloadFileName, Quality, Source } from '../lib/types'
import { debounce } from '../lib/format'
import { EQ_ZERO, type EqValues } from '../lib/soundPresets'

export interface SavedEqPreset extends EqValues {
  id: string
  name: string
}

export interface SavedConvolutionPreset {
  id: string
  name: string
  fileName: string
  mainGain: number
  sendGain: number
}

export interface SoundEffectSettings {
  biquadFilter: EqValues
  convolution: { fileName: string; mainGain: number; sendGain: number }
  panner: { enable: boolean; soundR: number; speed: number }
  pitchShifter: { playbackRate: number }
  eqPresets: SavedEqPreset[]
  convolutionPresets: SavedConvolutionPreset[]
}

export function defaultSoundEffect(): SoundEffectSettings {
  return {
    biquadFilter: { ...EQ_ZERO },
    convolution: { fileName: '', mainGain: 10, sendGain: 0 },
    panner: { enable: false, soundR: 5, speed: 25 },
    pitchShifter: { playbackRate: 1 },
    eqPresets: [],
    convolutionPresets: [],
  }
}

function normalizeSoundEffect(raw: Partial<SoundEffectSettings> | undefined): SoundEffectSettings {
  const d = defaultSoundEffect()
  if (!raw || typeof raw !== 'object') return d
  return {
    biquadFilter: { ...d.biquadFilter, ...(raw.biquadFilter ?? {}) },
    convolution: { ...d.convolution, ...(raw.convolution ?? {}) },
    panner: { ...d.panner, ...(raw.panner ?? {}) },
    pitchShifter: { ...d.pitchShifter, ...(raw.pitchShifter ?? {}) },
    eqPresets: Array.isArray(raw.eqPresets) ? raw.eqPresets : [],
    convolutionPresets: Array.isArray(raw.convolutionPresets) ? raw.convolutionPresets : [],
  }
}

export interface Settings {
  source: Source
  quality: Quality
  theme: 'auto' | 'light' | 'dark'
  accent: string
  animations: boolean
  alwaysOnTop: boolean
  autoSkip: boolean
  clickPlay: boolean
  showTranslation: boolean
  showRoma: boolean
  lyricBlur: boolean
  lyricOffset: number
  lyricScale: number
  animatedBackground: boolean
  playbackRate: number
  preservesPitch: boolean
  startupAutoPlay: boolean
  stopAfterCurrent: boolean
  /** 低性能模式：关闭模糊/动画，播放页使用静态封面背景。 */
  perfMode: boolean
  volume: number
  shuffle: boolean
  repeat: 'off' | 'all' | 'one'
  searchHistory: string[]
  downloadPath: string
  downloadFileName: DownloadFileName
  downloadQuality: Quality
  downloadParallel: number
  downloadSkipExisting: boolean
  downloadOtherSource: boolean
  downloadSaveLyric: boolean
  downloadEmbedPic: boolean
  downloadEmbedLyric: boolean
  showLyricPanel: boolean
  showSourceSwitch: boolean
  /** Last platform picked in the source switch, shared by Home and Search. */
  lastSource: Source | 'all'
  navBrowse: boolean
  navCharts: boolean
  navBili: boolean
  navDownloads: boolean
  navPlaylists: boolean
  windowControls: 'right' | 'left'
  /** 任务栏上显示当前歌曲播放进度（Windows 任务栏进度条）。 */
  taskbarProgress: boolean
  /** 声音输出设备变化时自动暂停。 */
  pauseOnDeviceChange: boolean
  /** 音频输出设备 id；空串是系统默认。 */
  audioOutput: string
  language: 'zh-CN' | 'zh-TW' | 'en' | 'ko'
  /** 软件内快捷键，action -> accelerator。 */
  softHotkeys: Record<string, string>
  /** 全局快捷键开关与映射。 */
  globalHotkeys: boolean
  globalHotkeyMap: Record<string, string>
  /** 均衡器、环境混响、3D 环绕与升降调（对齐洛雪音乐）。 */
  soundEffect: SoundEffectSettings
  /** 桌面歌词显示。 */
  desktopLyric: boolean
  /** 桌面歌词锁定（鼠标穿透）。 */
  desktopLyricLocked: boolean
  /** 桌面歌词字号倍数。 */
  desktopLyricScale: number
  /** 桌面歌词透明度（0.2-1）。 */
  desktopLyricOpacity: number
  /** 桌面歌词单行/双行。 */
  desktopLyricDual: boolean
  /** 迷你播放器显示。 */
  miniPlayer: boolean
  /** 播放淡入淡出秒数。 */
  crossfade: number
  /** 响度归一化。 */
  loudnessNormalize: boolean
  /** 关闭窗口行为。 */
  closeAction: 'hide' | 'quit'
  /** 开机自启。 */
  autoStart: boolean
}

export const DEFAULT_ACCENT = '#fa2d48'

export const settings = reactive<Settings>({
  source: 'tx',
  quality: '320k',
  theme: 'auto',
  accent: DEFAULT_ACCENT,
  animations: true,
  alwaysOnTop: false,
  autoSkip: true,
  clickPlay: false,
  showTranslation: true,
  showRoma: false,
  lyricBlur: true,
  lyricOffset: 0,
  lyricScale: 1,
  animatedBackground: true,
  playbackRate: 1,
  preservesPitch: true,
  startupAutoPlay: false,
  stopAfterCurrent: false,
  perfMode: false,
  volume: 0.8,
  shuffle: false,
  repeat: 'all',
  searchHistory: [],
  downloadPath: '',
  downloadFileName: 'name-singer',
  downloadQuality: '320k',
  downloadParallel: 2,
  downloadSkipExisting: true,
  downloadOtherSource: true,
  downloadSaveLyric: true,
  downloadEmbedPic: true,
  downloadEmbedLyric: true,
  showLyricPanel: true,
  showSourceSwitch: true,
  lastSource: 'all',
  navBrowse: true,
  navCharts: true,
  navBili: true,
  navDownloads: true,
  navPlaylists: true,
  windowControls: 'right',
  taskbarProgress: true,
  pauseOnDeviceChange: true,
  audioOutput: '',
  language: 'zh-CN',
  softHotkeys: {
    toggle: 'Space',
    prev: 'Ctrl+ArrowLeft',
    next: 'Ctrl+ArrowRight',
    rewind: 'Alt+ArrowLeft',
    forward: 'Alt+ArrowRight',
    dislike: 'Ctrl+D',
    focusSearch: 'F1',
    minimize: 'Ctrl+M',
    quit: 'Ctrl+Q',
    volumeUp: 'Ctrl+ArrowUp',
    volumeDown: 'Ctrl+ArrowDown',
  },
  globalHotkeys: false,
  globalHotkeyMap: {},
  soundEffect: defaultSoundEffect(),
  desktopLyric: false,
  desktopLyricLocked: false,
  desktopLyricScale: 1,
  desktopLyricOpacity: 1,
  desktopLyricDual: true,
  miniPlayer: false,
  crossfade: 0,
  loudnessNormalize: false,
  closeAction: 'hide',
  autoStart: false,
})

let loaded = false
export async function loadSettings() {
  try {
    const saved = await api.storeGet<Partial<Settings>>('settings')
    if (saved) {
      Object.assign(settings, saved)
      settings.soundEffect = normalizeSoundEffect(saved.soundEffect)
    }
  } catch (e) {
    console.warn('settings', e)
  }
  loaded = true
  applyTheme()
  void applyAlwaysOnTop()
}

const save = debounce(() => {
  if (loaded) api.storeSet('settings', settings).catch(() => {})
}, 400)
watch(settings, save, { deep: true })

const media = window.matchMedia('(prefers-color-scheme: dark)')
function hexRgb(hex: string): [number, number, number] | null {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim())
  if (!m) return null
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)]
}

function mixChannel(value: number, toward: number, amount: number): number {
  return Math.round(value + (toward - value) * amount)
}

export function applyTheme() {
  const dark = settings.theme === 'dark' || (settings.theme === 'auto' && media.matches)
  const root = document.documentElement
  root.dataset.theme = dark ? 'dark' : 'light'
  root.dataset.motion = settings.animations ? 'on' : 'off'
  const rgb = hexRgb(settings.accent || DEFAULT_ACCENT) ?? [250, 45, 72]
  const hover = rgb.map(v => mixChannel(v, dark ? 255 : 0, 0.12))
  root.style.setProperty('--accent', `rgb(${rgb.join(', ')})`)
  root.style.setProperty('--accent-hover', `rgb(${hover.join(', ')})`)
  root.style.setProperty('--accent-soft', `rgba(${rgb.join(', ')}, ${dark ? 0.2 : 0.12})`)
}

export async function applyAlwaysOnTop() {
  if (!isTauri) return
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    await getCurrentWindow().setAlwaysOnTop(settings.alwaysOnTop)
  } catch (e) {
    console.warn('always-on-top', e)
  }
}
media.addEventListener('change', applyTheme)
watch(() => [settings.theme, settings.accent, settings.animations], applyTheme)
watch(() => settings.alwaysOnTop, applyAlwaysOnTop)

watch(
  () => settings.perfMode,
  v => document.documentElement.classList.toggle('perf', v),
  { immediate: true },
)

export function pushHistory(q: string) {
  q = q.trim()
  if (!q) return
  settings.searchHistory = [q, ...settings.searchHistory.filter(x => x !== q)].slice(0, 12)
}
