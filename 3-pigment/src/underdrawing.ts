import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import vert from './gbuffer.vert.glsl?raw'
import frag from './gbuffer.frag.glsl?raw'

const PARTS: [string, number][] = [['ridge-far', 1], ['ridge-near', 2], ['cliff', 3], ['stones', 4], ['shallows', 5], ['companion', 6], ['hero', 7], ['boulder', 8]]

/** The hidden 3D scene. Nobody sees it: it only tells the painter where things are and how they turn. */
export async function loadUnderdrawing() {
  const scene = new THREE.Scene(), loader = new GLTFLoader()
  await Promise.all(PARTS.map(async ([name, id]) => {
    const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}${name}.glb`)
    gltf.scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      o.frustumCulled = false
      o.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms: { uId: { value: id } }, side: THREE.DoubleSide, blending: THREE.NoBlending })
    })
    scene.add(gltf.scene)
  }))
  const camera = new THREE.Camera()
  return (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) => {
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x000000, 0)
    renderer.clear(true, true, false)
    renderer.render(scene, camera)
  }
}
