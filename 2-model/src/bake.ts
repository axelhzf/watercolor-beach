import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { vert, noiseFrag } from './glslCommon'
import { kuwaharaFrag, massFrag, wideFrag, lineFrag, sceneFrag, sceneVert, tensorFrag } from './bakeShaders'

/** The picture is baked slightly wider than the print so the parallax drift never shows an edge. */
export const OVERSCAN = 0.04

const IDS: Record<string, number> = { Hero: 1, Companion: 2, LowRocks: 3, Cliff: 4, ShoreBoulders: 5, Boulder: 6, RidgeNear: -1, RidgeFar: -2 }

type Uniforms = Record<string, THREE.IUniform>

export class Screen {
  private scene = new THREE.Scene()
  private cam = new THREE.Camera()
  private mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  constructor(readonly gl: THREE.WebGLRenderer) {
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }
  material(frag: string, uniforms: Uniforms) {
    return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false })
  }
  draw(mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.mesh.material = mat
    this.gl.setRenderTarget(target)
    this.gl.render(this.scene, this.cam)
  }
}

export function target(w: number, h: number, o: Partial<THREE.RenderTargetOptions> = {}) {
  return new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o,
  })
}

export function makeNoise(s: Screen, seed: number) {
  const rt = target(512, 512, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })
  const m = s.material(noiseFrag, { uSeed: { value: seed }, uSize: { value: 512 } })
  s.draw(m, rt)
  m.dispose()
  return rt
}

export interface Layer { tone: THREE.WebGLRenderTarget; line: THREE.WebGLRenderTarget }

export class Studio {
  private near = new THREE.Scene()
  private far = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera()
  private mirror = { value: 1 }

  static async load() {
    const draco = new DRACOLoader().setDecoderPath('./draco/')
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync('./benijo.glb')
    draco.dispose()
    const st = new Studio()
    const meshes: THREE.Mesh[] = []
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o) })
    for (const m of meshes) {
      const key = Object.keys(IDS).sort((a, b) => b.length - a.length).find(k => m.name.startsWith(k) || m.parent?.name.startsWith(k))
      if (!key) continue
      const id = IDS[key]!
      m.material = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: sceneVert, fragmentShader: sceneFrag, side: THREE.DoubleSide,
        uniforms: { uId: { value: id }, uMirror: st.mirror },
      })
      m.matrixWorld.decompose(m.position, m.quaternion, m.scale)
      m.frustumCulled = false
      ;(id < 0 ? st.far : st.near).add(m)
    }
    if (st.near.children.length < 4) throw new Error('benijo.glb does not contain the expected meshes')
    // Off-axis frustum: image height equals the distance, horizon at v = .42, plus overscan on the sides.
    const n = 0.5
    st.cam.projectionMatrix.makePerspective(-(0.75 + OVERSCAN * 1.5) * n, (0.75 + OVERSCAN * 1.5) * n, (1 - 0.42) * n, -0.42 * n, n, 2000)
    st.cam.projectionMatrixInverse.copy(st.cam.projectionMatrix).invert()
    st.cam.position.set(0, 1.6, 0)
    st.cam.updateMatrixWorld()
    return st
  }

  /** Renders the 3D light studies once and paints them down to broad shapes. */
  bake(s: Screen, noise: THREE.Texture, height: number) {
    const run = (scene: THREE.Scene, mirror: number, h: number, radius: number, inner: number, mass: number): Layer => {
      const w = Math.round(h * 1.5 * (1 + OVERSCAN * 2))
      const g = new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true })
      this.mirror.value = mirror
      s.gl.setRenderTarget(g)
      s.gl.setClearColor(0x000000, 0)
      s.gl.clear()
      s.gl.render(scene, this.cam)
      const tone = g.textures[0]!, geo = g.textures[1]!
      const u: Uniforms = {
        tTone: { value: tone }, tTensor: { value: null }, tGeo: { value: geo }, tNoise: { value: noise }, uDir: { value: new THREE.Vector2(1, 0) },
        uFirst: { value: 1 }, uR: { value: radius }, uRes: { value: new THREE.Vector2(w, h) }, uPx: { value: h / 1000 }, uInner: { value: inner }, tWide: { value: null }, uMass: { value: mass },
      }
      const a = target(w, h), b = target(w, h)
      const mt = s.material(tensorFrag, u), mk = s.material(kuwaharaFrag, u), ml = s.material(lineFrag, u), mw = s.material(wideFrag, u), mc = s.material(massFrag, u)
      const paint = (src: THREE.Texture, r: number) => {
        u.tTone!.value = src; u.uFirst!.value = 1; s.draw(mt, a)
        u.uFirst!.value = 0; u.tTone!.value = a.texture; u.uDir!.value.set(1, 0); s.draw(mt, b)
        u.tTone!.value = b.texture; u.uDir!.value.set(0, 1); s.draw(mt, a)
        const out = target(w, h)
        u.tTone!.value = src; u.tTensor!.value = a.texture; u.uR!.value = r; s.draw(mk, out)
        return out
      }
      const k1 = paint(tone, radius)
      const k2 = paint(k1.texture, radius * 0.7)
      k1.dispose()
      const toneOut = target(w, h, { type: THREE.UnsignedByteType })
      u.uR!.value = 0.030 * h
      u.tTone!.value = k2.texture; u.uDir!.value.set(1, 0); s.draw(mw, a)
      u.tTone!.value = a.texture; u.uDir!.value.set(0, 1.5); s.draw(mw, b)
      u.tTone!.value = k2.texture; u.tWide!.value = b.texture; s.draw(mc, toneOut)
      k2.dispose()
      const line = target(w, h, { type: THREE.UnsignedByteType })
      u.tTone!.value = tone; s.draw(ml, line)
      for (const x of [a, b, g]) x.dispose()
      for (const x of [mt, mk, ml, mw, mc]) x.dispose()
      return { tone: toneOut, line }
    }
    const k = height / 1000
    return { near: run(this.near, 1, height, 8.5 * k, 1.35, 1), far: run(this.far, 1, Math.round(height * 0.75), 5 * k, 0, 0.25), mirror: run(this.near, -1, Math.round(height * 0.5), 3.5 * k, 0, 0.25) }
  }
}
export type Baked = ReturnType<Studio['bake']>
export function disposeBaked(b: Baked) {
  for (const l of [b.near, b.far, b.mirror]) { l.tone.dispose(); l.line.dispose() }
}
