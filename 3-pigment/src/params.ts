const q = new URLSearchParams(location.search)
const num = (k: string) => { const v = q.get(k); if (v === null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null }
const time = num('t')

export type View = 'print' | 'underdrawing' | 'silhouette' | 'noise' | 'plates' | 'wash' | 'lines' | 'swatch'
export const params = {
  t: time === null ? null : ((time % 1) + 1) % 1,
  seed: num('seed') ?? 1,
  intro: num('intro'),
  skipIntro: q.has('skipIntro'),
  still: q.has('still'),
  ui: q.get('ui') !== '0',
  view: (q.get('view') ?? 'print') as View,
  noFloat: q.has('nofloat'),
  steps: num('steps'),
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
}
