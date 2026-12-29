import * as THREE from 'three'
import { makeTarget, Pass } from './gpu'
import { pigments } from './palette'
import { drawFibres } from './seal'
import { Sheet, type Handling } from './sheet'
import { params } from './params'
import noiseFrag from './noise.frag.glsl?raw'
import paperFrag from './paper.frag.glsl?raw'
import swatchFrag from './swatch.frag.glsl?raw'

const SHOW = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D uA, uB, uC, uD, uP; uniform vec3 uKs[8], uSs[8], uPaperCol;
void main() { vec4 a = texture(uA, vUv) + texture(uC, vUv), b = texture(uB, vUv) + texture(uD, vUv); vec3 K = vec3(1e-5), S = vec3(1e-5), Rg = uPaperCol * (.93 + .13 * texture(uP, vUv).r);
for (int i = 0; i < 4; i++) { K += a[i] * uKs[i] + b[i] * uKs[i + 4]; S += a[i] * uSs[i] + b[i] * uSs[i + 4]; }
vec3 x = 1. + K / S, y = sqrt(x * x - 1.), e = exp(-2. * clamp(y * S, 1e-5, 12.)), c = y * (1. + e) / (1. - e); o = vec4(pow(clamp((1. - Rg * (x - c)) / (x - Rg + c), 0., 1.), vec3(1. / 2.2)), 1.); }`
/** No feeding, no lifting: whatever pigment is on the sheet has to stay on it. */
export const CLOSED: Handling = { wetting: 0, evaporation: 0.0022, edge: 1, viscosity: 0.24, feed: 0, lift: 0, transfer: 0.8, loose: 0 }

/** `?view=swatch&steps=n`: eight pigments left alone with water. One drop of clear water falls on each of two of them. */
export function runSwatch(renderer: THREE.WebGLRenderer, floats: boolean) {
  if (!floats) { document.getElementById('note')!.hidden = false; document.getElementById('note')!.textContent = 'The swatch needs float render targets.'; return }
  const W = 1024, H = 683, type = THREE.HalfFloatType
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false)
  const noise = makeTarget(512, 512, type, 1, THREE.LinearFilter, THREE.RepeatWrapping); new Pass(renderer, noiseFrag, {}).run(noise)
  const paper = makeTarget(W, H, type, 1, THREE.LinearFilter), plates = makeTarget(W, H, type, 3)
  new Pass(renderer, paperFrag, { uNoise: { value: noise.texture }, uFibres: { value: drawFibres(1) }, uScale: { value: new THREE.Vector2(1.5, 1) }, uOrigin: { value: new THREE.Vector2() }, uSeed: { value: params.seed } }).run(paper)
  const sheet = new Sheet(renderer, W, H, type, plates, paper.texture, { value: noise.texture })
  const plate = new Pass(renderer, swatchFrag, { uNoise: { value: noise.texture } })
  const show = new Pass(renderer, SHOW, { uA: { value: null }, uB: { value: null }, uC: { value: null }, uD: { value: null }, uP: { value: paper.texture }, uKs: { value: pigments.K }, uSs: { value: pigments.S }, uPaperCol: { value: pigments.paper } })
  const reset = () => { plate.run(plates); sheet.prime(0.7, 0.8); sheet.steps = 0 }
  const step = (n: number) => {
    for (let i = 0; i < n; i++) {
      const s = sheet.steps, runs = [{ u: 0.125, v: 0.25, reach: 0.12, age: (s - 260) / 60, life: 3.2 }, { u: 0.88, v: 0.75, reach: 0.09, age: (s - 300) / 60, life: 3 }]
      sheet.step(CLOSED, runs.filter(b => b.age >= 0))
    }
  }
  const render = () => { const t = sheet.pigment.read.textures; 'uA uB uC uD'.split(' ').forEach((k, i) => { show.uniforms[k].value = t[i] }); show.run(null) }
  /** Total of each pigment on the sheet, plus a count of broken values. */
  const measure = () => {
    const buf = new Uint16Array(W * H * 4), total = Array<number>(8).fill(0); let broken = 0, water = 0
    for (let k = 0; k < 4; k++) {
      renderer.readRenderTargetPixels(sheet.pigment.read, 0, 0, W, H, buf, undefined, k)
      for (let i = 0; i < buf.length; i++) { const v = THREE.DataUtils.fromHalfFloat(buf[i]); if (!Number.isFinite(v)) broken++; else total[(k % 2) * 4 + i % 4] += v }
    }
    renderer.readRenderTargetPixels(sheet.water.read, 0, 0, W, H, buf)
    for (let i = 0; i < buf.length; i++) { const v = THREE.DataUtils.fromHalfFloat(buf[i]); if (!Number.isFinite(v)) broken++; else if (i % 4 === 2) water += v }
    return { total, broken, water }
  }
  reset(); step(params.steps ?? 900); render()
  window.__benijo = { reset, step, render, measure }
  window.__ready = true
}
