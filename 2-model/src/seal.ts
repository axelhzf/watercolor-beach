/** Original seal: katakana BE-NI-HO reserved in a vermilion block, with the rock's two towers beneath; plus a pencilled title. */
type P = [number, number]
export function drawSeal(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.round(size * 0.40); c.height = size
  const g = c.getContext('2d')!
  const W = c.width, H = c.height
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5)
  // block with softened, slightly worn corners
  g.fillStyle = '#f00'
  g.beginPath()
  const m = W * 0.07, n = 60
  const pts: P[] = []
  const side = (a: P, b: P) => { for (let i = 0; i < n; i++) { const k = i / n; pts.push([a[0] + (b[0] - a[0]) * k + rnd() * W * 0.022, a[1] + (b[1] - a[1]) * k + rnd() * W * 0.022]) } }
  const q = W * 0.08
  side([m + q, m], [W - m - q, m]); side([W - m, m + q], [W - m, H - m - q]); side([W - m - q, H - m], [m + q, H - m]); side([m, H - m - q], [m, m + q])
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
  g.closePath(); g.fill()
  // carved strokes
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = '#000'
  const stroke = (ps: P[], w0: number, w1: number, ox: number, oy: number, s: number) => {
    for (let i = 0; i < ps.length - 1; i++) {
      const [a, b] = [ps[i]!, ps[i + 1]!]
      for (let k = 0; k <= 40; k++) {
        const t = (i + k / 40) / (ps.length - 1), f = k / 40
        const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, r = (w0 + (w1 - w0) * t) * s * (1 + rnd() * 0.22)
        g.beginPath(); g.arc(ox + x * s, oy + y * s, r, 0, 7); g.fill()
      }
    }
  }
  const s = W * 0.60, ox = W * 0.20
  let oy = H * 0.055
  stroke([[0.0, 0.62], [0.33, 0.24], [0.44, 0.24], [1.0, 0.78]], 0.055, 0.075, ox, oy, s)      // BE
  stroke([[0.66, 0.10], [0.75, 0.26]], 0.05, 0.035, ox, oy, s); stroke([[0.84, 0.02], [0.93, 0.18]], 0.05, 0.035, ox, oy, s)
  oy = H * 0.285
  stroke([[0.16, 0.22], [0.84, 0.20]], 0.055, 0.06, ox, oy, s); stroke([[0.0, 0.74], [1.0, 0.72]], 0.06, 0.07, ox, oy, s)   // NI
  oy = H * 0.50
  stroke([[0.02, 0.27], [0.98, 0.25]], 0.052, 0.058, ox, oy, s)                                 // HO
  stroke([[0.5, 0.0], [0.5, 0.92], [0.40, 0.84]], 0.058, 0.04, ox, oy, s)
  stroke([[0.24, 0.45], [0.06, 0.76]], 0.055, 0.03, ox, oy, s); stroke([[0.76, 0.45], [0.96, 0.74]], 0.04, 0.062, ox, oy, s)
  // the rock
  const rock: P[] = [[0, 1], [.12, .86], [.17, .42], [.25, .36], [.30, .28], [.35, .38], [.42, .33], [.46, .66], [.55, .52], [.60, .22], [.63, .16], [.61, .05], [.70, .03], [.70, .16], [.83, .34], [.86, .84], [1, 1]]
  const ry = H * 0.745, rh = H * 0.175
  g.beginPath(); rock.forEach((p, i) => { const x = ox - W * 0.02 + p[0] * s * 1.06, y = ry + p[1] * rh; if (i) g.lineTo(x, y); else g.moveTo(x, y) }); g.closePath(); g.fill()
  return c
}

export function drawFibres(w: number, h: number, scale: number, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, w, h)
  let s = 7919 + seed * 131
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  const n = Math.round((w * h) / (scale * scale) / 620)
  g.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const long = r() < 0.12
    const x = r() * w, y = r() * h, a = r() * 6.283, L = (long ? 60 + r() * 130 : 8 + r() * 34) * scale
    const k = (r() - 0.5) * 1.6
    const v = r() < 0.62 ? 165 + r() * 60 : 60 + r() * 45
    g.strokeStyle = `rgba(${v},${v},${v},${(long ? 0.20 : 0.16) + r() * 0.20})`
    g.lineWidth = (0.35 + r() * (long ? 0.9 : 0.6)) * scale
    g.beginPath(); g.moveTo(x, y)
    g.bezierCurveTo(x + Math.cos(a) * L * 0.33, y + Math.sin(a) * L * 0.33, x + Math.cos(a + k) * L * 0.66, y + Math.sin(a + k) * L * 0.66, x + Math.cos(a + k * 1.5) * L, y + Math.sin(a + k * 1.5) * L)
    g.stroke()
  }
  return c
}

/** Pencilled title for the lower margin, in whatever book face the system has. */
export function drawTitle(h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  const g = c.getContext('2d')!
  const font = `italic ${Math.round(h * 0.62)}px "Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif`
  g.font = font
  c.width = Math.ceil(g.measureText('Playa de Benijo').width + h * 0.4); c.height = h
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, h)
  g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'right'
  g.fillText('Playa de Benijo', c.width - h * 0.1, h * 0.5)
  return c
}
