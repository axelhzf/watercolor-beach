/** Everything that depends only on time: sun, moon, waves, tide, birds. Pure functions, so captures repeat exactly. */
const ss = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
const fract = (x: number) => x - Math.floor(x)
export const DAY = 240
export const INTRO = 40
export const WAVE = 9.5      // seconds between breakers
const LIFE = 4.6             // how many intervals a breaker lives

export function lights(t: number) {
  const s = t > 0.62 ? t - 1 : t
  const sunV = 0.4405 + (0.25 - s) * 0.68
  const sun = [0.455, sunV, 0.030 + 0.006 * ss(0.05, 0.25, s), ss(-0.075, -0.01, s) * (1 - ss(0.29, 0.32, s))]
  const m = ss(0.545, 0.62, t) * (1 - ss(0.86, 0.93, t))
  const moon = [0.375, 0.80 - (t - 0.55) * 0.42, 0.027, m]
  return {
    sun, moon,
    paths: [
      [0.455, ss(-0.05, 0.02, s) * (1 - ss(0.262, 0.31, s)), 0.020, 0.34],
      [0.375, m, 0.017, 0.30],
    ],
    stars: ss(0.56, 0.66, t) * (1 - ss(0.84, 0.89, t)),
    lightMix: ss(0.42, 0.60, t) * (1 - ss(0.86, 0.95, t)),
    mist: 0.75 + 0.25 * ss(0.5, 0.9, t),
  }
}

function swash(T: number) {
  const p = fract(T / WAVE + 0.16)
  const w = p < 0.34 ? ss(0, 0.34, p) : 1 - ss(0.34, 1, p) * 1
  return -0.62 + 1.15 * w * (0.75 + 0.25 * Math.sin(T * 0.071 + 1)) + 0.38 * Math.sin((T / 53) * 6.283)
}
export function tide(T: number) {
  const now = swash(T)
  let reach = now, since = 0
  for (let i = 1; i < 90; i++) { const r = swash(T - i * 0.4) - i * 0.4 * 0.045; if (r > reach) { reach = r; since = i * 0.4 } }
  return [now, reach, Math.min(1, since / 16), 0.135]
}
export function waves(T: number) {
  const out: number[][] = []
  const n = Math.floor(T / WAVE + 0.16)
  for (let i = 0; i < 5; i++) {
    const k = n - i, ph = (T / WAVE + 0.16 - k) / LIFE
    if (ph >= 1 || ph < 0) { out.push([0, 0, 0, 0]); continue }
    const s = 0.10 + 0.88 * Math.pow(ph, 1.45)
    out.push([s, ss(0.02, 0.22, ph) * (1 - ss(0.80, 1, ph)) * (0.78 + 0.22 * Math.sin(k * 2.4)), ((k % 97) + 97) % 97, ph])
  }
  return out.reverse()       // farthest is youngest: draw it first
}
export function birds(T: number, seed: number) {
  const out: number[][] = [], bank: number[] = []
  // offset, height, half span, speed: three together over the ridge, a pair further right
  const D = [[0.589, 0.512, 0.0270, 0.0062], [0.548, 0.534, 0.0200, 0.0062], [0.612, 0.489, 0.0165, 0.0062], [0.135, 0.556, 0.0180, 0.0050], [0.172, 0.541, 0.0140, 0.0050]]
  D.forEach(([o, v, size, sp], i) => {
    const u = fract(o! + (seed - 1) * 0.137 + T * sp!) * 1.3 - 0.15
    const a = T * (0.23 + i * 0.03) + i * 1.9
    const burst = ss(0.75, 0.95, Math.sin(T * 0.31 + i * 2.2))
    out.push([u, v! + 0.011 * Math.sin(a) + 0.004 * Math.sin(a * 2.3), size!, 1.0 + burst * 1.5 * Math.sin(T * 9 + i)])
    bank.push(0.34 * Math.sin(a + 0.8) + 0.1)
  })
  return { out, bank }
}
