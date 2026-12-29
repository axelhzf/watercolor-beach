import * as THREE from 'three'
import './style.css'
import { buildControls } from './controls'
import { INTRO, Painter, RUNS } from './painter'
import { params } from './params'
import { RESTED, type Bloom } from './sheet'
import { Stagehand } from '../../shared/stagehand'
import { runSwatch } from './swatch'
import { loadUnderdrawing } from './underdrawing'

declare global { interface Window { __ready: boolean; __fps: number; __benijo: unknown } }
window.__ready = false
window.__fps = 0

const DAY = 240, STILL_SEA = 41.5, STEP = 1 / 60
const say = (text: string) => { const n = document.getElementById('note')!; n.textContent = text; n.hidden = !text }

async function start() {
  const canvas = document.getElementById('print') as HTMLCanvasElement
  const context = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  if (!context) return say('This painting needs WebGL2, which this browser or device does not offer.')
  const renderer = new THREE.WebGLRenderer({ canvas, context })
  renderer.autoClear = false
  const floats = !params.noFloat && !!context.getExtension('EXT_color_buffer_float')
  const type = floats ? THREE.HalfFloatType : THREE.UnsignedByteType
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(frame); say('The graphics device was reset. The painting will start again in a moment.') })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  let frame = 0
  if (params.view === 'swatch') return runSwatch(renderer, floats)

  const painter = new Painter(renderer, await loadUnderdrawing(), type, floats, params.noFloat || !floats ? 1536 : 1024, params.seed)
  painter.view = params.view

  // ---- clocks ----
  const calm = params.reduced
  let day = params.t ?? 0.12                       // begins in late gold, so the first sunset comes soon
  let held = params.t !== null
  let goal: number | null = null                   // a time of day we are easing towards
  let intro = params.intro ?? (params.skipIntro || params.still || calm || !floats ? 60 : 0)
  let sea = STILL_SEA, awake = 0, sinceStill = 9, quality = 1
  let limit = Infinity, rate = 1                    // a page around us may hold the opening back, or hurry it
  const frozen = params.still || params.intro !== null

  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight
    const budget = Math.min(1, Math.sqrt(3.4e6 / (W * H * dpr * dpr)))
    const s = dpr * budget * quality
    renderer.setPixelRatio(1); renderer.setSize(Math.round(W * s), Math.round(H * s), false)
    painter.resize(canvas.width, canvas.height)
  }
  const paintNow = () => { // the whole state at once, the same every time
    painter.setMoment(day, sea, 60)
    if (floats) painter.makeMarks()
    if (intro >= INTRO) { painter.setMoment(day, sea, intro); painter.finish() } else {
      const from = Math.max(0, intro - (intro > RUNS.sky && intro < 24 ? intro - 13 : intro > RUNS.sand ? intro - 33 : 6)), n = Math.round((intro - from) * 60)
      painter.setMoment(day, sea - (intro - from), from)
      painter.still.keep.value = from > 20 ? 1 : 0; painter.living.keep.value = 0
      painter.plateStill(); painter.plateLiving(); painter.still.prime(0, 0); painter.living.prime(0, 0)
      for (let i = 1; i <= n; i++) {
        painter.setMoment(day, sea - (n - i) * STEP, from + i * STEP)
        if (i % 4 === 0) { painter.plateStill(); painter.plateLiving() }
        painter.stepStill(true); painter.stepLiving()
      }
    }
    painter.render(); context.finish()
  }
  size(); paintNow()

  // ---- hands ----
  const blooms: Bloom[] = []
  let last: { u: number; v: number } | null = null
  const fall = (u: number, v: number, reach: number) => {
    if (blooms.length >= 16) blooms.shift()
    blooms.push({ u, v, reach: reach * (0.8 + 0.4 * Math.random()), wide: v < 0.33 ? 1.7 : 1.15, age: 0, life: 4.2 }); awake = 18
  }
  const touch = (e: { clientX: number; clientY: number }, first: boolean) => {
    const { fx, fy } = hand.toPage(e.clientX / innerWidth, e.clientY / innerHeight, canvas.width, canvas.height), p = painter.toPicture(fx * canvas.width, fy * canvas.height)
    if (first) last = null
    if (p.u < 0 || p.u > 1 || p.v < 0 || p.v > 1) { last = null; return }
    if (!last) { fall(p.u, p.v, 0.105); last = p; return }
    // a drag lets fall separate drops, never quite on the path
    if (Math.hypot((p.u - last.u) * 1.5, p.v - last.v) < 0.055) return
    fall(p.u + (Math.random() - 0.5) * 0.018, p.v + (Math.random() - 0.5) * 0.024, 0.07); last = p
  }
  const hand = new Stagehand({
    intro(o) { limit = o.to; rate = Math.min(3, Math.max(1, o.rate ?? 1)); if (o.restart && floats) replay() },
    touch(x, y, phase) { if (phase !== 'up') touch({ clientX: x, clientY: y }, phase === 'down'); else last = null },
  })
  let down = false
  canvas.addEventListener('pointerdown', e => { down = true; canvas.setPointerCapture(e.pointerId); touch(e, true) })
  canvas.addEventListener('pointermove', e => { if (down) touch(e, false) })
  for (const n of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(n, () => { down = false; last = null })

  const setTime = (t: number | null) => {
    if (t === null) { held = false; goal = null; return }
    held = true; goal = ((t % 1) + 1) % 1
    if (frozen) { day = goal; goal = null; window.__ready = false; paintNow(); window.__ready = true } else awake = 14
    ui?.show(goal ?? day, held)
  }
  addEventListener('message', e => {
    const d = e.data as { type?: string; t?: number | null } | null
    if (d && d.type === 'benijo:time' && (d.t === null || Number.isFinite(d.t))) setTime(d.t as number | null)
  })
  const replay = () => { intro = 0; awake = 0; blooms.length = 0; painter.still.keep.value = painter.living.keep.value = 0; painter.setMoment(day, sea, 0); painter.plateStill(); painter.plateLiving(); painter.still.prime(0, 0); painter.living.prime(0, 0) }
  const save = () => {
    painter.render()
    canvas.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'benijo.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }, 'image/png')
  }
  const ui = params.ui ? buildControls({ replay, save, setTime, canReplay: floats }) : null
  ui?.show(day, held)

  let resizing = 0
  addEventListener('resize', () => { clearTimeout(resizing); resizing = window.setTimeout(() => { size(); frozen ? paintNow() : painter.render() }, 120) })
  window.__benijo = { painter, get day() { return day }, get intro() { return intro }, get sea() { return sea }, get canvas() { return [canvas.width, canvas.height] } }

  if (frozen) { window.__ready = true; return }

  // ---- living ----
  let before = performance.now(), owed = 0, slow = 0, frames = 0, tick = 0
  const pace = calm ? 0.12 : 1
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop)
    const dt = Math.min((now - before) / 1000, 0.1), raw = (now - before) / 1000; before = now
    if (raw > 0 && raw < 0.5) window.__fps = window.__fps ? window.__fps * 0.96 + 0.04 / raw : 1 / raw
    const hurry = intro < Math.min(limit, INTRO) ? rate : 1
    hand.step(dt, painter.picture, canvas.width, canvas.height); painter.lens.fromArray(hand.lens); painter.looks.fromArray(hand.view)
    owed = Math.min(owed + dt * hurry, STEP * 2.5 * hurry)
    let moved = false
    while (owed >= STEP * 0.98) {
      owed -= STEP; tick++; moved = true
      sea += STEP * pace; if (intro < limit) intro = Math.min(intro + STEP, 60)
      if (goal !== null) { let d = goal - day; d -= Math.round(d); day = (day + d * 0.035 + 1) % 1; awake = Math.max(awake, 6); if (Math.abs(d) < 0.0008) { day = goal; goal = null } }
      else if (!held && intro >= INTRO) { day = (day + STEP / DAY * (calm ? 0.5 : 1)) % 1; awake = Math.max(awake, 0.5) }
      awake = Math.max(0, awake - STEP); sinceStill += STEP
      painter.setMoment(day, sea, intro)
      painter.shared.uDrift.value.x = Math.sin(sea * 0.052) * 0.0085
      painter.shared.uGlaze.value = 0.17
      const opening = intro < INTRO + 3
      for (const b of blooms) b.age += STEP
      while (blooms.length && blooms[0].age > RESTED) blooms.shift()
      if ((opening && tick % 4 === 0) || sinceStill > (goal !== null ? 0.1 : 0.8)) { painter.plateStill(); sinceStill = 0 }
      if (floats) {
        // nothing on the still sheet moves but light and cloud: a step now and then is enough, unless it is wet
        if (opening || goal !== null || awake > 0.6 || tick % 3 === 0) painter.stepStill(opening, blooms)
        if (tick % 2 === 0) painter.plateLiving()
        painter.stepLiving(blooms)
      } else painter.plateLiving()
    }
    if (moved) painter.render()
    if (tick % 30 === 0) ui?.show(goal ?? day, held)
    // step resolution down when the machine cannot keep up
    if (++frames > 240) { slow = window.__fps < 48 ? slow + 1 : 0; if (slow > 300 && quality > 0.62) { quality *= 0.86; slow = 0; frames = 0; size() } }
    window.__ready = true
  }
  frame = requestAnimationFrame(loop)
}

start().catch((e: unknown) => { console.error(e); say('The painting could not be prepared: ' + (e instanceof Error ? e.message : String(e))) })
