// Mixes the painter's palette. Colours are chosen by eye (hex); this solves how much of each of the 8 pigments,
// laid on washi and mixed by Kubelka-Munk, comes closest. Output: src/palette.json (densities, not colours).
import { writeFileSync } from 'node:fs'

const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const rgb = h => [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255))
const PAPER = '#f2e8d5'
// Each pigment by its look at density 1 over white and over black (Curtis et al. 1997, section 5)
const PIGMENTS = {
  indigo: ['#31477a', '#0b1224'], prussian: ['#2272a4', '#051826'], salmon: ['#ef8768', '#4a2318'], gold: ['#f3bd52', '#3c2b0e'],
  warmGrey: ['#958a7d', '#37322d'], sumi: ['#38353a', '#0b0a0c'], moss: ['#7f8a3e', '#1b200c'], violet: ['#7f6299', '#1a1327'],
}
const KS = Object.values(PIGMENTS).map(([w, b]) => {
  const Rw = rgb(w), Rb = rgb(b), K = [], S = []
  for (let i = 0; i < 3; i++) {
    const a = 0.5 * (Rw[i] + (Rb[i] - Rw[i] + 1) / Rb[i]), q = Math.sqrt(a * a - 1)
    const x = (q * q - (a - Rw[i]) * (a - 1)) / (q * (1 - Rw[i])), s = Math.log((x + 1) / (x - 1)) / 2 / q
    S.push(s); K.push(s * (a - 1))
  }
  return { K, S }
})
const paper = rgb(PAPER)
function look(d) {
  return paper.map((Rg, i) => {
    let K = 1e-5, S = 1e-5
    for (let p = 0; p < 8; p++) { K += d[p] * KS[p].K[i]; S += d[p] * KS[p].S[i] }
    const a = 1 + K / S, b = Math.sqrt(a * a - 1), c = b / Math.tanh(Math.max(b * S, 1e-6))
    return (1 - Rg * (a - c)) / (a - Rg + c)
  })
}
const lab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]
}
function mix(hex) {
  const want = lab(rgb(hex))
  const cost = d => { const g = lab(look(d)); return (g[0] - want[0]) ** 2 * 1.2 + (g[1] - want[1]) ** 2 * 3 + (g[2] - want[2]) ** 2 * 3 + d.reduce((s, x) => s + x, 0) * 0.00005 }
  let best = null, bc = Infinity
  for (let start = 0; start < 4; start++) {
    const d = Array.from({ length: 8 }, (_, i) => (i + start) % 4 === 0 ? 0.4 : 0.05)
    let c = cost(d), step = 0.4
    while (step > 0.002) {
      let moved = false
      for (let p = 0; p < 8; p++) for (const s of [step, -step]) {
        const old = d[p]; d[p] = Math.min(5, Math.max(0, old + s)); const n = cost(d)
        if (n < c - 1e-10) { c = n; moved = true } else d[p] = old
      }
      if (!moved) step *= 0.6
    }
    if (c < bc) { bc = c; best = d }
  }
  return { d: best.map(x => +x.toFixed(3)), err: Math.sqrt(bc) }
}

const NAMES = ['skyTop', 'skyUpper', 'skyMid', 'skyLow', 'skyHorizon', 'cloud', 'cloudLit', 'ridgeFar', 'ridgeNear', 'rockDark', 'rockMid', 'rockLit',
  'cliffDark', 'cliffMid', 'cliffLit', 'seaDeep', 'seaMid', 'seaLight', 'path', 'sandWet', 'sandDry', 'moss', 'foamShade', 'disc']
const TIMES = {
  0: ['#2f6b9e', '#79adc9', '#bfd2c9', '#f0dda9', '#f8e2a8', '#b9c6c9', '#f8e8c4', '#8fa5be', '#6886a6', '#2b2c3a', '#575264', '#c49a68',
    '#2b302f', '#585a40', '#a98a4d', '#215a7c', '#4a8ea2', '#a6c9bd', '#fae09a', '#474a53', '#8d7762', '#7d8440', '#a3bfc9', '#fdf0cc'],
  0.25: ['#24356a', '#5d6da3', '#b796b1', '#dc9096', '#f0b9a6', '#8b7199', '#eeaa9c', '#8c86b0', '#646892', '#211e35', '#413753', '#a8646a',
    '#1f1f31', '#3c354a', '#7d5559', '#2a4672', '#5876a1', '#c0a3b4', '#ee9a78', '#37324a', '#6d5862', '#65683f', '#a5b0cb', '#d8564c'],
  0.5: ['#16254f', '#2b477c', '#5374a4', '#93a4c2', '#dabbb4', '#3e5485', '#a99cb9', '#4b628f', '#324873', '#131a30', '#25314d', '#4a5f80',
    '#131b2c', '#22304c', '#3e536d', '#1a3862', '#38608d', '#8aa4c0', '#dcbfb2', '#1f283f', '#3d4259', '#334641', '#7e96ba', '#efe3d0'],
  0.75: ['#0e1935', '#172a52', '#254371', '#3e608c', '#7290ac', '#20375e', '#91a9be', '#243e68', '#192d50', '#0c1120', '#18243e', '#506c8b',
    '#0c121f', '#152239', '#3a526e', '#11284c', '#234b77', '#6288a8', '#e9dfbd', '#141c30', '#28314a', '#203132', '#6080a1', '#f4ecd2'],
  0.9: ['#5876a6', '#9dabc8', '#dcbec3', '#f4ccb1', '#f8e0b2', '#b1a4bd', '#f7d4be', '#a2a5c4', '#7d86aa', '#322f4a', '#595168', '#bd8c83',
    '#32323f', '#585461', '#a78477', '#39618a', '#779cb6', '#cac3c6', '#fbe0b0', '#53516a', '#938389', '#6e7550', '#b0bdd1', '#fdf0d4'],
}
let worst = 0
const times = Object.entries(TIMES).map(([t, list]) => ({ t: +t, mix: list.map((h, i) => { const m = mix(h); worst = Math.max(worst, m.err); if (m.err > 0.035) console.log('far off', t, NAMES[i], h, m.err.toFixed(3)); return m.d }) })).sort((a, b) => a.t - b.t)
writeFileSync(new URL('../src/palette.json', import.meta.url), JSON.stringify({ paper, K: KS.map(p => p.K), S: KS.map(p => p.S), names: NAMES, times }))
console.log('mixed', NAMES.length * times.length, 'colours, worst error', worst.toFixed(3))
