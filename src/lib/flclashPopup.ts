// Port of FlClash's prism_ui popup motion (plugins/prism_ui/lib/popup.dart)
// and goo outline (plugins/prism_ui/lib/goo.dart). Pure math + SVG path strings.

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export const OPEN_SECONDS = 0.45
export const DISMISS_SECONDS = 0.5
export const SHRINK_SECONDS = 0.26
export const DISMISS_SCALE = 0.8
export const CARD_RADIUS = 16 // FlClash uses 24; kept smaller for this desktop UI
export const ITEM_RADIUS = 16
export const DROPLET_BLEND = 28
export const RIM_DEPTH = 8
export const OPEN_CONTENT_BLUR = 4
export const OPEN_BLUR_BUMP = 1.9
export const PLATTER_IN_CONTROL = 0.41
export const DROPLET_SHARE = 0.25
export const GLYPH_UNDER_AT = 0.25
export const MAX_CONTENT_BLUR = 8
/** FlClash fades the returning card out almost at once, leaving bare glass. */
export const RETURN_CONTENT_OUT = 0.1
export const DROPLET_GLYPH_IN = 0.47
export const UNFOLD_STIFFNESS = (2 * Math.PI / 0.42) ** 2
export const UNFOLD_RATIO = 0.72
export const FOLD_STIFFNESS = (2 * Math.PI / 0.34) ** 2
export const FOLD_RATIO = 0.95

const OPEN_STIFFNESS = 400
const OPEN_RATIO = 0.754
const CORNERS_STIFFNESS = 324
const CORNERS_RATIO = 0.75
const CORNERS_DELAY = 0.07
const CORNERS_REACH_PER_WIDTH = 0.48
const DROPLET_STIFFNESS = 165
const DROPLET_RATIO = 0.8

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t
}

/** Closed-form damped spring (mass 1) evaluated at time seconds. */
export function springValue(
  stiffness: number,
  dampingRatio: number,
  from: number,
  to: number,
  time: number,
  initialVelocity = 0,
): number {
  if (time <= 0) return from
  const omega = Math.sqrt(stiffness)
  const x0 = from - to
  const v0 = initialVelocity
  if (dampingRatio < 1 - 1e-6) {
    const omegaD = omega * Math.sqrt(1 - dampingRatio * dampingRatio)
    const a = x0
    const b = (v0 + dampingRatio * omega * x0) / omegaD
    const envelope = Math.exp(-dampingRatio * omega * time)
    return to + envelope * (a * Math.cos(omegaD * time) + b * Math.sin(omegaD * time))
  }
  if (dampingRatio <= 1 + 1e-6) {
    const a = x0
    const b = v0 + omega * x0
    return to + (a + b * time) * Math.exp(-omega * time)
  }
  const root = omega * Math.sqrt(dampingRatio * dampingRatio - 1)
  const r1 = -dampingRatio * omega + root
  const r2 = -dampingRatio * omega - root
  const c1 = (v0 - r2 * x0) / (r1 - r2)
  const c2 = x0 - c1
  return to + c1 * Math.exp(r1 * time) + c2 * Math.exp(r2 * time)
}

export function riseAndFall(time: number, peak: number, sharpness: number): number {
  if (time <= 0) return 0
  const x = time / peak
  return Math.pow(x, sharpness) * Math.exp(sharpness * (1 - x))
}

export function cubicBezierEasing(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const sampleDx = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x
      if (Math.abs(error) < 1e-6) break
      const slope = sampleDx(t)
      if (Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    if (t < 0 || t > 1 || Math.abs(sampleX(t) - x) > 1e-4) {
      let lo = 0
      let hi = 1
      t = x
      for (let i = 0; i < 24; i++) {
        const value = sampleX(t)
        if (Math.abs(value - x) < 1e-6) break
        if (value < x) lo = t
        else hi = t
        t = (lo + hi) / 2
      }
    }
    return sampleY(clamp(t, 0, 1))
  }
}

export const easeIn = cubicBezierEasing(0.42, 0, 1, 1)
export const easeOut = cubicBezierEasing(0, 0, 0.58, 1)
export const easeInOut = cubicBezierEasing(0.42, 0, 0.58, 1)
export const dropletGlyphCurve = cubicBezierEasing(0.25, 0.1, 0.25, 1)

export function centerOf(rect: Rect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

export function fromCenter(x: number, y: number, width: number, height: number): Rect {
  return { left: x - width / 2, top: y - height / 2, width, height }
}

export function deflateRect(rect: Rect, amount: number): Rect {
  return {
    left: rect.left + amount,
    top: rect.top + amount,
    width: rect.width - 2 * amount,
    height: rect.height - 2 * amount,
  }
}

export function inflateRect(rect: Rect, amount: number): Rect {
  return deflateRect(rect, -amount)
}

export function isEmptyRect(rect: Rect): boolean {
  return rect.width <= 0 || rect.height <= 0
}

export function shiftRect(rect: Rect, dx: number, dy: number): Rect {
  return { left: rect.left + dx, top: rect.top + dy, width: rect.width, height: rect.height }
}

export function shortestSide(rect: Rect): number {
  return Math.min(rect.width, rect.height)
}

export function longestSide(rect: Rect): number {
  return Math.max(rect.width, rect.height)
}

export function lerpRect(from: Rect, to: Rect, t: number): Rect {
  return {
    left: lerp(from.left, to.left, t),
    top: lerp(from.top, to.top, t),
    width: lerp(from.width, to.width, t),
    height: lerp(from.height, to.height, t),
  }
}

export function unionRect(a: Rect, b: Rect): Rect {
  const left = Math.min(a.left, b.left)
  const top = Math.min(a.top, b.top)
  const right = Math.max(a.left + a.width, b.left + b.width)
  const bottom = Math.max(a.top + a.height, b.top + b.height)
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
}

export function pointRect(x: number, y: number): Rect {
  return { left: x, top: y, width: 0, height: 0 }
}

function beyondRound(anchor: Rect): { width: number; height: number } {
  return {
    width: Math.max(0, anchor.width - anchor.height),
    height: Math.max(0, anchor.height - anchor.width),
  }
}

export interface OpeningFrame {
  time: number
  platter: Rect
  radius: number
  droplet: Rect | null
  progress: number
  contentOpacity: number
  contentBlur: number
  glyphOpacity: number
  glyphBlur: number
}

/** Port of `_openingOf` + the content/glyph values from `_paintFrame`. */
export function openingFrame(time: number, card: Rect, anchor: Rect, hasSource: boolean): OpeningFrame {
  const progress = springValue(OPEN_STIFFNESS, OPEN_RATIO, 0, 1, time)
  const scale = lerp(PLATTER_IN_CONTROL * shortestSide(anchor) / Math.max(card.width, 1e-6), 1, progress)
  const height = lerp(card.width, card.height, progress)
  const anchorCenter = centerOf(anchor)
  const cardCenter = centerOf(card)
  const toCard = cardCenter.y - anchorCenter.y
  const distance = Math.abs(toCard)
  const sign = toCard === 0 ? 0 : Math.sign(toCard)
  const dip = !hasSource
    ? 0
    : sign *
      (Math.min(1, distance / 30) * 23 + 0.124 * distance) *
      riseAndFall(time, 0.098, 3.3)
  const beyond = beyondRound(anchor)
  const decay = clamp(1 - progress, 0, 1)
  const platter = fromCenter(
    lerp(anchorCenter.x, cardCenter.x, progress),
    lerp(anchorCenter.y, cardCenter.y, progress) + dip,
    Math.max(0, card.width * scale + beyond.width * decay),
    Math.max(0, height * scale + beyond.height * decay),
  )
  const corners =
    CARD_RADIUS +
    card.width * CORNERS_REACH_PER_WIDTH * springValue(CORNERS_STIFFNESS, CORNERS_RATIO, 1, 0, Math.max(0, time - CORNERS_DELAY))
  let droplet: Rect | null = null
  if (hasSource) {
    const extentWidth = anchor.width * lerp(1, DROPLET_SHARE, progress)
    const extentHeight = anchor.height * lerp(1, DROPLET_SHARE, progress)
    const inset = longestSide(anchor) * DROPLET_SHARE / 2 + DROPLET_BLEND + RIM_DEPTH
    const inner = deflateRect(card, inset)
    const sunkX = lerp(anchorCenter.x, cardCenter.x, DROPLET_SHARE)
    const sunkY = lerp(anchorCenter.y, cardCenter.y, DROPLET_SHARE)
    const target = isEmptyRect(inner)
      ? cardCenter
      : {
          x: clamp(sunkX, inner.left, inner.left + inner.width),
          y: clamp(sunkY, inner.top, inner.top + inner.height),
        }
    droplet = fromCenter(
      lerp(anchorCenter.x, target.x, progress),
      lerp(anchorCenter.y, target.y, progress),
      Math.max(0, extentWidth),
      Math.max(0, extentHeight),
    )
  }
  const settled = clamp(progress, 0, 1)
  const under = Math.min(1, settled / GLYPH_UNDER_AT)
  const bump = OPEN_BLUR_BUMP * riseAndFall(time, 0.069, 2.1)
  const contentBlur = Math.sqrt((OPEN_CONTENT_BLUR * (1 - settled)) ** 2 + bump ** 2)
  return {
    time,
    platter,
    radius: Math.max(0, Math.min(height / 2, corners) * scale),
    droplet,
    progress,
    contentOpacity: settled,
    contentBlur,
    glyphOpacity: droplet ? 1 - under : 0,
    glyphBlur: OPEN_CONTENT_BLUR * under,
  }
}

export interface ReturnFrame {
  time: number
  platter: Rect
  platterRadius: number
  droplet: Rect
  progress: number
  remaining: number
  reveal: number
  absorbed: number
  blend: number
  glyphOpacity: number
  contentBlur: number
}

/** Port of the geometry in `_paintReturn`. */
export function returnFrame(
  time: number,
  from: Rect,
  fromRadius: number,
  fromDroplet: Rect,
  anchor: Rect,
  openingProgress = 1,
): ReturnFrame {
  const ringing = 1 - easeIn(clamp((time - 0.4) / 0.1, 0, 1))
  const progress = 1 + (springValue(DROPLET_STIFFNESS, DROPLET_RATIO, 0, 1, time) - 1) * ringing
  const fromCenterPoint = centerOf(from)
  const anchorCenter = centerOf(anchor)
  const toCard = fromCenterPoint.y - anchorCenter.y
  const away = toCard === 0 ? 0 : Math.sign(toCard)
  const dip = Math.min(0.21 * Math.abs(toCard), 22) * riseAndFall(time, 0.072, 2.4)
  const lift = Math.min(0.25 * Math.abs(toCard), 19) * riseAndFall(time, 0.176, 4.9)
  const scale = lerp(1, PLATTER_IN_CONTROL * shortestSide(anchor) / Math.max(from.width, from.height, 1e-6), progress)
  const beyond = beyondRound(anchor)
  const progressClamped = clamp(progress, 0, 1)
  const platter = fromCenter(
    lerp(fromCenterPoint.x, anchorCenter.x, progress),
    lerp(fromCenterPoint.y, anchorCenter.y, progress) + away * dip * ringing,
    Math.max(0, from.width * scale + beyond.width * progressClamped),
    Math.max(0, lerp(from.height, from.width, progress) * scale + beyond.height * progressClamped),
  )
  const platterRadius = Math.max(0, lerp(fromRadius, from.width / 2, progress) * scale)
  const dropletCenter = centerOf(fromDroplet)
  const droplet = fromCenter(
    lerp(dropletCenter.x, anchorCenter.x, progress),
    lerp(dropletCenter.y, anchorCenter.y, progress) - away * lift * ringing,
    lerp(fromDroplet.width, anchor.width, progress),
    lerp(fromDroplet.height, anchor.height, progress),
  )
  const absorbed = easeInOut(clamp((time / DISMISS_SECONDS - 0.6) / 0.3, 0, 1))
  const blend = DROPLET_BLEND * Math.min(1, time / 0.05) * (1 - absorbed)
  const fade = clamp(time / RETURN_CONTENT_OUT, 0, 1)
  const reveal = clamp(openingProgress, 0, 1) * (1 - easeOut(fade))
  const remaining = clamp(1 - progress, 0, 1)
  const glyphOpacity = lerp(0.2, 1, dropletGlyphCurve(clamp(time / DROPLET_GLYPH_IN, 0, 1)))
  return {
    time,
    platter,
    platterRadius,
    droplet,
    progress,
    remaining,
    reveal,
    absorbed,
    blend,
    glyphOpacity,
    contentBlur: MAX_CONTENT_BLUR * (1 - reveal),
  }
}

function fmt(value: number): string {
  return String(Math.round(value * 100) / 100)
}

/** Clockwise rounded rectangle as SVG path data. */
export function roundedRectPath(rect: Rect, radius: number): string {
  const w = rect.width
  const h = rect.height
  if (w <= 0 || h <= 0) return ''
  const x = rect.left
  const y = rect.top
  const r = Math.max(0, Math.min(radius, Math.min(w, h) / 2))
  if (r <= 0.01) {
    return `M${fmt(x)} ${fmt(y)}L${fmt(x + w)} ${fmt(y)}L${fmt(x + w)} ${fmt(y + h)}L${fmt(x)} ${fmt(y + h)}Z`
  }
  const c = r * 0.5522847498
  return (
    `M${fmt(x + r)} ${fmt(y)}` +
    `L${fmt(x + w - r)} ${fmt(y)}` +
    `C${fmt(x + w - r + c)} ${fmt(y)} ${fmt(x + w)} ${fmt(y + r - c)} ${fmt(x + w)} ${fmt(y + r)}` +
    `L${fmt(x + w)} ${fmt(y + h - r)}` +
    `C${fmt(x + w)} ${fmt(y + h - r + c)} ${fmt(x + w - r + c)} ${fmt(y + h)} ${fmt(x + w - r)} ${fmt(y + h)}` +
    `L${fmt(x + r)} ${fmt(y + h)}` +
    `C${fmt(x + r - c)} ${fmt(y + h)} ${fmt(x)} ${fmt(y + h - r + c)} ${fmt(x)} ${fmt(y + h - r)}` +
    `L${fmt(x)} ${fmt(y + r)}` +
    `C${fmt(x)} ${fmt(y + r - c)} ${fmt(x + r - c)} ${fmt(y)} ${fmt(x + r)} ${fmt(y)}` +
    'Z'
  )
}

function roundedDistance(rect: Rect, radius: number, point: Point): number {
  const round = Math.min(radius, shortestSide(rect) / 2)
  const center = centerOf(rect)
  const qx = Math.abs(point.x - center.x) - rect.width / 2 + round
  const qy = Math.abs(point.y - center.y) - rect.height / 2 + round
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round
}

function pillDistance(pill: Rect, point: Point): number {
  return roundedDistance(pill, shortestSide(pill) / 2, point)
}

export function gooPairDepth(a: Rect, radius: number, b: Rect, blend: number): number {
  const corners: Point[] = [
    { x: b.left, y: b.top },
    { x: b.left + b.width, y: b.top },
    { x: b.left, y: b.top + b.height },
    { x: b.left + b.width, y: b.top + b.height },
  ]
  let outermost = -Infinity
  for (const corner of corners) outermost = Math.max(outermost, roundedDistance(a, radius, corner))
  return -outermost - blend
}

function smoothMin(a: number, b: number, blend: number): number {
  const h = clamp(0.5 + 0.5 * (b - a) / blend, 0, 1)
  return lerp(b, a, h) - blend * h * (1 - h)
}

function offChord(from: Point, to: Point, point: Point): number {
  const chordX = to.x - from.x
  const chordY = to.y - from.y
  const length = Math.hypot(chordX, chordY)
  const offsetX = point.x - from.x
  const offsetY = point.y - from.y
  return length === 0 ? Math.hypot(offsetX, offsetY) : Math.abs(offsetX * chordY - offsetY * chordX) / length
}

function douglasPeucker(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points
  const kept: boolean[] = new Array(points.length).fill(false)
  kept[0] = true
  kept[points.length - 1] = true
  const split = (from: number, to: number) => {
    let farthest = 0
    let at = -1
    for (let index = from + 1; index < to; index++) {
      const offset = offChord(points[from], points[to], points[index])
      if (offset > farthest) {
        farthest = offset
        at = index
      }
    }
    if (at >= 0 && farthest > tolerance) {
      kept[at] = true
      split(from, at)
      split(at, to)
    }
  }
  split(0, points.length - 1)
  return points.filter((_, index) => kept[index])
}

const SEED_TURNS = 4
const REACH_DEEP = 2
const REACH_FLOWING = 1

function bridge(
  a: Rect,
  radius: number,
  b: Rect,
  blend: number,
  turns: number,
  tolerance: number,
): Point[][] | null {
  if (blend <= 0 || b.width <= 0 || b.height <= 0) return null
  const toA = (point: Point) => roundedDistance(a, radius, point)
  const field = (point: Point) => smoothMin(toA(point), pillDistance(b, point), blend)
  const center = centerOf(b)
  const limit = longestSide(b) / 2 + longestSide(a) + blend
  const reach = (direction: Point): Point => {
    let inside = 0
    for (let distance = 0; distance < limit;) {
      const point = { x: center.x + direction.x * distance, y: center.y + direction.y * distance }
      const platter = toA(point)
      if (platter < -blend) return point
      const depth = smoothMin(platter, pillDistance(b, point), blend)
      if (depth >= 0) {
        let outside = distance
        for (let step = 0; step < 4; step++) {
          const middle = (inside + outside) / 2
          if (field({ x: center.x + direction.x * middle, y: center.y + direction.y * middle }) < 0) inside = middle
          else outside = middle
        }
        break
      }
      inside = distance
      distance += Math.max(0.5, Math.min(-depth, platter + blend))
    }
    return { x: center.x + direction.x * inside, y: center.y + direction.y * inside }
  }
  const ends: (Point | null)[] = new Array(turns).fill(null)
  const depths: number[] = new Array(turns).fill(0)
  const reachOf = (turn: number): number => {
    const depth = depths[turn % turns]
    return depth < -blend ? REACH_DEEP : depth < blend ? REACH_FLOWING : 0
  }
  const cast = (turn: number) => {
    const angle = (turn / turns) * Math.PI * 2
    const end = reach({ x: Math.cos(angle), y: Math.sin(angle) })
    ends[turn] = end
    depths[turn] = toA(end)
  }
  const skip = (from: number, to: number) => {
    for (let turn = from + 1; turn < to; turn++) {
      if (ends[turn] == null) depths[turn] = depths[from]
    }
  }
  const refine = (from: number, to: number) => {
    if (to - from < 2) return
    const alike = reachOf(from) === reachOf(to)
    if (alike && reachOf(from) !== REACH_FLOWING) {
      skip(from, to)
      return
    }
    const middle = Math.floor((from + to) / 2)
    cast(middle)
    if (
      alike &&
      reachOf(middle) === reachOf(from) &&
      offChord(ends[from]!, ends[to % turns]!, ends[middle]!) <= tolerance
    ) {
      skip(from, to)
      return
    }
    refine(from, middle)
    refine(middle, to)
  }
  for (let turn = 0; turn < turns; turn += SEED_TURNS) cast(turn)
  for (let turn = 0; turn < turns; turn += SEED_TURNS) refine(turn, turn + SEED_TURNS)
  const flows = depths.map(depth => depth < blend)
  if (!flows.includes(true)) return null
  const deep = (turn: number) => depths[turn] < -blend
  const first = flows.includes(false) ? flows.indexOf(false) : 0
  const polygons: Point[][] = []
  let fan: number[] = []
  const close = () => {
    if (fan.length > 1) {
      const rim: Point[] = []
      for (let index = 0; index < fan.length; index++) {
        const turn = fan[index]
        const end = ends[turn]
        if (!end) continue
        if (
          index === 0 ||
          index === fan.length - 1 ||
          !deep(fan[index - 1]) ||
          !deep(turn) ||
          !deep(fan[index + 1])
        ) {
          rim.push(end)
        }
      }
      polygons.push([center, ...douglasPeucker(rim, tolerance)])
    }
    fan = []
  }
  for (let index = 0; index <= turns; index++) {
    const turn = (first + index) % turns
    if (flows[turn]) fan.push(turn)
    else close()
  }
  close()
  return polygons
}

function signedArea(points: Point[]): number {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    area += a.x * b.y - b.x * a.y
  }
  return area / 2
}

function polygonPath(points: Point[]): string {
  if (points.length < 3) return ''
  const ordered = signedArea(points) < 0 ? points.slice().reverse() : points
  let d = `M${fmt(ordered[0].x)} ${fmt(ordered[0].y)}`
  for (let i = 1; i < ordered.length; i++) d += `L${fmt(ordered[i].x)} ${fmt(ordered[i].y)}`
  return d + 'Z'
}

export interface GooOutline {
  d: string
  merged: boolean
  depth: number
}

/** Port of `gooPairOutline`; returns a nonzero-fill SVG path. */
export function buildGooOutline(
  platter: Rect,
  radius: number,
  droplet: Rect | null,
  blend: number,
  coarse = true,
): GooOutline {
  const platterPath = roundedRectPath(platter, radius)
  if (!droplet || droplet.width <= 0 || droplet.height <= 0) {
    return { d: platterPath, merged: true, depth: RIM_DEPTH }
  }
  const pillRadius = shortestSide(droplet) / 2
  const depth = gooPairDepth(platter, radius, droplet, blend)
  if (depth >= 0) return { d: platterPath, merged: true, depth }
  if (gooPairDepth(droplet, pillRadius, platter, blend) >= 0) {
    return { d: roundedRectPath(droplet, pillRadius), merged: true, depth: 0 }
  }
  const turns = coarse ? 64 : 128
  const tolerance = coarse ? 0.15 : 0.05
  const polygons = bridge(platter, radius, droplet, blend, turns, tolerance)
  let d = platterPath + roundedRectPath(droplet, pillRadius)
  if (polygons) for (const polygon of polygons) d += polygonPath(polygon)
  return { d, merged: false, depth }
}
