<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { promptDialog, toast, ui } from '../stores/ui'
import { defaultSoundEffect, settings, type SavedConvolutionPreset } from '../stores/settings'
import {
  CONVOLUTION_PRESETS,
  EQ_FREQS,
  EQ_PRESETS,
  EQ_ZERO,
  eqIsFlat,
  eqMatches,
  type ConvolutionPreset,
  type EqValues,
} from '../lib/soundPresets'

const fx = settings.soundEffect
const dialogEl = ref<HTMLElement>()

const PITCH_MIN = 50
const PITCH_MAX = 150

function close() {
  ui.soundEffect = false
}

function onKey(e: KeyboardEvent) {
  if (!ui.soundEffect) return
  if (e.key === 'Escape') {
    if (ui.prompt || ui.confirm) return
    e.preventDefault()
    close()
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    // Keep the sidebar's search shortcut from firing behind the dialog.
    e.stopPropagation()
  }
}

watch(
  () => ui.soundEffect,
  async open => {
    if (!open) return
    await nextTick()
    dialogEl.value?.focus()
  },
)
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function freqLabel(f: number) {
  return f >= 1000 ? `${f / 1000}k` : String(f)
}

function signed(v: number) {
  return v > 0 ? `+${v}` : String(v)
}

/* ---- equalizer ---- */
const eqIsNeutral = computed(() => eqIsFlat(fx.biquadFilter))

function applyEq(p: EqValues) {
  for (const f of EQ_FREQS) fx.biquadFilter[`hz${f}`] = p[`hz${f}`]
}

function resetEq() {
  applyEq(EQ_ZERO)
}

function uniqueEqName(base: string) {
  let name = base
  let n = 2
  while (fx.eqPresets.some(p => p.name === name)) name = `${base} (${n++})`
  return name
}

async function saveEqPreset() {
  const input = await promptDialog({ title: '另存均衡器预设', placeholder: '给这个音效起个名字', okLabel: '保存' })
  if (input === null) return
  const base = input.trim()
  if (!base) {
    toast('请输入预设名称')
    return
  }
  const name = uniqueEqName(base.slice(0, 24))
  const values = {} as EqValues
  for (const f of EQ_FREQS) values[`hz${f}`] = fx.biquadFilter[`hz${f}`]
  fx.eqPresets.push({ id: `eq-${uid()}`, name, ...values })
  toast(`已收藏均衡器预设「${name}」`)
}

function removeEqPreset(id: string) {
  const i = fx.eqPresets.findIndex(p => p.id === id)
  if (i < 0) return
  const [removed] = fx.eqPresets.splice(i, 1)
  toast(`已删除预设「${removed.name}」`)
}

/* ---- convolution reverb ---- */
function convActive(p: ConvolutionPreset) {
  return fx.convolution.fileName === p.fileName
}

function convMatches(p: SavedConvolutionPreset) {
  return (
    fx.convolution.fileName === p.fileName &&
    fx.convolution.mainGain === p.mainGain &&
    fx.convolution.sendGain === p.sendGain
  )
}

function setConv(fileName: string, mainGain: number, sendGain: number) {
  fx.convolution.fileName = fileName
  fx.convolution.mainGain = mainGain
  fx.convolution.sendGain = sendGain
}

function toggleConv(p: { fileName: string; mainGain: number; sendGain: number }, active: boolean) {
  if (active) {
    fx.convolution.fileName = ''
    return
  }
  setConv(p.fileName, p.mainGain, p.sendGain)
}

const convIsDefault = computed(
  () => !fx.convolution.fileName && fx.convolution.mainGain === 10 && fx.convolution.sendGain === 0,
)

function resetConv() {
  const d = defaultSoundEffect().convolution
  setConv(d.fileName, d.mainGain, d.sendGain)
}

function uniqueConvName(base: string) {
  let name = base
  let n = 2
  while (fx.convolutionPresets.some(p => p.name === name)) name = `${base} (${n++})`
  return name
}

async function saveConvPreset() {
  if (!fx.convolution.fileName) return
  const input = await promptDialog({ title: '另存混响预设', placeholder: '给这个音效起个名字', okLabel: '保存' })
  if (input === null) return
  const base = input.trim()
  if (!base) {
    toast('请输入预设名称')
    return
  }
  const name = uniqueConvName(base.slice(0, 24))
  fx.convolutionPresets.push({
    id: `conv-${uid()}`,
    name,
    fileName: fx.convolution.fileName,
    mainGain: fx.convolution.mainGain,
    sendGain: fx.convolution.sendGain,
  })
  toast(`已收藏混响预设「${name}」`)
}

function removeConvPreset(id: string) {
  const i = fx.convolutionPresets.findIndex(p => p.id === id)
  if (i < 0) return
  const [removed] = fx.convolutionPresets.splice(i, 1)
  toast(`已删除预设「${removed.name}」`)
}

/* ---- 3D panner ---- */
const pannerIsDefault = computed(
  () => !fx.panner.enable && fx.panner.soundR === 5 && fx.panner.speed === 25,
)

function resetPanner() {
  const d = defaultSoundEffect().panner
  fx.panner.enable = d.enable
  fx.panner.soundR = d.soundR
  fx.panner.speed = d.speed
}

/* ---- pitch shifter ---- */
const pitchPercent = computed(() => Math.round(fx.pitchShifter.playbackRate * 100))

function onPitchInput(e: Event) {
  const v = Math.min(PITCH_MAX, Math.max(PITCH_MIN, Number((e.target as HTMLInputElement).value)))
  fx.pitchShifter.playbackRate = v / 100
}

function resetPitch() {
  fx.pitchShifter.playbackRate = 1
}

/* ---- reset everything (saved favourites stay) ---- */
const allDefault = computed(() => eqIsNeutral.value && convIsDefault.value && pannerIsDefault.value && fx.pitchShifter.playbackRate === 1)

function resetAll() {
  const d = defaultSoundEffect()
  fx.biquadFilter = { ...d.biquadFilter }
  fx.convolution = { ...d.convolution }
  fx.panner = { ...d.panner }
  fx.pitchShifter = { ...d.pitchShifter }
  toast('已重置全部音效')
}
</script>

<template>
  <Transition name="sfx">
    <div v-if="ui.soundEffect" class="sfx-overlay" @pointerdown.self="close">
      <section ref="dialogEl" class="sfx-dialog" role="dialog" aria-modal="true" aria-labelledby="sfx-title" tabindex="-1">
        <header class="sfx-head">
          <div class="sfx-title-wrap">
            <h2 id="sfx-title" class="sfx-title">音效设置</h2>
            <span class="sfx-badge">实验性</span>
          </div>
          <button class="sfx-close" type="button" aria-label="关闭" title="关闭" @click="close">
            <Icon name="x" :size="17" />
          </button>
        </header>

        <div class="sfx-body">
          <!-- Equalizer -->
          <section class="sfx-section">
            <div class="sec-head">
              <div class="sec-name">
                <span class="sec-title">均衡器</span>
                <span class="sec-hint">调节各频段增益，塑造喜欢的声音</span>
              </div>
              <div class="sec-acts">
                <button class="sfx-act" type="button" @click="saveEqPreset">另存预设</button>
                <button class="sfx-act" type="button" :disabled="eqIsNeutral" @click="resetEq">重置</button>
              </div>
            </div>

            <div class="eq-grid">
              <div v-for="f in EQ_FREQS" :key="f" class="eq-band">
                <span class="eq-freq">{{ freqLabel(f) }}</span>
                <input
                  v-model.number="fx.biquadFilter[`hz${f}`]"
                  class="sfx-range"
                  type="range"
                  min="-15"
                  max="15"
                  step="1"
                  :aria-label="`${freqLabel(f)} Hz 增益`"
                />
                <span class="eq-val" :class="{ zero: fx.biquadFilter[`hz${f}`] === 0 }">{{ signed(fx.biquadFilter[`hz${f}`]) }} dB</span>
              </div>
            </div>

            <div class="preset-row">
              <span class="preset-cap">预设</span>
              <div class="chips">
                <button
                  v-for="p in EQ_PRESETS"
                  :key="p.id"
                  class="sfx-chip"
                  :class="{ active: eqMatches(fx.biquadFilter, p) }"
                  type="button"
                  @click="applyEq(p)"
                >{{ p.label }}</button>
                <span v-for="p in fx.eqPresets" :key="p.id" class="saved-chip" :class="{ active: eqMatches(fx.biquadFilter, p) }">
                  <button class="saved-main" type="button" :title="`应用预设「${p.name}」`" @click="applyEq(p)"><span data-i18n-skip>{{ p.name }}</span></button>
                  <button class="saved-del" type="button" title="删除预设" :aria-label="`删除预设「${p.name}」`" @click="removeEqPreset(p.id)">
                    <Icon name="x" :size="11" :stroke="2.2" />
                  </button>
                </span>
              </div>
            </div>
          </section>

          <!-- Convolution reverb -->
          <section class="sfx-section">
            <div class="sec-head">
              <div class="sec-name">
                <span class="sec-title">环境混响</span>
                <span class="sec-hint">模拟不同空间的声音反射</span>
              </div>
              <div class="sec-acts">
                <button class="sfx-act" type="button" :disabled="!fx.convolution.fileName" @click="saveConvPreset">另存预设</button>
                <button class="sfx-act" type="button" :disabled="convIsDefault" @click="resetConv">重置</button>
              </div>
            </div>

            <div class="chips conv-chips">
              <button
                v-for="p in CONVOLUTION_PRESETS"
                :key="p.fileName"
                class="sfx-chip"
                :class="{ active: convActive(p) }"
                type="button"
                @click="toggleConv(p, convActive(p))"
              >{{ p.label }}</button>
              <span v-for="p in fx.convolutionPresets" :key="p.id" class="saved-chip" :class="{ active: convMatches(p) }">
                <button class="saved-main" type="button" :title="`应用预设「${p.name}」`" @click="toggleConv(p, convMatches(p))"><span data-i18n-skip>{{ p.name }}</span></button>
                <button class="saved-del" type="button" title="删除预设" :aria-label="`删除预设「${p.name}」`" @click="removeConvPreset(p.id)">
                  <Icon name="x" :size="11" :stroke="2.2" />
                </button>
              </span>
            </div>

            <div class="knob-row conv-gains" :class="{ off: !fx.convolution.fileName }">
              <div class="knob">
                <div class="knob-head">
                  <span class="knob-label">干声增益</span>
                  <span class="knob-val">{{ fx.convolution.mainGain * 10 }}%</span>
                </div>
                <input
                  v-model.number="fx.convolution.mainGain"
                  class="sfx-range"
                  type="range"
                  min="0"
                  max="50"
                  step="1"
                  :disabled="!fx.convolution.fileName"
                  aria-label="干声增益"
                />
              </div>
              <div class="knob">
                <div class="knob-head">
                  <span class="knob-label">混响增益</span>
                  <span class="knob-val">{{ fx.convolution.sendGain * 10 }}%</span>
                </div>
                <input
                  v-model.number="fx.convolution.sendGain"
                  class="sfx-range"
                  type="range"
                  min="0"
                  max="50"
                  step="1"
                  :disabled="!fx.convolution.fileName"
                  aria-label="混响增益"
                />
              </div>
            </div>
            <p v-if="!fx.convolution.fileName" class="mini-note">点击上方任一环境开启混响，再次点击可关闭。</p>
          </section>

          <!-- 3D panner -->
          <section class="sfx-section">
            <div class="sec-head">
              <div class="sec-name">
                <span class="sec-title">3D 立体环绕</span>
                <span class="sec-tag">需使用耳机</span>
              </div>
              <div class="sec-acts">
                <button class="sfx-act" type="button" :disabled="pannerIsDefault" @click="resetPanner">重置</button>
              </div>
            </div>

            <label class="switch-row" for="sfx-panner-enable">
              <span class="switch-label">启用立体环绕</span>
              <input id="sfx-panner-enable" v-model="fx.panner.enable" class="sfx-switch" type="checkbox" role="switch" />
            </label>
            <div class="knob-row">
              <div class="knob">
                <div class="knob-head">
                  <span class="knob-label">环绕速度</span>
                  <span class="knob-val">{{ fx.panner.speed }}</span>
                </div>
                <input
                  v-model.number="fx.panner.speed"
                  class="sfx-range"
                  type="range"
                  min="1"
                  max="50"
                  step="1"
                  :disabled="!fx.panner.enable"
                  aria-label="环绕速度"
                />
              </div>
              <div class="knob">
                <div class="knob-head">
                  <span class="knob-label">声音距离</span>
                  <span class="knob-val">{{ fx.panner.soundR }}</span>
                </div>
                <input
                  v-model.number="fx.panner.soundR"
                  class="sfx-range"
                  type="range"
                  min="1"
                  max="30"
                  step="1"
                  :disabled="!fx.panner.enable"
                  aria-label="声音距离"
                />
              </div>
            </div>
          </section>

          <!-- Pitch shifter -->
          <section class="sfx-section">
            <div class="sec-head">
              <div class="sec-name">
                <span class="sec-title">音调升降调节</span>
                <span class="sec-hint">改变音高，不改变播放速度</span>
              </div>
              <div class="sec-acts">
                <button class="sfx-act" type="button" :disabled="fx.pitchShifter.playbackRate === 1" @click="resetPitch">重置</button>
              </div>
            </div>
            <div class="pitch-row">
              <span class="pitch-bound">0.50x</span>
              <input
                class="sfx-range pitch-range"
                type="range"
                :min="PITCH_MIN"
                :max="PITCH_MAX"
                step="1"
                :value="pitchPercent"
                aria-label="音调升降比例"
                @input="onPitchInput"
              />
              <span class="pitch-bound">1.50x</span>
              <span class="pitch-val">{{ fx.pitchShifter.playbackRate.toFixed(2) }}x</span>
            </div>
            <p class="mini-note">实时处理会额外占用 CPU；若声音异常，请暂停片刻或降低升降幅度。</p>
          </section>
        </div>

        <footer class="sfx-foot">
          <button class="sfx-act reset-all" type="button" :disabled="allDefault" @click="resetAll">重置全部音效</button>
          <div class="foot-right">
            <span class="foot-note">更改会立即生效并自动保存</span>
            <button class="sfx-done" type="button" @click="close">完成</button>
          </div>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.sfx-overlay {
  position: fixed;
  inset: 0;
  z-index: 480;
  display: grid;
  place-items: center;
  padding: 24px 20px;
  background: rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(3px);
}
.sfx-dialog {
  width: min(700px, calc(100vw - 40px));
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: var(--bg-elev);
  box-shadow: var(--shadow-pop);
  color: var(--text);
  outline: none;
  overflow: hidden;
}
.sfx-head {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px 12px 22px;
}
.sfx-title-wrap {
  display: flex;
  align-items: center;
  gap: 9px;
}
.sfx-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.sfx-badge {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.5;
}
.sfx-close {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--fill);
  color: var(--text-2);
  transition: background 0.15s, color 0.15s;
}
.sfx-close:hover {
  background: var(--fill-strong);
  color: var(--text);
}
.sfx-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 18px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sfx-section {
  padding: 13px 16px 14px;
  border-radius: 12px;
  background: var(--fill);
}
.sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 24px;
  margin-bottom: 8px;
}
.sec-name {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.sec-title {
  font-size: 13.5px;
  font-weight: 650;
  letter-spacing: 0.01em;
  white-space: nowrap;
}
.sec-hint,
.sec-tag {
  color: var(--text-3);
  font-size: 11.5px;
  line-height: 1.4;
}
.sec-hint {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sec-acts {
  flex: none;
  display: flex;
  gap: 4px;
}
.sfx-act {
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 0.15s, color 0.15s;
}
.sfx-act:hover:not(:disabled) {
  background: var(--fill-strong);
  color: var(--text);
}
.sfx-act:disabled {
  opacity: 0.35;
  cursor: default;
}
.sfx-act:focus-visible,
.sfx-close:focus-visible,
.sfx-done:focus-visible,
.sfx-chip:focus-visible,
.saved-main:focus-visible,
.saved-del:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

/* equalizer */
.eq-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px 26px;
}
.eq-band {
  display: grid;
  grid-template-columns: 30px 1fr 50px;
  align-items: center;
  gap: 8px;
  height: 25px;
}
.eq-freq {
  color: var(--text-2);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.eq-val {
  color: var(--text-2);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}
.eq-val.zero {
  color: var(--text-3);
}
.sfx-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 18px;
  min-width: 0;
  margin: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
}
.sfx-range::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: var(--fill-strong);
}
.sfx-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  margin-top: -5px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.18), 0 1px 4px rgba(0, 0, 0, 0.28);
  transition: transform 0.12s;
}
.sfx-range:hover::-webkit-slider-thumb {
  transform: scale(1.1);
}
.sfx-range:active::-webkit-slider-thumb {
  transform: scale(1.18);
  box-shadow: 0 0 0 4px var(--accent-soft), 0 1px 4px rgba(0, 0, 0, 0.28);
}
.sfx-range:focus-visible {
  outline: none;
}
.sfx-range:focus-visible::-webkit-slider-thumb {
  box-shadow: 0 0 0 3px var(--accent-soft), 0 0 0 1px var(--accent);
}
.sfx-range:disabled {
  opacity: 0.4;
  cursor: default;
}

/* preset chips */
.preset-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 9px;
}
.preset-cap {
  flex: none;
  padding-top: 4px;
  color: var(--text-3);
  font-size: 11.5px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}
.sfx-chip {
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--bg-elev);
  color: var(--text-2);
  font-size: 12px;
  white-space: nowrap;
  box-shadow: inset 0 0 0 1px var(--sep);
  transition: background 0.15s, color 0.15s, box-shadow 0.15s;
}
.sfx-chip:hover {
  color: var(--text);
  box-shadow: inset 0 0 0 1px var(--fill-strong);
  background: var(--fill);
}
.sfx-chip.active {
  background: var(--accent);
  color: #fff;
  box-shadow: none;
}
.saved-chip {
  display: inline-flex;
  align-items: center;
  height: 24px;
  max-width: 190px;
  border-radius: 999px;
  background: var(--bg-elev);
  color: var(--text-2);
  box-shadow: inset 0 0 0 1px var(--sep);
  transition: background 0.15s, color 0.15s, box-shadow 0.15s;
}
.saved-chip:hover {
  color: var(--text);
  box-shadow: inset 0 0 0 1px var(--fill-strong);
  background: var(--fill);
}
.saved-chip.active {
  background: var(--accent);
  color: #fff;
  box-shadow: none;
}
.saved-main {
  height: 100%;
  min-width: 0;
  padding: 0 4px 0 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: inherit;
}
.saved-del {
  flex: none;
  width: 20px;
  height: 20px;
  margin-right: 2px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: inherit;
  opacity: 0.55;
  transition: background 0.15s, opacity 0.15s;
}
.saved-del:hover {
  opacity: 1;
  background: var(--fill-strong);
}
.saved-chip.active .saved-del:hover {
  background: rgba(255, 255, 255, 0.22);
}

/* knobs */
.conv-chips {
  margin-bottom: 8px;
}
.knob-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 26px;
}
.knob {
  min-width: 0;
}
.knob-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 1px;
}
.knob-label {
  color: var(--text-2);
  font-size: 12px;
}
.knob-val {
  color: var(--text-2);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}
.knob-row.off .knob-label,
.knob-row.off .knob-val {
  color: var(--text-3);
}
.switch-row {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 7px;
  cursor: pointer;
  user-select: none;
}
.switch-label {
  color: var(--text-2);
  font-size: 12px;
}
.sfx-switch {
  -webkit-appearance: none;
  appearance: none;
  position: relative;
  flex: none;
  width: 36px;
  height: 21px;
  margin: 0;
  border-radius: 11px;
  background: var(--fill-strong);
  cursor: pointer;
  transition: background 0.2s;
}
.sfx-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
  transition: transform 0.22s var(--ease-spring);
}
.sfx-switch:checked {
  background: #30d158;
}
.sfx-switch:checked::after {
  transform: translateX(15px);
}
.sfx-switch:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.mini-note {
  margin: 6px 0 0;
  color: var(--text-3);
  font-size: 11.5px;
  line-height: 1.5;
}

/* pitch */
.pitch-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 2px;
}
.pitch-bound {
  flex: none;
  color: var(--text-3);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.pitch-range {
  flex: 1;
}
.pitch-val {
  flex: none;
  min-width: 48px;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--bg-elev);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

/* footer */
.sfx-foot {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px 14px 18px;
  border-top: 1px solid var(--sep);
}
.sfx-foot .reset-all {
  color: var(--text-2);
}
.foot-right {
  display: flex;
  align-items: center;
  gap: 12px;
}
.foot-note {
  color: var(--text-3);
  font-size: 11.5px;
  white-space: nowrap;
}
.sfx-done {
  height: 30px;
  padding: 0 22px;
  border-radius: var(--radius-ctl);
  background: var(--accent);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  transition: background 0.15s;
}
.sfx-done:hover {
  background: var(--accent-hover);
}

.sfx-enter-active,
.sfx-leave-active {
  transition: opacity 0.18s;
}
.sfx-enter-active .sfx-dialog,
.sfx-leave-active .sfx-dialog {
  transition: transform 0.25s var(--ease-spring);
}
.sfx-enter-from,
.sfx-leave-to {
  opacity: 0;
}
.sfx-enter-from .sfx-dialog,
.sfx-leave-to .sfx-dialog {
  transform: scale(0.96) translateY(6px);
}

@media (max-width: 560px) {
  .eq-grid {
    grid-template-columns: 1fr;
  }
  .knob-row {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .sec-hint {
    display: none;
  }
  .foot-note {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sfx-enter-active,
  .sfx-leave-active,
  .sfx-enter-active .sfx-dialog,
  .sfx-leave-active .sfx-dialog {
    transition: none;
  }
}
</style>
