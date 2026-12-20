// Sound-effect definitions ported from LX Music (src/renderer/plugins/player/index.ts).
export const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const

export type EqFreq = (typeof EQ_FREQS)[number]
export type EqKey = `hz${EqFreq}`
export type EqValues = Record<EqKey, number>

export interface EqPreset extends EqValues {
  id: string
  label: string
}

export interface ConvolutionPreset {
  fileName: string
  label: string
  /** Values as stored in settings: actual gain = value / 10. */
  mainGain: number
  sendGain: number
}

export const EQ_PRESETS: EqPreset[] = [
  { id: 'pop', label: '流行', hz31: 6, hz62: 5, hz125: -3, hz250: -2, hz500: 5, hz1000: 4, hz2000: -4, hz4000: -3, hz8000: 6, hz16000: 4 },
  { id: 'dance', label: '舞曲', hz31: 4, hz62: 3, hz125: -4, hz250: -6, hz500: 0, hz1000: 0, hz2000: 3, hz4000: 4, hz8000: 4, hz16000: 5 },
  { id: 'rock', label: '摇滚', hz31: 7, hz62: 6, hz125: 2, hz250: 1, hz500: -3, hz1000: -4, hz2000: 2, hz4000: 1, hz8000: 4, hz16000: 5 },
  { id: 'classical', label: '古典', hz31: 6, hz62: 7, hz125: 1, hz250: 2, hz500: -1, hz1000: 1, hz2000: -4, hz4000: -6, hz8000: -7, hz16000: -8 },
  { id: 'vocal', label: '人声', hz31: -5, hz62: -6, hz125: -4, hz250: -3, hz500: 3, hz1000: 4, hz2000: 5, hz4000: 4, hz8000: -3, hz16000: -3 },
  { id: 'slow', label: '慢歌', hz31: 5, hz62: 4, hz125: 2, hz250: 0, hz500: -2, hz1000: 0, hz2000: 3, hz4000: 6, hz8000: 7, hz16000: 8 },
  { id: 'electronic', label: '电子乐', hz31: 6, hz62: 5, hz125: 0, hz250: -5, hz500: -4, hz1000: 0, hz2000: 6, hz4000: 8, hz8000: 8, hz16000: 7 },
  { id: 'subwoofer', label: '重低音', hz31: 8, hz62: 7, hz125: 5, hz250: 4, hz500: 0, hz1000: 0, hz2000: 0, hz4000: 0, hz8000: 0, hz16000: 0 },
  { id: 'soft', label: '柔和', hz31: -5, hz62: -5, hz125: -4, hz250: -4, hz500: 3, hz1000: 2, hz2000: 4, hz4000: 4, hz8000: 0, hz16000: 0 },
]

export const EQ_ZERO: EqValues = {
  hz31: 0, hz62: 0, hz125: 0, hz250: 0, hz500: 0, hz1000: 0, hz2000: 0, hz4000: 0, hz8000: 0, hz16000: 0,
}

export const CONVOLUTION_SOURCES = [
  'filter-telephone.wav', 's2_r4_bd.wav', 'bright-hall.wav', 'cinema-diningroom.wav',
  'dining-living-true-stereo.wav', 'living-bedroom-leveled.wav', 'spreader50-65ms.wav',
  's3_r1_bd.wav', 'matrix-reverb1.wav', 'matrix-reverb2.wav', 'cardiod-35-10-spread.wav',
  'tim-omni-35-10-magnetic.wav', 'feedback-spring.wav',
] as const

export const CONVOLUTION_PRESETS: ConvolutionPreset[] = [
  { fileName: 'filter-telephone.wav', label: '电话', mainGain: 0, sendGain: 30 },
  { fileName: 's2_r4_bd.wav', label: '教堂', mainGain: 18, sendGain: 9 },
  { fileName: 'bright-hall.wav', label: '大厅', mainGain: 8, sendGain: 24 },
  { fileName: 'cinema-diningroom.wav', label: '电影院', mainGain: 6, sendGain: 23 },
  { fileName: 'dining-living-true-stereo.wav', label: '餐厅', mainGain: 6, sendGain: 18 },
  { fileName: 'living-bedroom-leveled.wav', label: '卫生间', mainGain: 6, sendGain: 21 },
  { fileName: 'spreader50-65ms.wav', label: '室内', mainGain: 10, sendGain: 25 },
  { fileName: 's3_r1_bd.wav', label: '立体声', mainGain: 18, sendGain: 8 },
  { fileName: 'matrix-reverb1.wav', label: '矩阵混响（1）', mainGain: 15, sendGain: 9 },
  { fileName: 'matrix-reverb2.wav', label: '矩阵混响（2）', mainGain: 13, sendGain: 10 },
  { fileName: 'cardiod-35-10-spread.wav', label: '心形扩散', mainGain: 18, sendGain: 6 },
  { fileName: 'tim-omni-35-10-magnetic.wav', label: '磁性立体声', mainGain: 10, sendGain: 2 },
  { fileName: 'feedback-spring.wav', label: '反馈弹簧', mainGain: 18, sendGain: 8 },
]

export function eqIsFlat(eq: EqValues): boolean {
  return EQ_FREQS.every(f => eq[`hz${f}`] === 0)
}

export function eqMatches(eq: EqValues, preset: EqValues): boolean {
  return EQ_FREQS.every(f => eq[`hz${f}`] === preset[`hz${f}`])
}
