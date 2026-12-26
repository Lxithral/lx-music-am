<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  CARD_RADIUS,
  DISMISS_SCALE,
  DISMISS_SECONDS,
  DROPLET_BLEND,
  DROPLET_SHARE,
  FOLD_RATIO,
  FOLD_STIFFNESS,
  OPEN_SECONDS,
  RIM_DEPTH,
  SHRINK_SECONDS,
  UNFOLD_RATIO,
  UNFOLD_STIFFNESS,
  buildGooOutline,
  centerOf,
  clamp,
  easeInOut,
  easeOut,
  fromCenter,
  inflateRect,
  lerp,
  lerpRect,
  openingFrame,
  pointRect,
  returnFrame,
  roundedRectPath,
  shiftRect,
  springValue,
  unionRect,
} from '../lib/flclashPopup'
import type { OpeningFrame, Rect, ReturnFrame } from '../lib/flclashPopup'
import { motionEnabled } from '../lib/motion'
import { ui } from '../stores/ui'
import type { MenuItem, MenuState } from '../stores/ui'
import Icon from './Icon.vue'

const VIEW_MARGIN = 8
/** FlClash's `_anchorOverlap`: anchored popups cover the control they grew from. */
const ANCHOR_OVERLAP = 8

const view = ref<MenuState | null>(null)
const measuring = ref(false)
const rootStageRect = ref<Rect | null>(null)
const rootStage = ref<HTMLDivElement>()
const shadowCanvas = ref<HTMLCanvasElement>()
const rimCanvas = ref<HTMLCanvasElement>()
const glassEl = ref<HTMLDivElement>()
const glyphLayer = ref<HTMLDivElement>()
const contentClip = ref<HTMLDivElement>()
const contentEl = ref<HTMLDivElement>()
const dimEl = ref<HTMLDivElement>()

const sub = ref<{ items: MenuItem[]; label: string } | null>(null)
const subMeasuring = ref(false)
const subStageRect = ref<Rect | null>(null)
const subStage = ref<HTMLDivElement>()
const subShadowCanvas = ref<HTMLCanvasElement>()
const subRimCanvas = ref<HTMLCanvasElement>()
const subGlass = ref<HTMLDivElement>()
const subClip = ref<HTMLDivElement>()
const subContentEl = ref<HTMLDivElement>()

type RootPhase = 'closed' | 'opening' | 'open' | 'closing'

let token = 0
let subToken = 0
let rootRaf = 0
let subRaf = 0
let rootPhase: RootPhase = 'closed'
let rootTarget: Rect = { left: 0, top: 0, width: 0, height: 0 }
let rootAnchor: Rect = { left: 0, top: 0, width: 0, height: 0 }
let hasSource = false
let currentOpening: OpeningFrame | null = null
let closingFrom: Rect | null = null
let closingFromRadius = CARD_RADIUS
let closingFromDroplet: Rect | null = null
let anchorEl: HTMLElement | null = null
let anchorPrevVisibility = ''
let anchorHidden = false
let anchorTint = ''
let glyphClone: HTMLElement | null = null
let pendingAfterClose: (() => void) | null = null
let pointer = { x: 0, y: 0 }
let subHideTimer: ReturnType<typeof setTimeout> | undefined
let subTarget: Rect | null = null
let subFrom: Rect | null = null
let subProgress = 0
let subOpen = false
let subClosing = false

function stageStyle(rect: Rect | null) {
  if (!rect) return {}
  return {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  }
}

function localRect(rect: Rect, stage: Rect): Rect {
  return shiftRect(rect, -stage.left, -stage.top)
}

function insideRect(rect: Rect, pad = 8): boolean {
  return (
    pointer.x >= rect.left - pad &&
    pointer.x <= rect.left + rect.width + pad &&
    pointer.y >= rect.top - pad &&
    pointer.y <= rect.top + rect.height + pad
  )
}

function onPointerMove(e: PointerEvent) {
  pointer.x = e.clientX
  pointer.y = e.clientY
}

function placeRoot(menu: MenuState, width: number, height: number): Rect {
  const vw = window.innerWidth
  const vh = window.innerHeight
  let left = menu.x
  let top = menu.y
  if (menu.anchor) {
    const a = menu.anchor.rect
    left = a.left + a.width / 2 > vw / 2 ? a.left + a.width - width : a.left
    top = a.top - ANCHOR_OVERLAP
  } else if (left + width > vw - VIEW_MARGIN) {
    left = menu.x - width
  }
  left = Math.min(Math.max(VIEW_MARGIN, left), Math.max(VIEW_MARGIN, vw - width - VIEW_MARGIN))
  top = Math.min(Math.max(VIEW_MARGIN, top), Math.max(VIEW_MARGIN, vh - height - VIEW_MARGIN))
  return { left, top, width, height }
}

function placeSub(row: Rect, width: number, height: number): Rect {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = Math.min(width, vw - VIEW_MARGIN * 2)
  const right = Math.min(rootTarget.left + rootTarget.width, vw - VIEW_MARGIN)
  const left = Math.max(VIEW_MARGIN, right - w)
  let top = row.top - 5
  if (top + height > vh - VIEW_MARGIN) top = vh - VIEW_MARGIN - height
  top = Math.max(VIEW_MARGIN, top)
  return { left, top, width: w, height }
}

function makeStage(a: Rect, b: Rect): Rect {
  const u = inflateRect(unionRect(a, b), 120)
  const left = Math.max(0, u.left)
  const top = Math.max(0, u.top)
  const right = Math.min(window.innerWidth, u.left + u.width)
  const bottom = Math.min(window.innerHeight, u.top + u.height)
  return { left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) }
}

function setupCanvas(canvas: HTMLCanvasElement | undefined, stage: Rect): CanvasRenderingContext2D | null {
  if (!canvas) return null
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = Math.max(1, Math.round(stage.width * dpr))
  const h = Math.max(1, Math.round(stage.height * dpr))
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  canvas.style.width = `${stage.width}px`
  canvas.style.height = `${stage.height}px`
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

function drawShadow(canvas: HTMLCanvasElement | undefined, stage: Rect, pathD: string, strength: number) {
  const ctx = setupCanvas(canvas, stage)
  if (!ctx) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  if (!pathD || strength <= 0.002) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const dark = document.documentElement.dataset.theme === 'dark'
  const path = new Path2D(pathD)
  ctx.save()
  ctx.shadowColor = dark ? `rgba(0, 0, 0, ${0.55 * strength})` : `rgba(0, 0, 0, ${0.22 * strength})`
  ctx.shadowBlur = 28 * dpr
  ctx.shadowOffsetY = 10 * dpr
  ctx.fillStyle = 'rgba(0, 0, 0, 1)'
  ctx.fill(path)
  ctx.restore()
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = 'rgba(0, 0, 0, 1)'
  ctx.fill(path)
  ctx.restore()
}

function drawRim(canvas: HTMLCanvasElement | undefined, stage: Rect, pathD: string, strength: number) {
  const ctx = setupCanvas(canvas, stage)
  if (!ctx) return
  ctx.clearRect(0, 0, stage.width, stage.height)
  if (!pathD || strength <= 0.002) return
  const dark = document.documentElement.dataset.theme === 'dark'
  const gradient = ctx.createLinearGradient(0, 0, stage.width, stage.height)
  if (dark) {
    gradient.addColorStop(0, `rgba(255, 255, 255, ${0.42 * strength})`)
    gradient.addColorStop(0.5, `rgba(255, 255, 255, ${0.14 * strength})`)
    gradient.addColorStop(1, `rgba(255, 255, 255, ${0.26 * strength})`)
  } else {
    gradient.addColorStop(0, `rgba(255, 255, 255, ${0.75 * strength})`)
    gradient.addColorStop(0.5, `rgba(255, 255, 255, ${0.22 * strength})`)
    gradient.addColorStop(1, `rgba(0, 0, 0, ${0.06 * strength})`)
  }
  ctx.strokeStyle = gradient
  ctx.lineWidth = 1.1
  ctx.stroke(new Path2D(pathD))
}

function setClip(el: HTMLElement | undefined, d: string | null) {
  if (!el) return
  const value = d == null ? 'none' : d ? `path("${d}")` : 'inset(100%)'
  el.style.clipPath = value
  el.style.setProperty('-webkit-clip-path', value)
}

/**
 * FlClash lerps the platter's fill from the source control's colour to the
 * menu surface as it opens (and back as it returns). Without it the morph
 * shows the dark menu surface immediately over bright translucent controls.
 */
function applyGlassTint(settled: number) {
  const el = glassEl.value
  if (!el) return
  if (!hasSource || !anchorTint) {
    el.style.backgroundColor = ''
    return
  }
  const s = clamp(settled, 0, 1)
  if (s >= 0.999) {
    el.style.backgroundColor = ''
    return
  }
  el.style.backgroundColor = `color-mix(in srgb, color-mix(in srgb, var(--bg-elev) 63%, transparent) ${(s * 100).toFixed(1)}%, ${anchorTint})`
}

function applyGlyph(droplet: Rect | null, opacity: number, blur: number, stage: Rect) {
  if (!glyphClone) return
  if (!droplet || opacity <= 0.001 || rootAnchor.width <= 0 || rootAnchor.height <= 0) {
    glyphClone.style.opacity = '0'
    return
  }
  const local = localRect(droplet, stage)
  const sx = droplet.width / rootAnchor.width
  const sy = droplet.height / rootAnchor.height
  glyphClone.style.opacity = String(clamp(opacity, 0, 1))
  glyphClone.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none'
  glyphClone.style.transform = `translate(${local.left}px, ${local.top}px) scale(${sx}, ${sy})`
}

function applyContent(platter: Rect, opacity: number, blur: number, stage: Rect, mode: 'opening' | 'return') {
  const el = contentEl.value
  if (!el) return
  const targetLocal = localRect(rootTarget, stage)
  el.style.left = `${targetLocal.left}px`
  el.style.top = `${targetLocal.top}px`
  const platterCenter = centerOf(platter)
  const targetCenter = centerOf(rootTarget)
  const scale =
    mode === 'opening'
      ? platter.width / Math.max(rootTarget.width, 1e-6)
      : Math.min(platter.width / Math.max(rootTarget.width, 1e-6), platter.height / Math.max(rootTarget.height, 1e-6))
  el.style.transform = `translate(${platterCenter.x - targetCenter.x}px, ${platterCenter.y - targetCenter.y}px) scale(${scale})`
  el.style.opacity = String(clamp(opacity, 0, 1))
  el.style.filter = blur > 0.12 ? `blur(${blur.toFixed(2)}px)` : 'none'
}

function applyOpening(frame: OpeningFrame, stage: Rect) {
  const platterLocal = localRect(frame.platter, stage)
  const platterPath = roundedRectPath(platterLocal, frame.radius)
  const dropletLocal = frame.droplet ? localRect(frame.droplet, stage) : null
  const goo = buildGooOutline(platterLocal, frame.radius, dropletLocal, DROPLET_BLEND, true)
  setClip(glassEl.value, goo.d)
  if (glassEl.value) glassEl.value.style.opacity = String(clamp(frame.progress / 0.18, 0, 1))
  setClip(contentClip.value, platterPath)
  applyGlassTint(frame.progress)
  drawShadow(shadowCanvas.value, stage, goo.d, frame.contentOpacity)
  const rimStrength = goo.merged ? frame.contentOpacity * Math.min(1, goo.depth / RIM_DEPTH) : 0
  drawRim(rimCanvas.value, stage, goo.d, rimStrength)
  applyGlyph(frame.droplet, frame.glyphOpacity, frame.glyphBlur, stage)
  applyContent(frame.platter, frame.contentOpacity, frame.contentBlur, stage, 'opening')
}

function applyReturn(frame: ReturnFrame, stage: Rect) {
  const platterLocal = localRect(frame.platter, stage)
  const dropletLocal = localRect(frame.droplet, stage)
  const platterPath = roundedRectPath(platterLocal, frame.platterRadius)
  const goo = buildGooOutline(platterLocal, frame.platterRadius, dropletLocal, frame.blend, true)
  setClip(glassEl.value, goo.d)
  if (glassEl.value) glassEl.value.style.opacity = String(clamp(frame.remaining / 0.18, 0, 1))
  applyGlassTint(frame.remaining)
  drawShadow(shadowCanvas.value, stage, goo.d, frame.remaining)
  drawRim(rimCanvas.value, stage, goo.d, frame.remaining * Math.min(1, goo.depth / RIM_DEPTH))
  applyGlyph(frame.droplet, frame.glyphOpacity, 0, stage)
  if (frame.reveal > 0.001) {
    setClip(contentClip.value, platterPath)
    applyContent(frame.platter, frame.reveal, frame.contentBlur, stage, 'return')
  } else if (contentEl.value) {
    contentEl.value.style.opacity = '0'
    setClip(contentClip.value, null)
  }
}

function settleRoot() {
  const stage = rootStageRect.value
  if (!stage) return
  rootPhase = 'open'
  currentOpening = null
  const targetLocal = localRect(rootTarget, stage)
  const d = roundedRectPath(targetLocal, CARD_RADIUS)
  setClip(glassEl.value, d)
  if (glassEl.value) {
    glassEl.value.style.backgroundColor = ''
    glassEl.value.style.opacity = '1'
  }
  setClip(contentClip.value, null)
  drawShadow(shadowCanvas.value, stage, d, 1)
  drawRim(rimCanvas.value, stage, d, 1)
  if (glyphClone) glyphClone.style.opacity = '0'
  const el = contentEl.value
  if (el) {
    el.style.left = `${targetLocal.left}px`
    el.style.top = `${targetLocal.top}px`
    el.style.transform = 'none'
    el.style.opacity = '1'
    el.style.filter = 'none'
    el.style.pointerEvents = 'auto'
  }
}

function runOpening() {
  cancelAnimationFrame(rootRaf)
  rootRaf = 0
  rootPhase = 'opening'
  const stage = rootStageRect.value
  if (!stage) return
  if (!motionEnabled()) {
    const frame = openingFrame(OPEN_SECONDS, rootTarget, rootAnchor, hasSource)
    currentOpening = frame
    applyOpening(frame, stage)
    settleRoot()
    return
  }
  const start = performance.now()
  const duration = OPEN_SECONDS * 1000
  const step = (now: number) => {
    if (rootPhase !== 'opening') return
    const t = clamp((now - start) / duration, 0, 1)
    const frame = openingFrame(t * OPEN_SECONDS, rootTarget, rootAnchor, hasSource)
    currentOpening = frame
    applyOpening(frame, stage)
    if (t < 1) rootRaf = requestAnimationFrame(step)
    else {
      currentOpening = null
      settleRoot()
    }
  }
  rootRaf = requestAnimationFrame(step)
}

function cleanupAnchor() {
  if (glyphClone?.parentElement) glyphClone.parentElement.removeChild(glyphClone)
  glyphClone = null
  if (anchorEl && anchorHidden) anchorEl.style.visibility = anchorPrevVisibility
  anchorHidden = false
  anchorPrevVisibility = ''
  anchorEl = null
  anchorTint = ''
  if (glyphLayer.value) glyphLayer.value.innerHTML = ''
}

function hideAnchor() {
  if (!hasSource || !anchorEl || anchorHidden) return
  anchorPrevVisibility = anchorEl.style.visibility
  anchorEl.style.visibility = 'hidden'
  anchorHidden = true
}

function stopRootAnim() {
  cancelAnimationFrame(rootRaf)
  rootRaf = 0
}

function resetSubState() {
  subToken++
  clearTimeout(subHideTimer)
  subHideTimer = undefined
  cancelAnimationFrame(subRaf)
  subRaf = 0
  sub.value = null
  subStageRect.value = null
  subMeasuring.value = false
  subOpen = false
  subClosing = false
  subProgress = 0
  subTarget = null
  subFrom = null
  if (rootStage.value) {
    rootStage.value.style.transform = ''
    rootStage.value.style.transformOrigin = ''
  }
  if (dimEl.value) dimEl.value.style.opacity = '0'
}

async function beginOpen(menu: MenuState) {
  const my = ++token
  stopRootAnim()
  cleanupAnchor()
  resetSubState()
  rootPhase = 'closed'
  pendingAfterClose = null
  rootStageRect.value = null
  view.value = { ...menu }
  measuring.value = true
  await nextTick()
  if (my !== token || ui.menu !== menu || !contentEl.value) return
  contentEl.value.style.cssText = ''
  const box = contentEl.value.getBoundingClientRect()
  const width = Math.max(176, Math.min(264, Math.ceil(box.width)))
  const height = Math.max(1, Math.ceil(box.height))
  rootTarget = placeRoot(menu, width, height)
  rootAnchor = menu.anchor ? { ...menu.anchor.rect } : pointRect(menu.x, menu.y)
  const anchor = menu.anchorEl instanceof HTMLElement && menu.anchorEl.isConnected ? menu.anchorEl : null
  anchorEl = anchor
  hasSource = Boolean(anchor)
  anchorTint = ''
  if (anchor) {
    const bg = getComputedStyle(anchor).backgroundColor
    if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') anchorTint = bg
  }
  if (anchor) {
    const clone = anchor.cloneNode(true) as HTMLElement
    clone.removeAttribute('id')
    clone.style.position = 'absolute'
    clone.style.left = '0'
    clone.style.top = '0'
    clone.style.margin = '0'
    clone.style.width = `${rootAnchor.width}px`
    clone.style.height = `${rootAnchor.height}px`
    clone.style.transformOrigin = '0 0'
    clone.style.pointerEvents = 'none'
    clone.style.boxSizing = 'border-box'
    // Keep the hovered/filled look of the control it replaces; :hover does not apply to the clone.
    if (anchorTint) clone.style.backgroundColor = anchorTint
    clone.style.visibility = 'visible'
    clone.style.opacity = '1'
    clone.style.zIndex = '2'
    glyphClone = clone
    if (glyphLayer.value) {
      glyphLayer.value.innerHTML = ''
      glyphLayer.value.appendChild(clone)
    }
    hideAnchor()
  } else if (glyphLayer.value) {
    glyphLayer.value.innerHTML = ''
  }
  const el = contentEl.value
  el.style.width = `${width}px`
  el.style.height = `${height}px`
  el.style.opacity = '0'
  el.style.transform = 'none'
  el.style.filter = 'none'
  el.style.pointerEvents = 'none'
  if (dimEl.value) dimEl.value.style.opacity = '0'
  const stage = makeStage(rootAnchor, rootTarget)
  rootStageRect.value = stage
  await nextTick()
  if (my !== token || ui.menu !== menu || !rootStageRect.value) return
  const targetLocal = localRect(rootTarget, stage)
  el.style.left = `${targetLocal.left}px`
  el.style.top = `${targetLocal.top}px`
  if (dimEl.value) {
    dimEl.value.style.left = `${targetLocal.left}px`
    dimEl.value.style.top = `${targetLocal.top}px`
    dimEl.value.style.width = `${rootTarget.width}px`
    dimEl.value.style.height = `${rootTarget.height}px`
  }
  if (rootStage.value) {
    rootStage.value.style.transform = ''
    rootStage.value.style.opacity = '1'
    rootStage.value.style.transformOrigin = ''
  }
  pointer = menu.anchor
    ? { x: rootAnchor.left + rootAnchor.width / 2, y: rootAnchor.top + rootAnchor.height / 2 }
    : { x: menu.x, y: menu.y }
  const initial = openingFrame(0, rootTarget, rootAnchor, hasSource)
  currentOpening = initial
  applyOpening(initial, stage)
  measuring.value = false
  runOpening()
}

function finishClose() {
  stopRootAnim()
  rootPhase = 'closed'
  cleanupAnchor()
  resetSubState()
  measuring.value = false
  rootStageRect.value = null
  view.value = null
  const after = pendingAfterClose
  pendingAfterClose = null
  after?.()
}

function beginClose(after?: () => void) {
  if (after) pendingAfterClose = after
  if (rootPhase === 'closing' || rootPhase === 'closed') return
  const stage = rootStageRect.value
  if (!stage) {
    finishClose()
    return
  }
  stopRootAnim()
  resetSubState()
  const wasOpening = rootPhase === 'opening'
  const startFrame = wasOpening ? currentOpening : null
  rootPhase = 'closing'
  currentOpening = null
  if (contentEl.value) contentEl.value.style.pointerEvents = 'none'
  hideAnchor()
  if (hasSource && anchorEl) {
    const bg = getComputedStyle(anchorEl).backgroundColor
    if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') anchorTint = bg
    if (glyphClone && anchorTint) glyphClone.style.backgroundColor = anchorTint
  }
  if (!hasSource || !anchorEl) {
    if (!motionEnabled()) {
      finishClose()
      return
    }
    const anchorLocal = localRect(rootAnchor, stage)
    const originX = anchorLocal.left + anchorLocal.width / 2
    const originY = anchorLocal.top + anchorLocal.height / 2
    const start = performance.now()
    const duration = SHRINK_SECONDS * 1000
    const step = (now: number) => {
      if (rootPhase !== 'closing') return
      const t = clamp((now - start) / duration, 0, 1)
      const shrink = easeOut(t)
      const scale = lerp(1, DISMISS_SCALE, shrink)
      if (rootStage.value) {
        rootStage.value.style.transformOrigin = `${originX}px ${originY}px`
        rootStage.value.style.transform = `scale(${scale})`
        rootStage.value.style.opacity = String(1 - easeInOut(t))
      }
      if (t < 1) rootRaf = requestAnimationFrame(step)
      else finishClose()
    }
    rootRaf = requestAnimationFrame(step)
    return
  }
  let from: Rect
  let fromRadius: number
  let fromDroplet: Rect
  let openingProgress = 1
  if (startFrame) {
    from = startFrame.platter
    fromRadius = startFrame.radius
    openingProgress = clamp(startFrame.progress, 0, 1)
    if (startFrame.droplet) fromDroplet = startFrame.droplet
    else {
      const fc = centerOf(from)
      const ac = centerOf(rootAnchor)
      fromDroplet = fromCenter(
        lerp(ac.x, fc.x, DROPLET_SHARE),
        lerp(ac.y, fc.y, DROPLET_SHARE),
        rootAnchor.width * DROPLET_SHARE,
        rootAnchor.height * DROPLET_SHARE,
      )
    }
  } else {
    from = rootTarget
    fromRadius = CARD_RADIUS
    const fc = centerOf(from)
    const ac = centerOf(rootAnchor)
    fromDroplet = fromCenter(
      lerp(ac.x, fc.x, DROPLET_SHARE),
      lerp(ac.y, fc.y, DROPLET_SHARE),
      rootAnchor.width * DROPLET_SHARE,
      rootAnchor.height * DROPLET_SHARE,
    )
  }
  closingFrom = from
  closingFromRadius = fromRadius
  closingFromDroplet = fromDroplet
  if (!motionEnabled()) {
    finishClose()
    return
  }
  const start = performance.now()
  const duration = DISMISS_SECONDS * 1000
  const step = (now: number) => {
    if (rootPhase !== 'closing') return
    const t = clamp((now - start) / duration, 0, 1)
    const frame = returnFrame(t * DISMISS_SECONDS, from, fromRadius, fromDroplet, rootAnchor, openingProgress)
    applyReturn(frame, stage)
    if (t < 1) rootRaf = requestAnimationFrame(step)
    else finishClose()
  }
  rootRaf = requestAnimationFrame(step)
}

function requestClose(after?: () => void) {
  if (after) pendingAfterClose = after
  if (ui.menu) ui.menu = null
  else beginClose()
}

function dismissOrFold() {
  if (sub.value && subOpen) {
    if (!subClosing) hideSub()
    return
  }
  requestClose()
}

function run(it: MenuItem, e?: MouseEvent) {
  if (it.disabled) return
  if (it.children?.length) {
    if (!it.openOnClick || !(e?.currentTarget instanceof Element)) return
    if (sub.value?.items === it.children && subOpen) {
      if (subClosing) resumeSub()
      else hideSub()
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    void showSub(it.children, { left: rect.left, top: rect.top, width: rect.width, height: rect.height }, it.label)
    return
  }
  if (it.defer || hasSource) {
    requestClose(it.action)
    return
  }
  requestClose()
  it.action?.()
}

function holdSub() {
  clearTimeout(subHideTimer)
  subHideTimer = undefined
}

function onSubEnter() {
  holdSub()
  if (subOpen && subClosing) resumeSub()
}

function scheduleHideSub() {
  if (!sub.value || !subOpen || subClosing) return
  clearTimeout(subHideTimer)
  subHideTimer = setTimeout(() => {
    if (!sub.value || !subOpen || subClosing) return
    if ((subTarget && insideRect(subTarget)) || (subFrom && insideRect(subFrom))) {
      subHideTimer = undefined
      return
    }
    hideSub()
  }, 160)
}

function applySubFrame(p: number) {
  const stage = subStageRect.value
  if (!stage || !subTarget || !subFrom || !sub.value) return
  subProgress = p
  const settled = clamp(p, 0, 1)
  const rect = lerpRect(subFrom, subTarget, p)
  const radius = Math.max(0, lerp(8, CARD_RADIUS, p))
  const local = localRect(rect, stage)
  const d = roundedRectPath(local, radius)
  setClip(subGlass.value, d)
  setClip(subClip.value, d)
  drawShadow(subShadowCanvas.value, stage, d, settled)
  drawRim(subRimCanvas.value, stage, d, settled)
  const el = subContentEl.value
  if (el) {
    const targetLocal = localRect(subTarget, stage)
    el.style.left = `${targetLocal.left}px`
    el.style.top = `${targetLocal.top}px`
    el.style.width = `${subTarget.width}px`
    el.style.height = `${subTarget.height}px`
    el.style.opacity = String(clamp((settled - 0.05) / 0.35, 0, 1))
  }
  const root = rootStage.value
  if (root && rootStageRect.value) {
    const originX = rootTarget.left + rootTarget.width - rootStageRect.value.left
    const originY = rootTarget.top - rootStageRect.value.top
    root.style.transformOrigin = `${originX}px ${originY}px`
    root.style.transform = `scale(${lerp(1, 0.96, settled)})`
  }
  if (dimEl.value) dimEl.value.style.opacity = String(settled * 0.22)
}

function dropSub() {
  resetSubState()
}

function hideSub() {
  if (!sub.value || !subOpen || subClosing) return
  holdSub()
  cancelAnimationFrame(subRaf)
  subRaf = 0
  subClosing = true
  if (!motionEnabled()) {
    dropSub()
    return
  }
  const my = ++subToken
  const startP = subProgress
  const start = performance.now()
  const duration = 0.34
  const step = (now: number) => {
    if (subToken !== my || !subOpen) return
    const elapsed = (now - start) / 1000
    const p = springValue(FOLD_STIFFNESS, FOLD_RATIO, startP, 0, elapsed)
    applySubFrame(p)
    if (elapsed < duration || Math.abs(p) > 0.001) subRaf = requestAnimationFrame(step)
    else { applySubFrame(0); dropSub() }
  }
  subRaf = requestAnimationFrame(step)
}

function resumeSub() {
  if (!sub.value || !subOpen || !subClosing || !subTarget || !subStageRect.value) return
  holdSub()
  const my = ++subToken
  cancelAnimationFrame(subRaf)
  subRaf = 0
  subClosing = false
  const startP = subProgress
  if (!motionEnabled()) {
    applySubFrame(1)
    return
  }
  const start = performance.now()
  const step = (now: number) => {
    if (!subOpen || subClosing || subToken !== my) return
    const elapsed = (now - start) / 1000
    const p = springValue(UNFOLD_STIFFNESS, UNFOLD_RATIO, startP, 1, elapsed)
    applySubFrame(p)
    if (elapsed < 0.42 || Math.abs(p - 1) > 0.001) subRaf = requestAnimationFrame(step)
    else applySubFrame(1)
  }
  subRaf = requestAnimationFrame(step)
}

async function showSub(items: MenuItem[], row: Rect, label: string) {
  holdSub()
  if (sub.value?.items === items && subOpen) {
    if (subClosing) resumeSub()
    return
  }
  const my = ++subToken
  cancelAnimationFrame(subRaf)
  subRaf = 0
  sub.value = { items, label }
  subMeasuring.value = true
  subStageRect.value = null
  subOpen = true
  subClosing = false
  await nextTick()
  if (my !== subToken || !sub.value || !subContentEl.value) return
  subContentEl.value.style.cssText = ''
  const box = subContentEl.value.getBoundingClientRect()
  const width = Math.min(300, Math.max(Math.ceil(box.width), Math.ceil(rootTarget.width * 1.12)))
  const height = Math.max(1, Math.ceil(box.height))
  subFrom = { ...row }
  subTarget = placeSub(row, width, height)
  const stage = makeStage(row, subTarget)
  subStageRect.value = stage
  await nextTick()
  if (my !== subToken || !subStageRect.value || !subContentEl.value) return
  const el = subContentEl.value
  const targetLocal = localRect(subTarget, stage)
  el.style.left = `${targetLocal.left}px`
  el.style.top = `${targetLocal.top}px`
  el.style.width = `${width}px`
  el.style.height = `${height}px`
  el.style.pointerEvents = 'auto'
  applySubFrame(0)
  if (!motionEnabled()) {
    subMeasuring.value = false
    applySubFrame(1)
    return
  }
  const start = performance.now()
  const step = (now: number) => {
    if (!subOpen || subToken !== my) return
    if (subMeasuring.value) subMeasuring.value = false
    const elapsed = (now - start) / 1000
    const p = springValue(UNFOLD_STIFFNESS, UNFOLD_RATIO, 0, 1, elapsed)
    applySubFrame(p)
    if (elapsed < 0.42 || Math.abs(p - 1) > 0.001) subRaf = requestAnimationFrame(step)
    else applySubFrame(1)
  }
  subRaf = requestAnimationFrame(step)
}

function onItemEnter(it: MenuItem, e: MouseEvent) {
  if (!(e.currentTarget instanceof Element)) return
  if (it.children?.length) {
    if (it.openOnClick) return
    const rect = e.currentTarget.getBoundingClientRect()
    void showSub(it.children, { left: rect.left, top: rect.top, width: rect.width, height: rect.height }, it.label)
  } else {
    scheduleHideSub()
  }
}

watch(
  () => ui.menu,
  menu => {
    if (menu) {
      void beginOpen(menu)
    } else if (view.value) {
      if (rootPhase === 'closed') {
        token++
        cleanupAnchor()
        resetSubState()
        measuring.value = false
        rootStageRect.value = null
        view.value = null
      } else if (rootPhase !== 'closing') {
        beginClose()
      }
    }
  },
)

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && ui.menu) {
    e.stopImmediatePropagation()
    dismissOrFold()
  }
}
const onBlurOrResize = () => ui.menu && requestClose()

onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('blur', onBlurOrResize)
  window.addEventListener('resize', onBlurOrResize)
})
onBeforeUnmount(() => {
  token++
  stopRootAnim()
  cleanupAnchor()
  resetSubState()
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('blur', onBlurOrResize)
  window.removeEventListener('resize', onBlurOrResize)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="view"
      class="fl-overlay"
      @pointermove="onPointerMove"
      @pointerdown.self="dismissOrFold()"
      @contextmenu.prevent
      @wheel="dismissOrFold()"
    >
      <div ref="rootStage" class="fl-stage" :class="{ measuring }" :style="stageStyle(rootStageRect)">
        <canvas ref="shadowCanvas" class="fl-layer"></canvas>
        <div ref="glassEl" class="fl-layer fl-glass"></div>
        <canvas ref="rimCanvas" class="fl-layer"></canvas>
        <div ref="glyphLayer" class="fl-layer"></div>
        <div ref="contentClip" class="fl-layer fl-clip">
          <div
            ref="contentEl"
            class="menu-content"
            :class="{ measuring }"
            @pointerdown.stop
            @contextmenu.stop.prevent
            @mouseleave="scheduleHideSub"
          >
            <template v-for="(it, i) in view.items" :key="i">
              <div v-if="it.divider" class="div" />
              <button
                v-else
                type="button"
                class="it"
                :class="{ danger: it.danger, dis: it.disabled, on: it.checked }"
                :disabled="it.disabled"
                role="menuitem"
                @mouseenter="onItemEnter(it, $event)"
                @click="run(it, $event)"
              >
                <span class="ellipsis">{{ it.label }}</span>
                <Icon v-if="it.checked" name="check" :size="14" :stroke="2.2" />
                <Icon v-else-if="it.children?.length" name="chevronRight" :size="13" :stroke="2" />
              </button>
            </template>
          </div>
          <div ref="dimEl" class="fl-dim"></div>
        </div>
      </div>

      <div
        v-if="sub"
        ref="subStage"
        class="fl-stage"
        :class="{ measuring: subMeasuring }"
        :style="stageStyle(subStageRect)"
      >
        <canvas ref="subShadowCanvas" class="fl-layer"></canvas>
        <div ref="subGlass" class="fl-layer fl-glass"></div>
        <canvas ref="subRimCanvas" class="fl-layer"></canvas>
        <div ref="subClip" class="fl-layer fl-clip">
          <div
            ref="subContentEl"
            class="menu-content submenu-content"
            :class="{ measuring: subMeasuring }"
            @pointerdown.stop
            @contextmenu.stop.prevent
            @mouseenter="onSubEnter"
            @mouseleave="scheduleHideSub"
          >
            <button type="button" class="sub-head" @click="hideSub">
              <span class="ellipsis">{{ sub.label }}</span>
              <Icon name="chevronDown" :size="13" :stroke="2" />
            </button>
            <div class="div" />
            <template v-for="(it, i) in sub.items" :key="i">
              <div v-if="it.divider" class="div" />
              <button
                v-else
                type="button"
                class="it"
                :class="{ danger: it.danger, dis: it.disabled, on: it.checked }"
                :disabled="it.disabled"
                role="menuitem"
                @mouseenter="onSubEnter"
                @click="run(it, $event)"
              >
                <span class="ellipsis">{{ it.label }}</span>
                <Icon v-if="it.checked" name="check" :size="14" :stroke="2.2" />
              </button>
            </template>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.fl-overlay {
  position: fixed;
  inset: 0;
  z-index: 300;
}
.fl-stage {
  position: fixed;
  pointer-events: none;
  overflow: visible;
}
.fl-stage.measuring {
  visibility: hidden;
}
.fl-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.fl-glass {
  /* FlClash's dark menu glass: tint alpha 0.63, blur 12, saturation 1.75,
     brightness 1.8; the light glass is surfaceBright at 0.55, brightness 1.1. */
  background: color-mix(in srgb, var(--bg-elev) 63%, transparent);
  backdrop-filter: blur(12px) saturate(1.75) brightness(1.8);
  will-change: clip-path;
}
:global(:root[data-theme='light']) .fl-glass {
  background: color-mix(in srgb, #ffffff 55%, transparent);
  backdrop-filter: blur(12px) saturate(2) brightness(1.1);
}
.fl-clip {
  overflow: visible;
}
.fl-dim {
  position: absolute;
  pointer-events: none;
  background: var(--bg-elev);
  opacity: 0;
}
.menu-content {
  position: absolute;
  display: flex;
  flex-direction: column;
  padding: 5px;
  min-width: 176px;
  max-width: 264px;
  max-height: min(460px, calc(100vh - 24px));
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  transform-origin: 50% 50%;
  pointer-events: auto;
  will-change: transform, opacity, filter;
}
.menu-content.measuring {
  position: fixed !important;
  left: 0 !important;
  top: 0 !important;
  width: max-content !important;
  height: auto !important;
  transform: none !important;
  opacity: 1 !important;
  filter: none !important;
  visibility: hidden;
  pointer-events: none !important;
}
.menu-content.submenu-content {
  max-width: 300px;
}
.it {
  width: 100%;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 10px;
  border-radius: 11px;
  font-size: 12.5px;
  text-align: left;
  color: var(--text);
  white-space: nowrap;
}
.it:hover:not(.dis) {
  background: var(--accent);
  color: #fff;
}
.it.danger {
  color: #e5383b;
}
.it.danger:hover:not(.dis) {
  color: #fff;
}
.it.dis {
  color: var(--text-3);
}
.div {
  height: 1px;
  margin: 4px 8px;
  background: var(--sep);
}
.sub-head {
  width: 100%;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 10px;
  border-radius: 11px;
  font-size: 12.5px;
  color: var(--text);
  text-align: left;
  white-space: nowrap;
}

</style>



