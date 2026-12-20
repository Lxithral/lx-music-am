// Web Audio effects ported from LX Music's player plugin:
// peaking EQ -> phase-vocoder pitch shifter -> [main + convolution] -> compressor -> 3D panner.
// The graph is only created once an effect is actually turned on; with every effect
// neutral the untouched <audio> output is routed straight to the speakers.
import { watch } from 'vue'
import { audio } from '../stores/player'
import { settings, type SoundEffectSettings } from '../stores/settings'
import { toast } from '../stores/ui'
import { CONVOLUTION_SOURCES, EQ_FREQS, type EqFreq } from './soundPresets'

interface Engine {
  ctx: AudioContext
  source: MediaElementAudioSourceNode
  bypassGain: GainNode
  filters: Map<EqFreq, BiquadFilterNode>
  eqLast: BiquadFilterNode
  preFx: GainNode
  /** Dry (original) signal gain in the convolver section. */
  mainGain: GainNode
  convolver: ConvolverNode
  /** Wet (convolved) signal gain. */
  sendGain: GainNode
  compressor: DynamicsCompressorNode
  panner: PannerNode
  directPost: GainNode
  pannerPost: GainNode
  worklet: AudioWorkletNode | null
  pitchParam: AudioParam | null
  pitchConnected: boolean
  pitchLoading: boolean
  pitchFailed: boolean
  pitchWanted: number
  pannerTimer: number | null
  pannerRad: number
  pannerSpeedMs: number
  pannerOn: boolean
  pannerR: number
  convFile: string
  convToken: number
}

let engine: Engine | null = null
let initialized = false

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

const SR = '/sfx/pitch-worklet.js'
const CONVOLUTION_DIR = '/sfx/convolution/'
const validConvolution = (file: string): boolean => (CONVOLUTION_SOURCES as readonly string[]).includes(file)

const bufferCache = new Map<string, AudioBuffer>()
const bufferLoads = new Map<string, Promise<AudioBuffer>>()
let convFailedFile = ''

function loadConvolutionBuffer(ctx: AudioContext, file: string): Promise<AudioBuffer> {
  const hit = bufferCache.get(file)
  if (hit) return Promise.resolve(hit)
  const pending = bufferLoads.get(file)
  if (pending) return pending
  const p = (async () => {
    const res = await fetch(`${CONVOLUTION_DIR}${file}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer())
    bufferCache.set(file, buffer)
    convFailedFile = ''
    return buffer
  })().finally(() => bufferLoads.delete(file))
  bufferLoads.set(file, p)
  return p
}

function createEngine(): Engine {
  const ctx = new AudioContext({ latencyHint: 'playback' })
  const source = ctx.createMediaElementSource(audio)

  // Source -> bypass (used while all effects are neutral) -> output.
  const bypassGain = ctx.createGain()
  bypassGain.gain.value = 1
  source.connect(bypassGain)
  bypassGain.connect(ctx.destination)

  // Source -> ten peaking filters (same frequencies / Q as LX Music).
  const filters = new Map<EqFreq, BiquadFilterNode>()
  let prev: AudioNode = source
  for (const freq of EQ_FREQS) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'peaking'
    filter.frequency.value = freq
    filter.Q.value = 1.4
    filter.gain.value = 0
    prev.connect(filter)
    prev = filter
    filters.set(freq, filter)
  }
  const eqLast = filters.get(EQ_FREQS[EQ_FREQS.length - 1])!
  const preFx = ctx.createGain()
  eqLast.connect(preFx)

  // Convolver section: preFx -> mainGain -------------------------\
  //                       preFx -> convolver -> sendGain ---> compressor
  const mainGain = ctx.createGain()
  mainGain.gain.value = 1
  const convolver = ctx.createConvolver()
  const sendGain = ctx.createGain()
  sendGain.gain.value = 0
  const compressor = ctx.createDynamicsCompressor()
  preFx.connect(mainGain)
  mainGain.connect(compressor)
  preFx.connect(convolver)
  convolver.connect(sendGain)
  sendGain.connect(compressor)

  // Post section: panner is bypassed with an equal-level dry path when disabled.
  const panner = ctx.createPanner()
  const directPost = ctx.createGain()
  directPost.gain.value = 0
  const pannerPost = ctx.createGain()
  pannerPost.gain.value = 0
  compressor.connect(directPost)
  compressor.connect(panner)
  panner.connect(pannerPost)
  directPost.connect(ctx.destination)
  pannerPost.connect(ctx.destination)

  const created: Engine = {
    ctx, source, bypassGain, filters, eqLast, preFx, mainGain, convolver, sendGain, compressor,
    panner, directPost, pannerPost,
    worklet: null, pitchParam: null, pitchConnected: false, pitchLoading: false, pitchFailed: false, pitchWanted: 1,
    pannerTimer: null, pannerRad: 0, pannerSpeedMs: 0, pannerOn: false, pannerR: 0.5,
    convFile: '', convToken: 0,
  }
  void ctx.resume().catch(() => {})
  return created
}

function applyEq(eng: Engine, eq: SoundEffectSettings['biquadFilter']) {
  for (const freq of EQ_FREQS) {
    eng.filters.get(freq)!.gain.value = clamp(eq[`hz${freq}`], -15, 15, 0)
  }
}

function applyConvolution(eng: Engine, conv: SoundEffectSettings['convolution'] | null) {
  eng.convToken++
  if (!conv || !conv.fileName || !validConvolution(conv.fileName)) {
    eng.convFile = ''
    eng.convolver.buffer = null
    eng.mainGain.gain.value = 1
    eng.sendGain.gain.value = 0
    return
  }
  const file = conv.fileName
  const main = clamp(conv.mainGain, 0, 50, 10) / 10
  const send = clamp(conv.sendGain, 0, 50, 0) / 10
  if (eng.convFile === file && eng.convolver.buffer) {
    eng.mainGain.gain.value = main
    eng.sendGain.gain.value = send
    return
  }
  // Until the impulse response is decoded the original signal passes at unity.
  eng.convFile = ''
  eng.convolver.buffer = null
  eng.mainGain.gain.value = 1
  eng.sendGain.gain.value = 0
  const token = eng.convToken
  void loadConvolutionBuffer(eng.ctx, file)
    .then(buffer => {
      if (engine !== eng || eng.convToken !== token) return
      eng.convolver.buffer = buffer
      eng.convFile = file
      eng.mainGain.gain.value = main
      eng.sendGain.gain.value = send
    })
    .catch(err => {
      console.warn('sound effect convolution', err)
      if (engine === eng && eng.convToken === token) {
        eng.convFile = ''
        eng.convolver.buffer = null
        eng.mainGain.gain.value = 1
        eng.sendGain.gain.value = 0
      }
      if (convFailedFile !== file) {
        convFailedFile = file
        toast('环境混响音效加载失败', 'error', 4000)
      }
    })
}

function stopPanner(eng: Engine) {
  if (eng.pannerTimer != null) {
    window.clearInterval(eng.pannerTimer)
    eng.pannerTimer = null
  }
  eng.pannerOn = false
  eng.pannerRad = 0
  eng.panner.positionX.value = 0
  eng.panner.positionY.value = 0
  eng.panner.positionZ.value = 0
}

function applyPanner(eng: Engine, panner: SoundEffectSettings['panner']) {
  if (!panner.enable) {
    if (eng.pannerOn || eng.pannerTimer != null) stopPanner(eng)
    return
  }
  eng.pannerR = clamp(panner.soundR, 1, 30, 5) / 10
  // LX: speed 1..50 -> one degree every (2 * speed) milliseconds; defaults to 50 ms.
  const ms = Math.max(2, Math.round(clamp(panner.speed, 1, 50, 25) * 2))
  if (eng.pannerOn && eng.pannerSpeedMs === ms) return
  if (eng.pannerTimer != null) window.clearInterval(eng.pannerTimer)
  eng.pannerRad = 0
  eng.pannerOn = true
  eng.pannerSpeedMs = ms
  eng.pannerTimer = window.setInterval(() => {
    if (engine !== eng) return
    eng.pannerRad += 1
    if (eng.pannerRad > 360) eng.pannerRad -= 360
    const rad = (eng.pannerRad * Math.PI) / 180
    eng.panner.positionX.value = Math.sin(rad) * eng.pannerR
    eng.panner.positionY.value = Math.cos(rad) * eng.pannerR
    eng.panner.positionZ.value = Math.cos(rad) * eng.pannerR
  }, ms)
}

function routePitch(eng: Engine, throughWorklet: boolean) {
  const next = throughWorklet && !!eng.worklet
  if (eng.pitchConnected === next) return
  eng.eqLast.disconnect()
  if (next && eng.worklet) eng.eqLast.connect(eng.worklet)
  else eng.eqLast.connect(eng.preFx)
  eng.pitchConnected = next
}

function loadPitchWorklet(eng: Engine) {
  if (eng.pitchLoading || eng.pitchFailed || eng.worklet) return
  eng.pitchLoading = true
  void (async () => {
    try {
      if (!eng.ctx.audioWorklet) throw new Error('AudioWorklet is not available')
      await eng.ctx.audioWorklet.addModule(SR)
      if (engine !== eng) return
      const node = new AudioWorkletNode(eng.ctx, 'phase-vocoder-processor', { outputChannelCount: [2] })
      node.connect(eng.preFx)
      const param = node.parameters.get('pitchFactor')
      if (!param) throw new Error('pitchFactor parameter is missing')
      eng.worklet = node
      eng.pitchParam = param
      if (Math.abs(eng.pitchWanted - 1) > 0.0001) {
        param.value = eng.pitchWanted
        routePitch(eng, true)
      }
    } catch (err) {
      console.warn('sound effect pitch shifter', err)
      eng.pitchFailed = true
      toast('音调升降调节加载失败', 'error', 4000)
    } finally {
      eng.pitchLoading = false
    }
  })()
}

function applyPitch(eng: Engine, rate: number) {
  eng.pitchWanted = rate
  const wanted = Math.abs(rate - 1) > 0.0001
  if (!wanted) {
    if (eng.pitchConnected) {
      if (eng.pitchParam) eng.pitchParam.value = 1
      routePitch(eng, false)
    }
    return
  }
  if (!eng.worklet) {
    loadPitchWorklet(eng)
    return
  }
  if (eng.pitchParam) eng.pitchParam.value = rate
  routePitch(eng, true)
}

function syncSoundEffects() {
  const fx = settings.soundEffect
  const eqActive = EQ_FREQS.some(f => clamp(fx.biquadFilter[`hz${f}`], -15, 15, 0) !== 0)
  const convActive = !!fx.convolution.fileName && validConvolution(fx.convolution.fileName)
  const pannerActive = !!fx.panner.enable
  const rate = clamp(fx.pitchShifter.playbackRate, 0.5, 1.5, 1)
  const pitchActive = Math.abs(rate - 1) > 0.0001
  const active = eqActive || convActive || pannerActive || pitchActive
  if (!engine) {
    if (!active) return
    engine = createEngine()
  }
  const eng = engine
  applyEq(eng, fx.biquadFilter)
  applyConvolution(eng, convActive ? fx.convolution : null)
  applyPanner(eng, fx.panner)
  applyPitch(eng, rate)
  // With all effects neutral the untouched stereo element output passes straight through.
  eng.bypassGain.gain.value = active ? 0 : 1
  eng.directPost.gain.value = active && !pannerActive ? 1 : 0
  eng.pannerPost.gain.value = active && pannerActive ? 1 : 0
  void eng.ctx.resume().catch(() => {})
}

const unlockAudio = () => {
  if (engine && engine.ctx.state !== 'running') void engine.ctx.resume().catch(() => {})
}

/** Called once after settings have loaded. Safe to call when every effect is off. */
export function initSoundEffects() {
  if (initialized) return
  initialized = true
  document.addEventListener('pointerdown', unlockAudio, true)
  document.addEventListener('keydown', unlockAudio, true)
  audio.addEventListener('playing', unlockAudio)
  watch(() => settings.soundEffect, syncSoundEffects, { deep: true, immediate: true })
}
