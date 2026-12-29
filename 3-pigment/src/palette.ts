import * as THREE from 'three'
import data from './palette.json'

export const pigments = {
  K: data.K.map(k => new THREE.Vector3(...(k as [number, number, number]))),
  S: data.S.map(k => new THREE.Vector3(...(k as [number, number, number]))),
  paper: new THREE.Vector3(...(data.paper as [number, number, number])),
}
export const pal = Array.from({ length: 48 }, () => new THREE.Vector4())

const keys = [...data.times, { ...data.times[0], t: 1 }]
const ease = (x: number) => x * x * (3 - 2 * x)

/** Mixes the recipes for a time of day. Interpolating pigment, not colour, keeps every hour paintable. */
export function mixPalette(t: number) {
  let i = 0
  while (i < keys.length - 2 && t >= keys[i + 1].t) i++
  const a = keys[i], b = keys[i + 1], f = ease((t - a.t) / (b.t - a.t))
  for (let m = 0; m < 24; m++) {
    const v = a.mix[m].map((x, p) => x + (b.mix[m][p] - x) * f)
    pal[m * 2].set(v[0], v[1], v[2], v[3])
    pal[m * 2 + 1].set(v[4], v[5], v[6], v[7])
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t))
const step = (a: number, b: number, x: number) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))))

/** Sun by day, moon by night: where it stands, how strongly it lights, and the direction of its light. */
export function lightAt(t: number, disc: THREE.Vector4, light: THREE.Vector3) {
  if (t < 0.4) {
    const p = t / 0.25 // gold at 0, touching the sea at 1, gone after
    disc.set(mix(0.37, 0.455, p) + Math.max(p - 1, 0) * 0.05, p < 1 ? mix(0.80, 0.4545, p) : 0.4545 - (p - 1) * 0.42, 0.034, 1 - step(0.27, 0.36, t))
  } else if (t < 0.94) {
    const p = (t - 0.52) / 0.4 // the moon climbs down the same slope
    disc.set(mix(0.315, 0.43, p), mix(0.90, 0.52, p), 0.026, step(0.55, 0.66, t) * (1 - step(0.80, 0.9, t)) * 0.9)
  } else disc.set(mix(0.348, 0.37, (t - 0.94) / 0.06), mix(0.86, 0.80, (t - 0.94) / 0.06), 0.034, step(0.95, 1, t))
  if (disc.w < 0.12) disc.z = 0 // too faint to print
  const visible = disc.w
  light.set(mix(-0.6, (disc.x - 0.635) * 5.2, visible), mix(0.32, Math.max(disc.y - 0.35, 0.12) * 1.6, visible), mix(0.3, 0.24 + Math.max(disc.y - 0.45, 0) * 0.9, visible)).normalize()
}

export const nightAt = (t: number) => step(0.54, 0.68, t) * (1 - step(0.80, 0.88, t))
