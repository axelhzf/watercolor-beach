import { tideRest } from './shapes'

/** Columns across the picture for which the edge of the water is simulated. */
export const COLUMNS = 512
const PERIOD = 13
const STEP = 1 / 15

const hash = (n: number) => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5453; return x - Math.floor(x) }
function wander(x: number, seed: number) {
  const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f)
  return (hash(i + seed * 17.3) * (1 - s) + hash(i + 1 + seed * 17.3) * s) * 2 - 1
}

/**
 * The swash: each wave climbs the sand fast, hesitates, slides back slowly.
 * Behind it the sand keeps a sheen whose edge recedes as it dries.
 */
export class Tide {
  /** per column: edge of the water, edge of the sheen, foam freshness, swash phase */
  readonly data = new Float32Array(COLUMNS * 4)
  private rest = new Float32Array(COLUMNS)
  private time = -1e9

  constructor(private seed: number) {
    for (let i = 0; i < COLUMNS; i++) this.rest[i] = tideRest((i + 0.5) / COLUMNS)
  }

  private edge(i: number, time: number) {
    const u = (i + 0.5) / COLUMNS
    const phase = time / PERIOD + 0.36 * u + 0.1 * wander(u * 3.1, this.seed) + 40
    const n = Math.floor(phase), x = phase - n
    const rise = 0.34
    const climb = x < rise ? Math.sin((x / rise) * Math.PI * 0.5) : Math.cos(((x - rise) / (1 - rise)) * Math.PI * 0.5) ** 1.3
    const size = 0.55 + 0.45 * hash(n + this.seed)
    const scale = 0.3 + 0.85 * u
    const lobes = 0.55 * wander(u * 7 + n * 5.3, this.seed + 1) + 0.28 * wander(u * 17 + n * 2.1, this.seed + 2) + 0.1 * wander(u * 46 + n, this.seed + 3)
    const still = 0.0035 * wander(u * 9, this.seed + 4) + 0.0016 * wander(u * 31, this.seed + 5)
    return { v: this.rest[i] + 0.016 * scale + still - climb * scale * 0.034 * size * (1 + 0.55 * lobes), x, climb }
  }

  update(time: number) {
    if (time < this.time || time - this.time > 30) {
      this.time = time - 30
      for (let i = 0; i < COLUMNS; i++) this.data[i * 4 + 1] = this.edge(i, this.time).v
    }
    const steps = Math.max(1, Math.ceil((time - this.time) / STEP)), dt = (time - this.time) / steps
    for (let s = 1; s <= steps; s++) {
      const now = this.time + dt * s
      for (let i = 0; i < COLUMNS; i++) {
        const e = this.edge(i, now), k = i * 4, scale = 0.3 + 0.85 * ((i + 0.5) / COLUMNS)
        this.data[k] = e.v
        this.data[k + 1] = Math.min(e.v, this.data[k + 1] + dt * 0.0026 * scale)
        this.data[k + 2] = e.x < 0.34 ? 1 : Math.max(0, 1 - (e.x - 0.34) * 0.9)
        this.data[k + 3] = e.x
      }
    }
    this.time = time
    return this.data
  }
}
