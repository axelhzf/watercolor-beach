import * as THREE from 'three'

// ベニホ, and a seal showing the rock's two towers. Drawn stroke by stroke: no fonts, no one else's mark.
type Stroke = [number, number, number][] // x, y, thickness
const BE: Stroke[] = [[[.04, .60, .05], [.20, .44, .10], [.36, .30, .12], [.46, .30, .10], [.70, .56, .10], [.97, .80, .16]], [[.62, .12, .05], [.74, .27, .10]], [[.78, .03, .05], [.90, .18, .10]]]
const NI: Stroke[] = [[[.20, .27, .12], [.48, .25, .07], [.79, .23, .12]], [[.05, .80, .14], [.48, .77, .08], [.96, .76, .14]]]
const HO: Stroke[] = [[[.08, .30, .12], [.48, .28, .07], [.93, .27, .12]], [[.50, .03, .12], [.51, .45, .09], [.51, .88, .12], [.38, .80, .03]], [[.29, .47, .06], [.20, .64, .09], [.07, .78, .04]], [[.70, .47, .06], [.80, .62, .10], [.93, .74, .12]]]

export function drawSeal() {
  const c = document.createElement('canvas'), W = c.width = 256, H = c.height = 1024, g = c.getContext('2d')!
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round'
  const brush = (s: Stroke, x: number, y: number, size: number, color: string) => {
    g.fillStyle = color
    for (let i = 0; i < s.length - 1; i++) for (let k = 0; k <= 60; k++) {
      const f = k / 60, a = s[i], b = s[i + 1], wob = 1 + .10 * Math.sin((i + f) * 9 + x)
      g.beginPath(); g.ellipse(x + (a[0] + (b[0] - a[0]) * f) * size, y + (a[1] + (b[1] - a[1]) * f) * size, (a[2] + (b[2] - a[2]) * f) * size * .56 * wob, (a[2] + (b[2] - a[2]) * f) * size * .46 * wob, -.5, 0, 7); g.fill()
    }
  }
  ;[BE, NI, HO].forEach((glyph, i) => glyph.forEach(s => brush(s, 38, 30 + i * 218, 180, '#0f0')))
  // seal: a cut red block, the rock left as paper
  g.fillStyle = '#f00'
  g.beginPath(); g.moveTo(30, 744); g.lineTo(222, 738); g.lineTo(228, 930); g.lineTo(222, 938); g.lineTo(34, 940); g.lineTo(27, 930); g.closePath(); g.fill()
  g.fillStyle = '#000'
  const P: [number, number][] = [[44, 878], [62, 862], [70, 822], [76, 808], [84, 812], [90, 800], [100, 806], [104, 836], [112, 850], [120, 826], [126, 794], [136, 780], [140, 762], [150, 762], [152, 780], [164, 796], [172, 830], [178, 858], [194, 870], [212, 878]]
  g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill()
  g.strokeStyle = '#000'; g.lineWidth = 6
  for (const [y, a, b] of [[894, 46, 210], [909, 62, 150], [909, 168, 208], [923, 48, 120], [923, 140, 196]]) { g.beginPath(); g.moveTo(a, y); g.quadraticCurveTo((a + b) / 2, y - 5, b, y + 1); g.stroke() }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4
  return t
}

/** Long kozo fibres, on a tile that repeats. */
export function drawFibres(seed: number) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.lineCap = 'round'
  let s = seed * 7919 + 17; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  for (let i = 0; i < 1500; i++) {
    const long = r() < .12, L = long ? 90 + r() * 190 : 14 + r() * 60, a = r() * 6.283, b = a + (r() - .5) * 2.4, x = r() * S, y = r() * S
    g.strokeStyle = `rgba(255,255,255,${long ? .16 + r() * .30 : .06 + r() * .18})`; g.lineWidth = long ? .9 + r() * 1.1 : .6 + r() * .8
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const X = x + ox, Y = y + oy; if (X < -300 || Y < -300 || X > S + 300 || Y > S + 300) continue
      g.beginPath(); g.moveTo(X, Y); g.bezierCurveTo(X + Math.cos(a) * L * .4, Y + Math.sin(a) * L * .4, X + Math.cos(b) * L * .6, Y + Math.sin(b) * L * .6, X + Math.cos((a + b) / 2) * L, Y + Math.sin((a + b) / 2) * L); g.stroke()
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}
