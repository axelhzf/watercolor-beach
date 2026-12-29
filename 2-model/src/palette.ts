/** Pigments per time of day. Mixed as absorbance (-ln reflectance / paper) so blends behave like ink, not light. */
export const PAPER = '#f1e8d4'

export const SLOTS = [
  'sky0', 'sky1', 'sky2', 'sky3', 'sky4',           // bokashi, top to horizon
  'cloudLit', 'cloudShade', 'sun', 'ridgeLit', 'ridgeShade',
  'seaDeep', 'seaMid', 'seaPale', 'foamShade', 'glitter',
  'rockLit', 'rockMid', 'rockDark', 'cliffLit', 'cliffMid', 'cliffDark',
  'sandWet', 'sandDry', 'line', 'bird',
] as const
type Slot = (typeof SLOTS)[number]
type Key = { t: number; c: Record<Slot, string> }

const gold: Key['c'] = {
  sky0: '#4f7591', sky1: '#9ab4b6', sky2: '#e4d9b4', sky3: '#f3d492', sky4: '#efb768',
  cloudLit: '#f6e6c0', cloudShade: '#c0a690', sun: '#fff0d2', ridgeLit: '#b9b39d', ridgeShade: '#8b949a',
  seaDeep: '#2f6078', seaMid: '#6f9c9f', seaPale: '#c9c9a8', foamShade: '#a9bcbb', glitter: '#fbe9b6',
  rockLit: '#c08f58', rockMid: '#7a5c45', rockDark: '#33303a', cliffLit: '#a99257', cliffMid: '#68603f', cliffDark: '#2c3135',
  sandWet: '#8b8579', sandDry: '#6a5c50', line: '#201d28', bird: '#3a3740',
}
const dusk: Key['c'] = {
  sky0: '#293a63', sky1: '#68738f', sky2: '#b89ba2', sky3: '#e6a58c', sky4: '#f1be84',
  cloudLit: '#f3b596', cloudShade: '#7d7690', sun: '#dc5f42', ridgeLit: '#998aa2', ridgeShade: '#6f6a8c',
  seaDeep: '#2a4268', seaMid: '#647396', seaPale: '#e0a392', foamShade: '#a59bb8', glitter: '#fbd394',
  rockLit: '#b3766a', rockMid: '#5d4358', rockDark: '#25213c', cliffLit: '#8b7162', cliffMid: '#4a444f', cliffDark: '#211f36',
  sandWet: '#756b7e', sandDry: '#463d47', line: '#181528', bird: '#2c2640',
}
const blue: Key['c'] = {
  sky0: '#16264c', sky1: '#2f4c7c', sky2: '#6283a8', sky3: '#9fb2c1', sky4: '#d3b7ab',
  cloudLit: '#a9b4c6', cloudShade: '#4d638c', sun: '#d3b7ab', ridgeLit: '#5f7598', ridgeShade: '#435a84',
  seaDeep: '#17335c', seaMid: '#416790', seaPale: '#93a9bd', foamShade: '#7f9ab8', glitter: '#d8d3cb',
  rockLit: '#5b6b8c', rockMid: '#2f3d61', rockDark: '#141a34', cliffLit: '#4c6076', cliffMid: '#283b53', cliffDark: '#121b33',
  sandWet: '#48648a', sandDry: '#28324c', line: '#0e1226', bird: '#1b2442',
}
const night: Key['c'] = {
  sky0: '#0d1733', sky1: '#172a50', sky2: '#284772', sky3: '#45698f', sky4: '#7593a8',
  cloudLit: '#8ea6b8', cloudShade: '#2b4770', sun: '#f3e9cb', ridgeLit: '#2f4f78', ridgeShade: '#203a61',
  seaDeep: '#0f2347', seaMid: '#274b75', seaPale: '#5c7f9d', foamShade: '#5b7da0', glitter: '#eee7cd',
  rockLit: '#577395', rockMid: '#21365a', rockDark: '#0b122a', cliffLit: '#3b5872', cliffMid: '#182c49', cliffDark: '#0a122a',
  sandWet: '#2b4a71', sandDry: '#16213c', line: '#080c1e', bird: '#101a36',
}
const dawn: Key['c'] = {
  sky0: '#7289ae', sky1: '#a3b3c8', sky2: '#d9cfd2', sky3: '#f0d5c4', sky4: '#f4e0c2',
  cloudLit: '#f5e7d9', cloudShade: '#aeb2c6', sun: '#f6ead0', ridgeLit: '#bcbccb', ridgeShade: '#97a2ba',
  seaDeep: '#4b708f', seaMid: '#89a8b7', seaPale: '#cfd2cd', foamShade: '#b0bfcc', glitter: '#f7ecd4',
  rockLit: '#ab9992', rockMid: '#6b6473', rockDark: '#30344a', cliffLit: '#96977f', cliffMid: '#5e6b66', cliffDark: '#2a3546',
  sandWet: '#8d95a5', sandDry: '#6d6768', line: '#1e2133', bird: '#3c4257',
}
const KEYS: Key[] = [
  { t: 0, c: gold }, { t: 0.10, c: gold }, { t: 0.235, c: dusk }, { t: 0.285, c: dusk }, { t: 0.45, c: blue }, { t: 0.55, c: blue },
  { t: 0.68, c: night }, { t: 0.80, c: night }, { t: 0.91, c: dawn }, { t: 1, c: gold },
]

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
export const linear = (hex: string) => [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16) / 255))
const paper = linear(PAPER)
const absorb = (hex: string) => linear(hex).map((v, i) => Math.max(0, -Math.log(Math.max(0.002, v) / paper[i]!)))
const table = KEYS.map(k => SLOTS.map(s => absorb(k.c[s])))

export function mixPalette(t: number, out: Float32Array) {
  const u = ((t % 1) + 1) % 1
  let i = 0
  while (i < KEYS.length - 2 && u > KEYS[i + 1]!.t) i++
  const a = KEYS[i]!, b = KEYS[i + 1]!
  let k = Math.min(1, Math.max(0, (u - a.t) / (b.t - a.t)))
  k = k * k * (3 - 2 * k)
  SLOTS.forEach((_, s) => { for (let c = 0; c < 3; c++) out[s * 3 + c] = table[i]![s]![c]! * (1 - k) + table[i + 1]![s]![c]! * k })
  return out
}
export const paletteDefines = SLOTS.map((s, i) => `#define P_${s} uPal[${i}]`).join('\n') + `\nuniform vec3 uPal[${SLOTS.length}];\n`
