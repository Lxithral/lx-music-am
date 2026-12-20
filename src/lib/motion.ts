export interface RectLike {
  left: number
  top: number
  width: number
  height: number
}

export interface SpringOptions {
  stiffness?: number
  damping?: number
  mass?: number
  velocity?: number
  restDelta?: number
  restSpeed?: number
}

export function motionEnabled(): boolean {
  if (typeof document === 'undefined') return false
  const root = document.documentElement
  if (root.dataset.motion === 'off') return false
  if (root.classList.contains('perf')) return false
  return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t
}

export function lerpRect(from: RectLike, to: RectLike, t: number): RectLike {
  return {
    left: lerp(from.left, to.left, t),
    top: lerp(from.top, to.top, t),
    width: lerp(from.width, to.width, t),
    height: lerp(from.height, to.height, t),
  }
}

export function rectOf(el: Element): RectLike {
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}

export function pointRect(x: number, y: number): RectLike {
  return { left: x - 2, top: y - 2, width: 4, height: 4 }
}

export interface Spring {
  readonly value: number
  readonly velocity: number
  readonly done: boolean
  retarget(to: number, options?: SpringOptions): void
  cancel(): void
}

export interface SpringControllerOptions extends SpringOptions {
  onUpdate: (value: number, done: boolean) => void
  onDone?: () => void
}

/** A damped spring integrated per frame; retargeting keeps the current velocity. */
export function createSpring(from: number, to: number, options: SpringControllerOptions): Spring {
  let stiffness = options.stiffness ?? 420
  let damping = options.damping ?? 32
  let mass = options.mass ?? 1
  let value = from
  let velocity = options.velocity ?? 0
  let target = to
  let settled = false
  let raf = 0
  let last = 0
  const restDelta = options.restDelta ?? 0.001
  const restSpeed = options.restSpeed ?? 0.02

  const finish = () => {
    value = target
    velocity = 0
    settled = true
    options.onUpdate(value, true)
    options.onDone?.()
  }

  const tick = (now: number) => {
    if (settled) return
    if (!last) last = now
    let remaining = Math.min(0.032, Math.max(0, (now - last) / 1000))
    last = now
    const step = 1 / 240
    while (remaining > 0) {
      const dt = Math.min(step, remaining)
      remaining -= dt
      const accel = (-stiffness * (value - target) - damping * velocity) / mass
      velocity += accel * dt
      value += velocity * dt
    }
    if (Math.abs(value - target) < restDelta && Math.abs(velocity) < restSpeed) {
      finish()
      return
    }
    options.onUpdate(value, false)
    raf = requestAnimationFrame(tick)
  }

  if (Math.abs(target - value) < restDelta && Math.abs(velocity) < restSpeed) {
    queueMicrotask(finish)
  } else {
    raf = requestAnimationFrame(tick)
  }

  return {
    get value() {
      return value
    },
    get velocity() {
      return velocity
    },
    get done() {
      return settled
    },
    retarget(next, nextOptions) {
      target = next
      if (nextOptions) {
        if (nextOptions.stiffness != null) stiffness = nextOptions.stiffness
        if (nextOptions.damping != null) damping = nextOptions.damping
        if (nextOptions.mass != null) mass = nextOptions.mass
        if (nextOptions.velocity != null) velocity = nextOptions.velocity
      }
      settled = false
      last = 0
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(tick)
    },
    cancel() {
      settled = true
      cancelAnimationFrame(raf)
    },
  }
}
