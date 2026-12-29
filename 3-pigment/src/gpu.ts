import * as THREE from 'three'

export type Uniforms = Record<string, THREE.IUniform>
type Target = THREE.WebGLRenderTarget | null

const VERT = `precision highp float; in vec3 position; out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
const scene = new THREE.Scene()
const camera = new THREE.Camera()
const triangle = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)))
triangle.frustumCulled = false
scene.add(triangle)

/** One full-screen fragment pass. */
export class Pass {
  readonly material: THREE.RawShaderMaterial
  constructor(private renderer: THREE.WebGLRenderer, fragmentShader: string, readonly uniforms: Uniforms) {
    this.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending })
  }
  run(target: Target) {
    triangle.material = this.material
    this.renderer.setRenderTarget(target)
    this.renderer.render(scene, camera)
  }
}

export function makeTarget(w: number, h: number, type: THREE.TextureDataType, count = 1, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter, wrap: THREE.Wrapping = THREE.ClampToEdgeWrapping, depth = false) {
  return new THREE.WebGLRenderTarget(w, h, { type, count, format: THREE.RGBAFormat, minFilter: filter, magFilter: filter, wrapS: wrap, wrapT: wrap, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false })
}

/** Two copies of a state: read one, write the other. */
export class Swap {
  read: THREE.WebGLRenderTarget
  write: THREE.WebGLRenderTarget
  constructor(w: number, h: number, type: THREE.TextureDataType, count: number) {
    this.read = makeTarget(w, h, type, count, THREE.NearestFilter)
    this.write = makeTarget(w, h, type, count, THREE.NearestFilter)
  }
  flip() { const r = this.read; this.read = this.write; this.write = r }
  dispose() { this.read.dispose(); this.write.dispose() }
}
