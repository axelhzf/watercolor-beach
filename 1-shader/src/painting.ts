import { Program, floatTexture, freeTarget, target, type GL, type Target } from './gl'
import { PAPER_LINEAR, PALETTE_GLSL, lightAt, newLight } from './palette'
import { ASPECT, cliffShapes, nearShapes, ridgeFarShapes, ridgeNearShapes, fracture, type Shape } from './shapes'
import { COLUMNS, Tide } from './tide'
import noise from './noise.glsl?raw'
import scene from './scene.glsl?raw'
import noiseTexFrag from './noisetex.frag.glsl?raw'
import shapeFrag from './shape.frag.glsl?raw'
import reliefFrag from './relief.frag.glsl?raw'
import ridgesFrag from './ridges.frag.glsl?raw'
import arrivalFrag from './arrival.frag.glsl?raw'
import waterFrag from './water.frag.glsl?raw'
import paperFrag from './paper.frag.glsl?raw'
import upperFrag from './upper.frag.glsl?raw'
import mainFrag from './main.frag.glsl?raw'

export interface Frame {
  /** time of day 0..1 */
  t: number
  /** seconds on the water's clock */
  time: number
  /** seconds since the opening began; large when finished */
  intro: number
  /** seconds since the previous frame, for the visitor's water */
  dt: number
}

export interface Drop { u: number; v: number; radius: number; strength: number }

const GEO: [number, number] = [2048, 1366]

export class Painting {
  /** the print inside the canvas, in CSS pixels from the top left */
  readonly print = { x: 0, y: 0, w: 0, h: 0 }
  private noise!: Target
  private rocks!: Target
  private cliff!: Target
  private ridges!: Target
  private arrive!: Target
  private upper!: Target
  private water!: [Target, Target]
  private paper: Target | null = null
  private paperProgram!: Program
  private waterProgram!: Program
  private upperProgram!: Program
  private mainProgram!: Program
  private tideTexture!: WebGLTexture
  private tide: Tide
  private light = newLight()
  private wetFor = 0
  private lastDrop: Drop | null = null
  private pxScale = 1

  constructor(private gl: GL, private seed: number) {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
      throw new Error('This device cannot paint into floating-point textures, which the pigment needs.')
    this.tide = new Tide(seed)
    this.prepare()
  }

  private prepare() {
    const { gl, seed } = this
    const run = (name: string, frag: string, t: Target, set: (p: Program) => void) => {
      const p = new Program(gl, name, noise + frag)
      set(p.use())
      p.draw(t)
      p.dispose()
    }
    this.noise = target(gl, 512, 512, { mip: true, repeat: true })
    run('noise', noiseTexFrag, this.noise, () => {})
    gl.bindTexture(gl.TEXTURE_2D, this.noise.tex)
    gl.generateMipmap(gl.TEXTURE_2D)

    const shapeProgram = new Program(gl, 'shape', noise + shapeFrag)
    const carve = (shapes: Shape[], size: [number, number], out: Target) => {
      const { head, seg, rib, count } = pack(shapes)
      const textures = [floatTexture(gl, head.length / 12, 3, head), floatTexture(gl, seg.length / 4, 1, seg), floatTexture(gl, rib.length / 12, 3, rib)]
      shapeProgram.use().tex('uHead', textures[0]).tex('uSeg', textures[1]).tex('uRib', textures[2])
        .i('uCount', count).f('uRes', ...size).f('uSeed', 4.7).draw(out)
      textures.forEach(t => gl.deleteTexture(t))
    }
    const relief = (shapes: Shape[], grain: [number, number], tilt: number) => {
      const raw = target(gl, ...GEO), out = target(gl, ...GEO)
      carve(shapes, GEO, raw)
      run('relief', reliefFrag, out, p => p.tex('uShape', raw.tex).f('uRes', ...GEO).f('uGrain', ...grain).f('uTilt', tilt))
      freeTarget(gl, raw)
      return out
    }
    this.rocks = relief(nearShapes, [25, 11], 0.62)
    this.cliff = relief(cliffShapes, [17, 6], 0.42)
    const far = target(gl, 1024, 683), near = target(gl, 1024, 683)
    carve(ridgeFarShapes, [1024, 683], far)
    carve(ridgeNearShapes, [1024, 683], near)
    this.ridges = target(gl, 1024, 683)
    run('ridges', ridgesFrag, this.ridges, p => p.tex('uFar', far.tex).tex('uNear', near.tex).f('uRes', 1024, 683))
    freeTarget(gl, far)
    freeTarget(gl, near)
    shapeProgram.dispose()

    this.arrive = target(gl, 768, 512)
    run('arrival', arrivalFrag, this.arrive, p => p.f('uRes', 768, 512).f('uSeed', seed * 3.1))
    this.upper = target(gl, 768, 512)
    this.water = [target(gl, 480, 320), target(gl, 480, 320)]
    this.tideTexture = floatTexture(gl, COLUMNS, 1, null, gl.RGBA16F, true)
    this.paperProgram = new Program(gl, 'paper', noise + paperFrag)
    this.waterProgram = new Program(gl, 'water', waterFrag)
    const shared = PALETTE_GLSL + noise.split('// gradient noise')[0] + scene
    this.upperProgram = new Program(gl, 'upper', shared + upperFrag)
    this.mainProgram = new Program(gl, 'main', shared + mainFrag)
  }

  /** Lay the print on the sheet and make paper for this window. */
  resize(cssW: number, cssH: number, scale: number) {
    const { gl } = this, canvas = gl.canvas as HTMLCanvasElement
    const W = Math.round(cssW * scale), H = Math.round(cssH * scale)
    canvas.width = W
    canvas.height = H
    this.pxScale = scale
    const portrait = cssH > cssW
    const w = Math.min(cssW * (portrait ? 0.92 : 0.915), cssH * 0.885 * ASPECT), h = w / ASPECT
    const x = (cssW - w) / 2, y = (cssH - h) * (portrait ? 0.42 : 0.44)
    Object.assign(this.print, { x, y, w, h })
    freeTarget(gl, this.paper)
    this.paper = target(gl, W, H, { half: false })
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.MIRRORED_REPEAT)
    this.paperProgram.use().f('uRes', W, H).f('uPx', 1 / scale).f('uSeed', this.seed).draw(this.paper)
  }

  drop(d: Drop, tap = false) {
    if (tap) this.soak = 0.22
    if (!this.lastDrop) this.lastDrop = d
    this.pending = d
    this.wetFor = 40
  }

  /** canvas to page, and which way of looking gives way to which: 0 print, 1 distance map */
  lens = [0, 0, 1]
  looks = [0, 0, 1]

  lift() { this.lastDrop = null }

  private pending: Drop | null = null
  /** a tap keeps giving water for a moment after the finger leaves */
  private soak = 0

  get wet() { return this.wetFor > 0 }

  dryAll() {
    const { gl } = this
    for (const t of this.water) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
    this.wetFor = 0
  }

  private stepWater(dt: number) {
    if (this.wetFor <= 0) return
    this.wetFor -= dt
    const d = this.pending, from = this.lastDrop ?? d, steps = Math.min(4, Math.max(1, Math.round(dt * 60)))
    for (let i = 0; i < steps; i++) {
      const [a, b] = this.water
      this.waterProgram.use().tex('uPrev', a.tex).tex('uNoise', this.noise.tex).f('uRes', b.w, b.h).f('uDt', dt / steps)
        .f('uDrop', d ? d.u * ASPECT : 0, d ? d.v : 0, d?.radius ?? 0, d ? d.strength : 0)
        .f('uDropFrom', from ? from.u * ASPECT : 0, from ? from.v : 0, 0, 0)
        .draw(b)
      this.water = [b, a]
    }
    this.soak -= dt
    if (this.soak > 0 && d) return
    this.lastDrop = d
    this.pending = null
  }

  render({ t, time, intro, dt }: Frame) {
    const { gl, light, print } = this
    lightAt(t, light)
    this.stepWater(Math.min(dt, 0.066))
    gl.bindTexture(gl.TEXTURE_2D, this.tideTexture)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLUMNS, 1, gl.RGBA, gl.FLOAT, this.tide.update(time))
    const drift = 0.0011 * Math.sin(time * 0.11)
    const common = (p: Program) => p.use()
      .tex('uRocks', this.rocks.tex).tex('uCliff', this.cliff.tex).tex('uRidges', this.ridges.tex)
      .tex('uNoise', this.noise.tex).tex('uArrive', this.arrive.tex)
      .v3('uPal', light.palette).f('uLight', ...light.dir).f('uSun', ...light.sun).f('uMoon', ...light.moon)
      .f('uTime', time).f('uSeed', this.seed - 1).f('uNight', light.night).f('uWarm', light.warm).f('uDrift', drift)
    common(this.upperProgram).f('uIntro', 1e3).f('uRes', this.upper.w, this.upper.h).draw(this.upper)

    const canvas = gl.canvas as HTMLCanvasElement, s = this.pxScale, W = canvas.width, Hh = canvas.height
    const portrait = Hh > W
    const sw = portrait ? 22 : print.w * 0.0215
    const sx = portrait ? print.x + print.w - sw : print.x + print.w * 0.963
    const sy = portrait ? Hh / s - (print.y + print.h) - sw * 3.2 - 18 : Hh / s - print.y - print.h * 0.965
    common(this.mainProgram).f('uIntro', intro)
      .tex('uPaper', this.paper!.tex).tex('uUpper', this.upper.tex).tex('uTide', this.tideTexture).tex('uWater', this.water[0].tex)
      .f('uRect', print.x * s, Hh - (print.y + print.h) * s, print.w * s, print.h * s)
      .f('uTitle', sx * s, sy * s, sw * s, 0).f('uView', W, Hh).f('uLens', ...this.lens).f('uLooks', ...this.looks).f('uPx', 1 / s)
      .f('uPaperTone', PAPER_LINEAR[0], PAPER_LINEAR[1], PAPER_LINEAR[2])
      .draw(null, W, Hh)
  }
}

/** Flatten the authored outlines into textures the carving pass can loop over. */
function pack(shapes: Shape[]) {
  const seg: number[] = [], rib: number[][] = [[], [], []], heads: number[][] = [[], [], []]
  shapes.forEach((s, index) => {
    const s0 = seg.length / 4, r0 = rib[0].length / 4
    const line = fracture(s, 17 + index * 7), xs = line.map(p => p[0] * ASPECT), ys = line.map(p => p[1])
    xs.forEach((x, i) => { const j = (i + 1) % xs.length; seg.push(x, ys[i], xs[j], ys[j]) })
    s.ribs.forEach((r, id) => {
      const n = r.pts.length - 1
      for (let i = 0; i < n; i++) {
        const [a, b] = [r.pts[i], r.pts[i + 1]], h = (f: number) => r.h[0] + (r.h[1] - r.h[0]) * f
        // strokes are read downward or rightward: positive side of the segment is the viewer's right
        rib[0].push(a[0] * ASPECT, a[1], b[0] * ASPECT, b[1])
        rib[1].push(h(i / n), h((i + 1) / n), r.slope[1], r.slope[0])
        rib[2].push(id, 0, 0, 0)
      }
    })
    heads[0].push(s0, xs.length, r0, rib[0].length / 4 - r0)
    heads[1].push(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys))
    heads[2].push(s.warp, 0, 0, 0)
  })
  return { head: new Float32Array(heads.flat()), seg: new Float32Array(seg), rib: new Float32Array(rib.flat()), count: shapes.length }
}
