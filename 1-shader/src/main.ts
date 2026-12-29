import { Controls } from './controls'
import { Painting } from './painting'
import { Stagehand } from '../../shared/stagehand'

declare global {
  interface Window { __ready: boolean; __fps: number }
}

const DAY = 240
const OPENING = 40
const STILL_TIME = 137
const DONE = 1000

const query = new URLSearchParams(location.search)
const number = (key: string) => {
  const raw = query.get(key)
  if (raw === null || raw === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}
const wrap = (t: number) => (t > 1 || t < 0 ? ((t % 1) + 1) % 1 : t)

const canvas = document.querySelector<HTMLCanvasElement>('#sheet')!
const message = document.querySelector<HTMLDivElement>('#message')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

const still = query.has('still')
const frozenIntro = number('intro')
const seed = number('seed') ?? 1

let painting: Painting | null = null
let held: number | null = number('t') === null ? null : wrap(number('t')!)
let clock = held ?? 0.2 // the opening ends shortly before the sun touches the sea
let intro = frozenIntro ?? (query.has('skipIntro') || still || reduced.matches ? DONE : 0)
let time = STILL_TIME
let last = 0
let dirty = true
let quality = 1
let limit = Infinity
window.__ready = false
window.__fps = 0
if (held === null && reduced.matches) held = 0.25

function say(text: string, reload = true) {
  message.replaceChildren(text)
  if (reload) {
    const b = document.createElement('button')
    b.textContent = 'Take a new sheet'
    b.onclick = () => location.reload()
    message.append(b)
  }
  message.hidden = false
}

function fit() {
  if (!painting) return
  const ratio = Math.min(devicePixelRatio || 1, 2)
  // never more than about 3.3 million pixels of paint per frame
  const cap = Math.sqrt(3.3e6 / (innerWidth * innerHeight))
  painting.resize(innerWidth, innerHeight, Math.max(0.6, Math.min(ratio, cap) * quality))
  dirty = true
}

function start() {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  if (!gl) return say('This painting needs WebGL2, which this browser does not offer.', false)
  try {
    painting = new Painting(gl, seed)
    fit()
    message.hidden = true
  } catch (e) {
    painting = null
    say(e instanceof Error ? e.message.slice(0, 300) : 'The painting could not be prepared.')
    console.error(e)
  }
}

const now = () => held ?? clock

const samples: number[] = []
let slow = 0
function measure(dt: number) {
  samples.push(dt)
  if (samples.length > 90) samples.shift()
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length
  window.__fps = Math.round(10 / mean) / 10
  if (samples.length < 90 || quality < 0.6) return
  slow = window.__fps < 48 ? slow + 1 : 0
  if (slow > 60) {
    quality *= 0.84
    slow = 0
    samples.length = 0
    fit()
  }
}

function frame(ms: number) {
  requestAnimationFrame(frame)
  if (!painting || painting.wet) dirty = true
  if (!painting) return
  const raw = last ? (ms - last) / 1000 : 0
  last = ms
  const dt = Math.min(raw, 0.1)
  const moving = !still && frozenIntro === null
  if (moving) {
    time += dt * (reduced.matches ? 0.12 : 1)
    if (intro < OPENING + 4) intro = Math.max(intro, Math.min(limit, intro + dt))
    else if (held === null) clock = (clock + dt / DAY) % 1
  }
  if (raw > 0 && raw < 0.5) measure(raw)
  if (!moving && !dirty) return
  const { x, y, w, h } = painting.print, k = canvas.width / innerWidth
  hand.step(dt, { x: x * k, y: canvas.height - (y + h) * k, w: w * k, h: h * k }, canvas.width, canvas.height)
  painting.lens = hand.lens
  painting.looks = hand.view
  dirty = hand.moving
  painting.render({ t: now(), time, intro, dt })
  controls?.show(now(), held !== null)
  window.__ready = true
}

const controls = query.get('ui') === '0' ? null : new Controls({
  replay() {
    intro = 0
    painting?.dryAll()
    if (held === null) clock = 0.2
    dirty = true
  },
  hold(t) { held = t; dirty = true },
  toggleCycle() {
    if (held === null) held = clock
    else { clock = held % 1; held = null }
    dirty = true
  },
  save() {
    painting?.render({ t: now(), time, intro, dt: 0 })
    canvas.toBlob(blob => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'benijo.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    }, 'image/png')
  },
})

// clear water from the visitor's hand
let pressing = false
const hand = new Stagehand({
  intro(o) { limit = o.to; if (o.restart) { intro = 0; painting?.dryAll() } },
  touch(x, y, phase) {
    if (phase === 'up') return painting?.lift()
    if (phase === 'down') painting?.lift()
    wet({ clientX: x, clientY: y }, phase === 'down')
  },
  changed() { dirty = true },
})
function wet(e: { clientX: number; clientY: number }, first: boolean) {
  if (!painting) return
  const { x, y, w, h } = painting.print
  const p = hand.toPage(e.clientX / innerWidth, e.clientY / innerHeight, canvas.width, canvas.height)
  painting.drop({ u: (p.fx * innerWidth - x) / w, v: 1 - (p.fy * innerHeight - y) / h, radius: first ? 0.05 : 0.038, strength: first ? 11 : 9 }, first)
  dirty = true
}
canvas.addEventListener('pointerdown', e => {
  pressing = true
  painting?.lift()
  canvas.setPointerCapture(e.pointerId)
  wet(e, true)
})
canvas.addEventListener('pointermove', e => pressing && wet(e, false))
for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, () => { pressing = false; painting?.lift() })

addEventListener('message', e => {
  const d = e.data
  if (!d || d.type !== 'benijo:time') return
  if (d.t === null) { if (held !== null) clock = held % 1; held = null }
  else if (Number.isFinite(d.t)) held = wrap(Number(d.t))
  dirty = true
})

addEventListener('resize', fit)
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault()
  painting = null
  window.__ready = false
  say('The water spilled: the browser took the graphics away. It should come back by itself.')
})
canvas.addEventListener('webglcontextrestored', start)

start()
requestAnimationFrame(frame)
