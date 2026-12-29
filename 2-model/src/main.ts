import * as THREE from 'three'
import './style.css'
import { disposeBaked, makeNoise, OVERSCAN, Screen, Studio, target, type Baked } from './bake'
import { birds, DAY, INTRO, lights, tide, waves } from './clock'
import { linear, mixPalette, PAPER, SLOTS } from './palette'
import { paperFrag } from './paperShader'
import { printFrag, waterFrag } from './printShader'
import { drawFibres, drawSeal, drawTitle } from './seal'
import { skyFrag } from './skyShader'
import { createControls } from './controls'
import { Stagehand } from '../../shared/stagehand'

declare global { interface Window { __ready: boolean; __fps: number; __stats: Record<string, unknown> } }
window.__ready = false
window.__fps = 0

const params = new URLSearchParams(location.search)
const num = (k: string) => (params.has(k) && params.get(k) !== '' && Number.isFinite(Number(params.get(k))) ? Number(params.get(k)) : null)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const still = params.has('still')
const introFreeze = num('intro')
const seed = Math.abs(Math.round(num('seed') ?? 1))
const START_T = 0.17
const STILL_AT = 131.4

function fail(message: string, detail = '') {
  const el = document.getElementById('message')!
  el.hidden = false
  el.querySelector('p')!.textContent = message
  el.querySelector('small')!.textContent = detail
}

async function start() {
  const canvas = document.getElementById('print') as HTMLCanvasElement
  let gl: THREE.WebGLRenderer
  try {
    const ctx = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!ctx) throw new Error('WebGL2 is not available')
    gl = new THREE.WebGLRenderer({ canvas, context: ctx })
  } catch (e) {
    return fail('This painting needs WebGL2, which this browser could not provide.', String(e))
  }
  if (!gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float'))
    return fail('This painting needs floating point drawing surfaces, which this graphics chip does not offer.')
  gl.autoClear = false
  gl.outputColorSpace = THREE.LinearSRGBColorSpace
  gl.debug.onShaderError = (c, _p, vs, fs) => {
    const log = c.getShaderInfoLog(fs) || c.getShaderInfoLog(vs)
    console.error('shader: ' + log)
    fail('A shader could not be compiled on this device.', log ?? '')
  }
  let lost = false
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; fail('The graphics context was lost. The painting returns as soon as the browser gives it back.', 'If it does not, reload the page.') })
  canvas.addEventListener('webglcontextrestored', () => location.reload())

  const screen = new Screen(gl)
  const noise = makeNoise(screen, seed)
  let studio: Studio
  try { studio = await Studio.load() } catch (e) { return fail('The model of the beach could not be loaded.', String(e)) }

  const pal = new Float32Array(SLOTS.length * 3)
  const v4s = (n: number) => Array.from({ length: n }, () => new THREE.Vector4())
  const U = {
    uPal: { value: pal }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2() }, uRect: { value: new THREE.Vector4() },
    uPaper: { value: new THREE.Vector3(...(linear(PAPER) as [number, number, number])) }, uDrift: { value: 0 }, uOver: { value: OVERSCAN }, uLightMix: { value: 0 }, uPx: { value: 0.001 },
    uTide: { value: new THREE.Vector4() }, uWave: { value: v4s(5) }, uPath: { value: v4s(2) }, uBird: { value: v4s(5) }, uBank: { value: [0, 0, 0, 0, 0] },
    uIntro: { value: 99 }, uSealRect: { value: new THREE.Vector4() }, uTitleRect: { value: new THREE.Vector4() }, uMistAmt: { value: 1 },
    tNoise: { value: noise.texture }, tPaper: { value: null as THREE.Texture | null }, tSky: { value: null as THREE.Texture | null },
    tTone: { value: null as THREE.Texture | null }, tLine: { value: null as THREE.Texture | null }, tMirror: { value: null as THREE.Texture | null }, tTitle: { value: null as THREE.Texture | null },
    uLens: { value: new THREE.Vector3(0, 0, 1) }, uLooks: { value: new THREE.Vector3(0, 0, 1) },
    tWater: { value: null as THREE.Texture | null }, tSeal: { value: null as THREE.Texture | null },
  }
  const S = {
    uPal: U.uPal, uTime: U.uTime, uOver: U.uOver, uLightMix: U.uLightMix, uMistAmt: U.uMistAmt, tNoise: U.tNoise, uRes: { value: new THREE.Vector2() },
    tFarTone: { value: null as THREE.Texture | null }, tFarLine: { value: null as THREE.Texture | null },
    uSun: { value: new THREE.Vector4() }, uMoon: { value: new THREE.Vector4() }, uStars: { value: 0 }, uReveal: { value: new THREE.Vector3(1, 1, 1) },
  }
  const W = {
    tPrev: { value: null as THREE.Texture | null }, tNoise: U.tNoise, uRes: { value: new THREE.Vector2() }, uBrush: { value: new THREE.Vector4() },
    uFrom: { value: new THREE.Vector2() }, uDt: { value: 0.016 }, uAspect: { value: 1.5 },
  }
  const mPrint = screen.material(printFrag, U), mSky = screen.material(skyFrag, S), mWater = screen.material(waterFrag, W)
  const maxTex = Math.min(4096, gl.capabilities.maxTextureSize)

  let baked: Baked | null = null, bakedFor = 0, quality = 1
  let paper: THREE.WebGLRenderTarget | null = null, sky: THREE.WebGLRenderTarget | null = null, seal: THREE.Texture | null = null, title: THREE.Texture | null = null
  let water: THREE.WebGLRenderTarget[] = []
  let layoutCss = { x: 0, y: 0, w: 0, h: 0 }

  function layout() {
    const cw = Math.max(200, innerWidth), ch = Math.max(200, innerHeight)
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (cw * ch))) * quality
    const scale = Math.max(0.5, dpr)
    const w = Math.round(cw * scale), h = Math.round(ch * scale)
    gl.setPixelRatio(1); gl.setSize(w, h, false)
    // the sheet fills the window; the image sits a little above the middle, as prints are matted
    const upright = cw / ch < 1.05
    const mx = Math.max(16, cw * (upright ? 0.050 : 0.052)), top = Math.max(16, ch * 0.052), bottom = Math.max(40, ch * 0.088)
    const pw = Math.min(cw - 2 * mx, (ch - top - bottom) * 1.5), ph = pw / 1.5
    const x = (cw - pw) / 2, yTop = upright ? (ch - ph) * 0.40 : top + (ch - top - bottom - ph) / 2
    layoutCss = { x, y: yTop, w: pw, h: ph }
    const px = Math.round(pw * scale), py = Math.round(px / 1.5)
    U.uRes.value.set(w, h)
    U.uRect.value.set(Math.round(x * scale), Math.round(h - yTop * scale - py), px, py)
    U.uPx.value = 1 / Math.min(py, 1000) * (py > 1000 ? 1 : Math.max(0.62, py / 1000))
    if (py < 420) U.uPx.value = 0.9 / py
    // seal: right margin when it is wide enough, otherwise inside the lower right corner of the sheet
    const sh = Math.round(Math.min(ph * 0.135, upright ? 74 : 200) * scale), sw = Math.round(sh * 0.4)
    const right = cw - (x + pw)
    if (upright) U.uSealRect.value.set(U.uRect.value.x + px - sw, U.uRect.value.y - sh - Math.round(16 * scale), sw, sh)
    else if (right * scale > sw * 1.5) U.uSealRect.value.set(Math.round(U.uRect.value.x + px + Math.min(right * scale - sw, sw * 1.9) / 2), U.uRect.value.y, sw, sh)
    else U.uSealRect.value.set(U.uRect.value.x + px - Math.round(sw * 1.42), U.uRect.value.y + Math.round(sw * 0.42), sw, sh)
    document.documentElement.style.setProperty('--print-x', `${x}px`)
    document.documentElement.style.setProperty('--print-w', `${pw}px`)
    document.documentElement.style.setProperty('--print-bottom', `${yTop + ph}px`)

    // light studies, repainted only when the print changes size noticeably
    const bh = Math.min(1500, Math.max(700, Math.round(py * 1.55)))
    if (!baked || Math.abs(bh - bakedFor) / bakedFor > 0.12) {
      if (baked) disposeBaked(baked)
      baked = studio.bake(screen, noise.texture, bh); bakedFor = bh
    }
    U.tTone.value = baked.near.tone.texture; U.tLine.value = baked.near.line.texture
    U.tMirror.value = baked.mirror.tone.texture
    S.tFarTone.value = baked.far.tone.texture; S.tFarLine.value = baked.far.line.texture

    sky?.dispose(); sky = target(Math.min(px, maxTex), Math.round(Math.min(py, maxTex) * 0.58)); S.uRes.value.set(sky.width, sky.height); U.tSky.value = sky.texture
    paper?.dispose(); paper = target(w, h, { type: THREE.UnsignedByteType, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping })
    const fib = new THREE.CanvasTexture(drawFibres(w, h, scale, seed)); fib.colorSpace = THREE.NoColorSpace
    const mp = screen.material(paperFrag, { tNoise: U.tNoise, tFibre: { value: fib }, uRes: U.uRes, uRect: U.uRect, uScale: { value: scale } })
    screen.draw(mp, paper); mp.dispose(); fib.dispose(); U.tPaper.value = paper.texture
    seal?.dispose(); seal = new THREE.CanvasTexture(drawSeal(Math.max(160, sh * 2))); seal.colorSpace = THREE.NoColorSpace; U.tSeal.value = seal
    const th = Math.round(Math.max(17, Math.min(26, ph * 0.031)) * scale), tc = drawTitle(th)
    title?.dispose(); title = new THREE.CanvasTexture(tc); title.colorSpace = THREE.NoColorSpace; U.tTitle.value = title
    if (upright) U.uTitleRect.value.set(U.uRect.value.x, U.uRect.value.y - th - Math.round(14 * scale), tc.width, th)
    else U.uTitleRect.value.set(U.uRect.value.x + px - tc.width, U.uRect.value.y - th - Math.round(9 * scale), tc.width, th)
    const ww = Math.round(w / 3), wh = Math.round(h / 3)
    if (water[0]?.width !== ww || water[0]?.height !== wh) {
      for (const x of water) x.dispose()
      water = [target(ww, wh), target(ww, wh)]
      for (const x of water) { gl.setRenderTarget(x); gl.setClearColor(0, 0); gl.clear() }
      W.uRes.value.set(ww, wh); W.uAspect.value = ww / wh
    }
    skyDirty = true
  }

  // ---------------------------------------------------------------- state
  let skyDirty = true, skyAt = -9
  let held: number | null = num('t')
  const t0 = held ?? (calm ? 0.25 : START_T)
  let day = t0
  let clock = STILL_AT + seed * 3.17
  let intro = introFreeze ?? (params.has('skipIntro') || calm || (still && introFreeze === null) ? INTRO + 1 : 0)
  if (held === null && calm) held = 0.25

  const controls = createControls({
    replay() { intro = 0; if (held === null) day = START_T },
    setTime(t) { held = t; if (t !== null) day = t },
    save() {
      frame(0)
      canvas.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'benijo.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }, 'image/png')
    },
  }, params.get('ui') !== '0')
  controls.show(day, held !== null)
  addEventListener('message', e => {
    const d = e.data as { type?: string; t?: unknown } | null
    if (d?.type !== 'benijo:time') return
    held = typeof d.t === 'number' && Number.isFinite(d.t) ? ((d.t % 1) + 1) % 1 : null
    if (held !== null) day = held
    controls.show(day, held !== null)
    if (still) frame(0)
  })

  // ---------------------------------------------------------------- touch
  const pointer = { on: false, x: 0, y: 0, px: 0, py: 0, moved: false }
  let wetFrames = 0
  const at = (e: { clientX: number; clientY: number }) => { const p = hand.toPage(e.clientX / innerWidth, e.clientY / innerHeight, canvas.width, canvas.height); pointer.x = p.fx; pointer.y = 1 - p.fy }
  let limit = Infinity
  const hand = new Stagehand({
    intro(o) { limit = o.to; if (o.restart) intro = 0 },
    touch(x, y, phase) {
      if (phase === 'up') { pointer.on = false; return }
      at({ clientX: x, clientY: y })
      if (phase === 'down') { pointer.px = pointer.x; pointer.py = pointer.y }
      pointer.on = true
    },
  })
  canvas.addEventListener('pointerdown', e => { at(e); pointer.px = pointer.x; pointer.py = pointer.y; pointer.on = true; canvas.setPointerCapture(e.pointerId) })
  canvas.addEventListener('pointermove', e => { if (pointer.on) at(e) })
  for (const n of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(n, () => { pointer.on = false })

  function stepWater(dt: number) {
    if (pointer.on) wetFrames = 60 * 45
    U.tWater.value = water[0]!.texture
    if (wetFrames <= 0) return
    wetFrames--
    W.uDt.value = Math.min(dt, 0.04); W.tPrev.value = water[0]!.texture
    W.uBrush.value.set(pointer.x, pointer.y, 0.034 * Math.min(1.5, Math.max(0.7, layoutCss.h / innerHeight)), pointer.on ? 5.5 : 0)
    W.uFrom.value.set(pointer.px, pointer.py)
    screen.draw(mWater, water[1]!)
    water.reverse()
    pointer.px = pointer.x; pointer.py = pointer.y
    U.tWater.value = water[0]!.texture
  }

  // ---------------------------------------------------------------- frame
  function frame(dt: number) {
    if (lost) return
    if (!still && introFreeze === null) {
      clock += dt * (calm ? 0.12 : 1)
      if (intro < INTRO + 1) intro = Math.max(intro, Math.min(limit, intro + dt))
      else if (held === null) { day = (day + dt / DAY) % 1; controls.show(day, false) }
    }
    const R = U.uRect.value
    hand.step(dt, { x: R.x, y: R.y, w: R.z, h: R.w }, canvas.width, canvas.height)
    U.uLens.value.fromArray(hand.lens); U.uLooks.value.fromArray(hand.view)
    const L = lights(day), T = clock
    mixPalette(day, pal)
    U.uTime.value = T
    U.uDrift.value = calm ? 0 : 0.055 * Math.sin(T * 0.052)
    U.uLightMix.value = L.lightMix; U.uMistAmt.value = L.mist
    U.uTide.value.fromArray(tide(T))
    waves(T).forEach((w, i) => U.uWave.value[i]!.fromArray(w))
    L.paths.forEach((p, i) => U.uPath.value[i]!.fromArray(p))
    const b = birds(T, seed); b.out.forEach((v, i) => U.uBird.value[i]!.fromArray(v)); U.uBank.value = b.bank
    U.uIntro.value = intro >= INTRO ? 99 : intro
    if (skyDirty || intro < INTRO + 1 || Math.abs(T - skyAt) > 0.12 || dt === 0) {
      S.uSun.value.fromArray(L.sun); S.uMoon.value.fromArray(L.moon); S.uStars.value = L.stars
      screen.draw(mSky, sky); skyAt = T; skyDirty = false
    }
    stepWater(dt)
    screen.draw(mPrint, null)
  }

  layout()
  let resizeTimer = 0
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { layout(); frame(0) }, 120) })

  let last = performance.now(), slow = 0
  const times: number[] = []
  const loop = (now: number) => {
    const raw = now - last
    const dt = Math.min(0.1, raw / 1000); last = now
    frame(dt)
    times.push(raw); if (times.length > 90) times.shift()
    const mean = times.reduce((a, b) => a + b, 0) / times.length
    window.__fps = Math.round((1000 / mean) * 10) / 10
    // scale quality down if the machine cannot keep up
    if (!still && introFreeze === null && times.length === 90 && mean > 21 && document.visibilityState === 'visible') { if (++slow > 60 && quality > 0.6) { quality *= 0.85; slow = 0; times.length = 0; layout() } } else slow = 0
    window.__stats = { quality, w: U.uRes.value.x, h: U.uRes.value.y, day, intro, held }
    if (!window.__ready) requestAnimationFrame(() => { window.__ready = true })
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}

start().catch(e => { console.error(e); fail('Something went wrong while preparing the painting.', String(e)) })
