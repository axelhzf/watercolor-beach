import * as THREE from 'three'
import { makeTarget, Pass, Swap, type Uniforms } from './gpu'
import simGlsl from './sim.glsl?raw'
import waterGlsl from './water-step.frag.glsl?raw'
import pigmentGlsl from './pigment-step.frag.glsl?raw'

/** Clear water let fall at u, v: it creeps out to about `reach` picture heights while `age` runs to `life` seconds. */
export interface Bloom { u: number; v: number; reach: number; age: number; life: number; wide?: number }
export interface Handling { wetting: number; evaporation: number; edge: number; viscosity: number; feed: number; lift: number; transfer: number; loose: number }

/** Seconds until the painter has mended a backrun. */
export const RESTED = 15

const MARKS = `precision highp float; precision highp sampler2D; in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D uG0, uG1, uD0, uD1, uT0, uT1, uM; uniform sampler2D uNoise; uniform vec4 uBloom[10]; uniform float uWide[10]; uniform int uBlooms; uniform float uAspect;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float id = texelFetch(uM, p, 0).x, on = 0.; o = vec4(1.);
for (int i = 0; i < uBlooms; i++) on = max(on, smoothstep(2.2, 1.7, length((vUv - uBloom[i].xy) * vec2(uAspect / uWide[i], 1.)) / uBloom[i].z));
if (id > .03 && id < .67) return;
for (int i = 0; i < 8; i++) { float a = float(i) * .7854; if (abs(texelFetch(uM, clamp(p + ivec2(round(vec2(cos(a), sin(a)) * 9.)), ivec2(0), textureSize(uM, 0) - 1), 0).x - id) > .012) return; }
vec4 one = vec4(1.); float sum = 0., all = 0.;
for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { ivec2 q = clamp(p + ivec2(x, y), ivec2(0), textureSize(uM, 0) - 1); float w = x == 0 && y == 0 ? 2. : 1.;
  sum += w * dot(texelFetch(uG0, q, 0) + texelFetch(uD0, q, 0) + texelFetch(uG1, q, 0) + texelFetch(uD1, q, 0), one); all += w * dot(texelFetch(uT0, q, 0) + texelFetch(uT1, q, 0), one); }
o = vec4(mix(1., pow(clamp(sum / max(all, .2), .3, 2.2), .46), on * (id > .5 ? 1.15 : .30 + .70 * smoothstep(.40, .60, texture(uNoise, vUv * vec2(1.9, 1.7) + .15).r)))); }`
const COPY = `precision highp float; precision highp sampler2D; in vec2 vUv; uniform sampler2D uT0, uT1, uMarks; uniform float uFloat; uniform float uKeep;
layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c; layout(location=3) out vec4 d;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float m = mix(1., texelFetch(uMarks, p, 0).r, uKeep); vec4 x = texelFetch(uT0, p, 0) * m, y = texelFetch(uT1, p, 0) * m; a = x * uFloat; b = y * uFloat; c = x * (1. - uFloat); d = y * (1. - uFloat); }`
const FILL = `precision highp float; in vec2 vUv; out vec4 o; uniform vec4 uV; void main() { o = uV; }`

/** One sheet of paper with its own water and pigment. */
export class Sheet {
  readonly water: Swap
  readonly pigment: Swap // floating 0,1 and settled 2,3
  steps = 0
  /** How far old marks count, 0..1. */
  readonly keep = { value: 0 }
  private marks: THREE.WebGLRenderTarget
  private markPass: Pass
  private waterPass: Pass
  private pigmentPass: Pass
  private copy: Pass
  private fill: Pass
  private u: Uniforms
  constructor(renderer: THREE.WebGLRenderer, readonly w: number, readonly h: number, type: THREE.TextureDataType, readonly target: { textures: THREE.Texture[] }, paper: THREE.Texture, noise: THREE.IUniform) {
    this.marks = makeTarget(w, h, type, 1, THREE.NearestFilter)
    this.water = new Swap(w, h, type, 1)
    this.pigment = new Swap(w, h, type, 4)
    this.u = {
      uW: { value: null }, uM: { value: target.textures[2] }, uPaper: { value: paper }, uTexel: { value: new THREE.Vector2(1 / w, 1 / h) }, uAspect: { value: w / h },
      uRates: { value: new THREE.Vector4() }, uNoise: noise, uBloom: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uWide: { value: new Array<number>(10).fill(1) }, uBlooms: { value: 0 }, uMarks: { value: this.marks.texture }, uKeep: this.keep, uCalm: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uCalmWide: { value: new Array<number>(16).fill(1) }, uCalms: { value: 0 }, uSteer: { value: new THREE.Vector4() }, uStep: { value: 0 },
      uG0: { value: null }, uG1: { value: null }, uD0: { value: null }, uD1: { value: null }, uT0: { value: target.textures[0] }, uT1: { value: target.textures[1] },
    }
    this.waterPass = new Pass(renderer, simGlsl + waterGlsl, this.u)
    this.pigmentPass = new Pass(renderer, simGlsl + pigmentGlsl, this.u)
    this.copy = new Pass(renderer, COPY, { uT0: this.u.uT0, uT1: this.u.uT1, uMarks: this.u.uMarks, uKeep: this.u.uKeep, uFloat: { value: 0 } })
    this.fill = new Pass(renderer, FILL, { uV: { value: new THREE.Vector4() } })
    this.markPass = new Pass(renderer, MARKS, this.u)
    this.fill.uniforms.uV.value.set(1, 1, 1, 1); this.fill.run(this.marks)
  }
  /** Start from the plates as they stand, on paper holding `water`; `floating` is the share not yet settled. */
  prime(water: number, floating: number) {
    this.copy.uniforms.uFloat.value = floating
    this.copy.run(this.pigment.read)
    this.fill.uniforms.uV.value.set(0, 0, water, water)
    this.fill.run(this.water.read)
  }
  /** Remember how the blooms now on the sheet changed it, so that a change of light keeps them. */
  remember(blooms: Bloom[]) {
    const p = this.pigment.read.textures, u = this.u
    u.uG0.value = p[0]; u.uG1.value = p[1]; u.uD0.value = p[2]; u.uD1.value = p[3]
    this.pour(blooms.map(b => ({ ...b, age: b.life * 0.99 })))
    this.markPass.run(this.marks)
  }
  private pour(blooms: Bloom[]) {
    let n = 0
    for (const b of blooms) if (b.age < b.life && n < 10) {
      const t = b.age / b.life
      this.u.uWide.value[n] = b.wide ?? 1
      this.u.uBloom.value[n++].set(b.u, b.v, b.reach * (0.3 + 0.7 * (1 - (1 - t) ** 2.4)), 1.35 * (1 - t) ** 0.6)
    }
    this.u.uBlooms.value = n
    n = 0
    for (const b of blooms) if (b.age < RESTED && n < 16) {
      this.u.uCalmWide.value[n] = b.wide ?? 1
      this.u.uCalm.value[n++].set(b.u, b.v, b.reach, Math.min(1, (RESTED - b.age) / 9) ** 0.5)
    }
    this.u.uCalms.value = n
  }
  step(k: Handling, blooms: Bloom[] = []) {
    const u = this.u, p = this.pigment.read.textures
    u.uRates.value.set(k.wetting, k.evaporation, k.edge, k.viscosity)
    u.uSteer.value.set(k.feed, k.lift, k.transfer, k.loose)
    this.pour(blooms)
    u.uStep.value = this.steps
    u.uW.value = this.water.read.texture
    this.waterPass.run(this.water.write); this.water.flip()
    u.uW.value = this.water.read.texture
    u.uG0.value = p[0]; u.uG1.value = p[1]; u.uD0.value = p[2]; u.uD1.value = p[3]
    this.pigmentPass.run(this.pigment.write); this.pigment.flip()
    this.steps++
  }
}
