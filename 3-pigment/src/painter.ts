import * as THREE from 'three'
import { makeTarget, Pass, type Uniforms } from './gpu'
import { lightAt, mixPalette, nightAt, pal, pigments } from './palette'
import { drawFibres, drawSeal } from './seal'
import { Sheet, type Bloom, type Handling } from './sheet'
import common from './common.glsl?raw'
import paletteGlsl from './palette.glsl?raw'
import waterGlsl from './water.glsl?raw'
import noiseFrag from './noise.frag.glsl?raw'
import stillFrag from './still.frag.glsl?raw'
import livingFrag from './living.frag.glsl?raw'
import cutFrag from './cut.frag.glsl?raw'
import creasesFrag from './creases.frag.glsl?raw'
import linesFrag from './lines.frag.glsl?raw'
import paperFrag from './paper.frag.glsl?raw'
import resolveFrag from './resolve.frag.glsl?raw'
import printFrag from './print.frag.glsl?raw'
import viewFrag from './view.frag.glsl?raw'

export const INTRO = 40
const OPENING: Handling = { wetting: 0.12, evaporation: 0.0022, edge: 0.65, viscosity: 0.27, feed: 0.05, lift: 0.03, transfer: 0.8, loose: 14 }
// the day's glazing never ends: pull and mending are matched, so rims settle at a readable depth and stay there
const GLAZE: Handling = { wetting: 0.05, evaporation: 0.0016, edge: 0.3, viscosity: 0.24, feed: 0.04, lift: 0.04, transfer: 0.8, loose: 14 }
const LIVING: Handling = { wetting: 0.08, evaporation: 0.0012, edge: 0.4, viscosity: 0.2, feed: 0.085, lift: 0.085, transfer: 1, loose: 14 }

/** Two accidents worth keeping: clear water falling into the sky while it is damp, and into the wet sand. */
const SKY_RUNS: Bloom[] = [{ u: 0.86, v: 0.95, reach: 0.135, wide: 2.5, age: 0, life: 3.6 }, { u: 0.02, v: 0.85, reach: 0.085, wide: 2.2, age: 0, life: 3.4 }]
const SAND_RUNS: Bloom[] = [{ u: 0.56, v: 0.115, reach: 0.06, wide: 2.8, age: 0, life: 3 }]
export const RUNS = { sky: 15.5, sand: 35.4 } // seconds into the opening
const since = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)))

export type Renderable = (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) => void

export class Painter {
  readonly shared: Uniforms
  readonly still: Sheet
  readonly living: Sheet
  readonly simW: number
  readonly simH: number
  view = 'print'
  private noise: THREE.WebGLRenderTarget
  private simPaper: THREE.WebGLRenderTarget
  private stillPlates: THREE.WebGLRenderTarget
  private livingPlates: THREE.WebGLRenderTarget
  private washes: THREE.WebGLRenderTarget
  private g!: THREE.WebGLRenderTarget
  private lines!: THREE.WebGLRenderTarget
  private creases!: THREE.WebGLRenderTarget
  private cut!: THREE.WebGLRenderTarget
  private paper!: THREE.WebGLRenderTarget
  private pass: Record<'still' | 'living' | 'cut' | 'creases' | 'lines' | 'paper' | 'resolve' | 'print' | 'view', Pass>
  private rect = new THREE.Vector4()
  /** canvas to page: offset and scale */
  readonly lens = new THREE.Vector3(0, 0, 1)
  /** which way of looking gives way to which, and how far along: 0 print, 1 key lines, 2 washes, 3 underdrawing, 4 one pigment per strip */
  readonly looks = new THREE.Vector3(0, 0, 1)
  private page = new THREE.Vector2()

  constructor(private renderer: THREE.WebGLRenderer, private draw: Renderable, readonly type: THREE.TextureDataType, private simulate: boolean, long: number, seed: number) {
    this.simW = long; this.simH = Math.round(long / 1.5)
    const { simW: w, simH: h } = this
    this.noise = makeTarget(512, 512, type, 1, THREE.LinearFilter, THREE.RepeatWrapping)
    new Pass(renderer, noiseFrag, {}).run(this.noise)
    this.shared = {
      uNoise: { value: this.noise.texture }, uG: { value: null }, uTime: { value: 0 }, uIntro: { value: 60 }, uSeed: { value: seed }, uDisc: { value: new THREE.Vector4() },
      uLight: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector2() }, uPal: { value: pal }, uGlaze: { value: 0 }, uBirds: { value: 1 }, uNight: { value: 0 },
    }
    const s = this.shared
    this.simPaper = makeTarget(w, h, type, 1, THREE.NearestFilter)
    this.stillPlates = makeTarget(w, h, type, 3); this.livingPlates = makeTarget(w, h, type, 3)
    this.washes = makeTarget(w, h, type, 3, THREE.NearestFilter)
    const paperU: Uniforms = { uNoise: s.uNoise, uFibres: { value: drawFibres(seed) }, uScale: { value: new THREE.Vector2() }, uOrigin: { value: new THREE.Vector2() }, uSeed: s.uSeed }
    this.still = new Sheet(renderer, w, h, type, this.stillPlates, this.simPaper.texture, s.uNoise)
    this.living = new Sheet(renderer, w, h, type, this.livingPlates, this.simPaper.texture, s.uNoise)
    const [t0, t1] = this.stillPlates.textures, wash = this.washes.textures
    this.pass = {
      still: new Pass(renderer, common + paletteGlsl + stillFrag, s),
      living: new Pass(renderer, common + paletteGlsl + waterGlsl + livingFrag, { ...s, uS0: { value: t0 }, uS1: { value: t1 } }),
      cut: new Pass(renderer, common + waterGlsl + cutFrag, s),
      creases: new Pass(renderer, common + creasesFrag, { ...s, uPx: { value: new THREE.Vector2(1 / 1240, 1.5 / 1240) } }),
      lines: new Pass(renderer, common + linesFrag, { ...s, uCreases: { value: null }, uPx: { value: new THREE.Vector2(1 / 1240, 1.5 / 1240) } }),
      paper: new Pass(renderer, paperFrag, paperU),
      resolve: new Pass(renderer, resolveFrag, Object.fromEntries(['uA0', 'uA1', 'uA2', 'uA3', 'uB0', 'uB1', 'uB2', 'uB3', 'uMA', 'uMB', 'uWA', 'uWB'].map(k => [k, { value: null }]))),
      print: new Pass(renderer, common + paletteGlsl + printFrag, {
        ...s, uD0: { value: wash[0] }, uD1: { value: wash[1] }, uDM: { value: wash[2] }, uCut: { value: null }, uLines: { value: null }, uPaperTex: { value: null }, uSeal: { value: drawSeal() },
        uRect: { value: this.rect }, uPage: { value: this.page }, uSealRect: { value: new THREE.Vector4() }, uKs: { value: pigments.K }, uSs: { value: pigments.S }, uPaperCol: { value: pigments.paper }, uWorld: { value: 1 }, uShow: { value: new THREE.Vector4() }, uLens: { value: this.lens }, uLooks: { value: this.looks },
      }),
      view: new Pass(renderer, common + viewFrag, { ...s, uRect: { value: this.rect }, uMode: { value: 0 } }),
    }
    paperU.uScale.value.set(1.5, 1); this.pass.paper.run(this.simPaper)
  }

  /** Lays the 3:2 picture on the page and remakes everything that lives at print resolution. */
  resize(W: number, H: number) {
    for (const t of [this.g, this.creases, this.lines, this.cut, this.paper]) t?.dispose()
    this.page.set(W, H)
    const upright = H > W, w = Math.round(upright ? W * 0.88 : Math.min(W * 0.86, H * 0.85 * 1.5)), h = Math.round(w / 1.5)
    const x = Math.round((W - w) / 2), y = Math.round(upright ? (H - h) * 0.56 : (H - h) * 0.52)
    this.rect.set(x, y, w, h)
    const seal: THREE.Vector4 = this.pass.print.uniforms.uSealRect.value
    if (upright) { const sh = Math.min(h * 0.42, y * 0.6); seal.set(x + w - sh / 4 - w * 0.01, y - sh - h * 0.07, sh / 4, sh) }
    else { const sh = Math.min(h * 0.215, (W - x - w) * 0.5 * 4); seal.set(x + w + (W - x - w) * 0.42 - sh / 8, y + h * 0.004, sh / 4, sh) }
    // drawn for the closest the camera comes, not only for the sheet seen whole: on a phone the two are far apart
    const cw = Math.max(w, Math.min(Math.round(Math.max(W, H * 1.5) * 1.15), 1600)), ch = Math.round(cw / 1.5)
    const gw = Math.min(Math.max(w * 2, cw), 2880), u8 = THREE.UnsignedByteType
    this.g = makeTarget(gw, Math.round(gw / 1.5), this.type, 1, THREE.NearestFilter, THREE.ClampToEdgeWrapping, true)
    this.creases = makeTarget(cw, ch, u8); this.lines = makeTarget(gw, Math.round(gw / 1.5), u8); this.cut = makeTarget(cw, ch, u8); this.paper = makeTarget(W, H, u8, 1, THREE.LinearFilter, THREE.MirroredRepeatWrapping)
    this.shared.uG.value = this.g.texture
    this.draw(this.renderer, this.g)
    this.pass.creases.run(this.creases)
    this.pass.lines.uniforms.uCreases.value = this.creases.texture
    this.pass.lines.run(this.lines)
    const p = this.pass.paper.uniforms; p.uScale.value.set(W / h, H / h); p.uOrigin.value.set(-x / h, -y / h)
    this.pass.paper.run(this.paper)
    const u = this.pass.print.uniforms; u.uCut.value = this.cut.texture; u.uLines.value = this.lines.texture; u.uPaperTex.value = this.paper.texture; u.uWorld.value = w / 1240
  }

  get picture() { const r = this.rect; return { x: r.x, y: r.y, w: r.z, h: r.w } }
  /** Page pixel (from the top left) to picture coordinates. */
  toPicture(px: number, py: number) { return { u: (px - this.rect.x) / this.rect.z, v: (this.page.y - py - this.rect.y) / this.rect.w } }

  setMoment(day: number, sea: number, intro: number) {
    const s = this.shared
    mixPalette(day); lightAt(day, s.uDisc.value, s.uLight.value)
    s.uNight.value = nightAt(day); s.uTime.value = sea; s.uIntro.value = intro
  }
  plateStill() { this.pass.still.run(this.stillPlates) }
  plateLiving() { this.pass.living.run(this.livingPlates) }

  stepStill(opening: boolean, blooms: Bloom[] = []) {
    const t = this.shared.uIntro.value, run = opening ? SKY_RUNS.map(b => ({ ...b, age: t - RUNS.sky })).filter(b => b.age >= 0 && t < 22) : []
    this.still.keep.value = since(t, 20, 22)
    this.still.step(opening ? OPENING : GLAZE, run.concat(blooms))
  }
  stepLiving(blooms: Bloom[] = []) {
    const t = this.shared.uIntro.value, run = SAND_RUNS.map(b => ({ ...b, age: t - RUNS.sand })).filter(b => b.age >= 0 && t < INTRO + 1)
    this.living.keep.value = since(t, 39, 41)
    this.living.step(LIVING, run.concat(blooms))
  }

  /** Lets the two backruns happen on finished washes, out of sight, and remembers what they leave. */
  makeMarks() {
    const { still, living, shared } = this, sea = shared.uTime.value, intro = shared.uIntro.value
    shared.uIntro.value = 60; shared.uGlaze.value = 0
    this.plateStill(); this.plateLiving()
    for (const [sheet, runs, k] of [[still, SKY_RUNS, OPENING], [living, SAND_RUNS, LIVING]] as const) {
      sheet.keep.value = 0; sheet.prime(0.2, 0.1)
      for (let i = 0; i < 230; i++) sheet.step({ ...k, wetting: 0, feed: 0, lift: 0 }, runs.map(b => ({ ...b, age: i / 60 })))
      sheet.remember(runs)
    }
    shared.uTime.value = sea; shared.uIntro.value = intro
  }

  /** A finished sheet, quickly: lay all pigment down wet, then let a fixed number of steps run until it settles. */
  finish() {
    this.shared.uGlaze.value = 0.17
    this.plateStill(); this.plateLiving()
    if (!this.simulate) return
    this.still.keep.value = 1; this.living.keep.value = 1
    this.still.prime(0.55, 0.5); this.living.prime(0.5, 0.4)
    for (let i = 0; i < 70; i++) this.stepStill(true)
    for (let i = 0; i < 110; i++) this.stepStill(false)
    for (let i = 0; i < 70; i++) this.stepLiving()
  }

  /** Mean pigment per point on the living sheet against what its plates ask for: a check that nothing turns to mud. */
  balance() {
    const { simW: w, simH: h } = this, buf = new Uint16Array(w * h * 4)
    const read = (t: THREE.WebGLRenderTarget, k: number) => { this.renderer.readRenderTargetPixels(t, 0, 0, w, h, buf, undefined, k); return Float32Array.from(buf, v => THREE.DataUtils.fromHalfFloat(v)) }
    let off = 0, all = 0 // pigment standing in the wrong place, as a share of all of it
    for (let k = 0; k < 2; k++) { const a = read(this.still.pigment.read, k), b = read(this.still.pigment.read, k + 2), c = read(this.stillPlates, k); for (let i = 0; i < a.length; i++) { off += Math.abs(a[i] + b[i] - c[i]); all += c[i] } }
    const mean = (t: THREE.WebGLRenderTarget, from: number, to: number) => { let s = 0; for (let k = from; k < to; k++) { this.renderer.readRenderTargetPixels(t, 0, 0, w, h, buf, undefined, k); for (const v of buf) s += THREE.DataUtils.fromHalfFloat(v) } return s / (w * h) }
    return { misplaced: off / all, living: mean(this.living.pigment.read, 0, 4) / mean(this.livingPlates, 0, 2), still: mean(this.still.pigment.read, 0, 4) / mean(this.stillPlates, 0, 2) }
  }

  render(target: THREE.WebGLRenderTarget | null = null) {
    this.pass.cut.run(this.cut)
    const r = this.pass.resolve.uniforms, showPlates = this.view === 'plates' || !this.simulate
    const [a, b] = [this.stillPlates.textures, this.livingPlates.textures]
    if (showPlates) {
      r.uA0.value = a[0]; r.uA1.value = a[1]; r.uB0.value = b[0]; r.uB1.value = b[1]; r.uA2.value = r.uA3.value = r.uB2.value = r.uB3.value = r.uWA.value = r.uWB.value = null
    } else {
      const [p, q] = [this.still.pigment.read.textures, this.living.pigment.read.textures]
      p.forEach((t, i) => { r[`uA${i}`].value = t }); q.forEach((t, i) => { r[`uB${i}`].value = t })
      r.uWA.value = this.still.water.read.texture; r.uWB.value = this.living.water.read.texture
    }
    r.uMA.value = a[2]; r.uMB.value = b[2]
    this.pass.resolve.run(this.washes)
    const mode = ['underdrawing', 'silhouette', 'noise'].indexOf(this.view)
    if (mode >= 0) { this.pass.view.uniforms.uMode.value = mode; this.pass.view.run(target); return }
    this.pass.print.uniforms.uShow.value.set(this.view === 'lines' ? 1 : 0, this.view === 'wash' || this.view === 'plates' ? 1 : 0, 0, 0)
    this.pass.print.run(target)
  }
}
