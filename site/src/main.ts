import { Stage, type Hand } from './stage'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const root = document.documentElement, stageEl = $('stage'), note = $('note')
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const stage = new Stage(stageEl)

const scenes = [...document.querySelectorAll<HTMLElement>('main > section')].map(el => ({
  el, u: Number(el.dataset.u), v: Number(el.dataset.v), near: Number(el.dataset.near), t: Number(el.dataset.t),
  // on an upright screen the words stand low, so the picture goes high
  phone: (el.dataset.phone ?? '.5 0 -.5').split(' ').map(Number), view: Number(el.dataset.view ?? 0), hand: el.dataset.paint ? Number(el.dataset.paint) as Hand : null, middle: 0, top: 0,
}))
const yours = scenes.at(-1)!

// ---- where are we in the scroll ----
let tall = false, reach = 1
function survey() {
  tall = innerWidth / innerHeight < 0.8
  for (const s of scenes) {
    const r = s.el.getBoundingClientRect(), y = r.top + scrollY
    s.top = y; s.middle = y + r.height / 2
  }
  scenes[0].middle = innerHeight / 2 // the opening is read from its top
  yours.middle = Math.max(yours.top + innerHeight, scenes.at(-2)!.middle + 1)
  reach = Math.max(1, yours.middle - innerHeight / 2)
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k
const ease = (x: number) => x * x * (3 - 2 * x)
let picked: Hand | null = null, scene = scenes[0], hour = scenes[0].t, wantHour = hour, sentHour = -1, sentCam = '', sentView = -1
let manual: number | 'flow' | null = null // the visitor's own hour, only in the last scene

function read() {
  const y = scrollY + innerHeight / 2
  let i = scenes.findIndex(s => s.middle > y)
  if (i < 0) i = scenes.length
  const a = scenes[Math.max(0, i - 1)], b = scenes[Math.min(scenes.length - 1, i)]
  const k = a === b ? 0 : Math.min(1, Math.max(0, (y - a.middle) / (b.middle - a.middle)))
  const now = scenes.findLast(s => s.top <= y) ?? scenes[0]
  // the camera rests while a slip is being read, and travels in between
  const c = ease(Math.min(1, Math.max(0, (k - 0.22) / 0.56)))
  const [p, q] = [a, b].map(s => (tall ? s.phone : [s.u, s.v, s.near]))
  const cam = { type: 'benijo:camera' as const, u: mix(p[0], q[0], c), v: mix(p[1], q[1], c), near: mix(p[2], q[2], c) }
  const key = `${cam.u.toFixed(4)} ${cam.v.toFixed(4)} ${cam.near.toFixed(4)}`
  if (key !== sentCam) { sentCam = key; stage.say({ ...cam, cut: calm.matches }) }
  wantHour = mix(a.t, b.t, k)

  if (now !== scene) { scene = now; if (now !== yours) free(null); if (now.hand) picked = null }
  if (now.view !== sentView) { sentView = now.view; stage.say({ type: 'benijo:view', view: now.view }) }
  const begun = scrollY > innerHeight * 0.12
  if (begun && !root.classList.contains('begun')) { root.classList.add('begun'); stage.say({ type: 'benijo:intro', to: 999, rate: 2.8 }) }
  root.classList.toggle('ended', footer.getBoundingClientRect().top < innerHeight - 70)
  const hand = now.hand ?? picked ?? 3
  if (webgl && hand !== stage.wanted && hand !== failed) void stage.show(hand, `skipIntro&t=${hour.toFixed(3)}`)
  thread.style.transform = `translateY(${Math.min(1, scrollY / reach) * innerHeight * 0.72}px)`
}

const footer = document.querySelector('footer')!
const thread = document.querySelector<HTMLElement>('#thread i')!
const DISC: [number, string][] = [[0, '#e8a548'], [0.25, '#d9543c'], [0.45, '#7f8fb8'], [0.6, '#f4eedd'], [0.85, '#f4eedd'], [1, '#e8a548']]
const discAt = (t: number) => DISC.findLast(d => d[0] <= t)![1]
const names: [number, string][] = [[0, 'Gold'], [0.18, 'Dusk'], [0.36, 'Blue hour'], [0.6, 'Moonlight'], [0.84, 'Dawn'], [0.95, 'Gold']]

let then = performance.now()
function tick(now: number) {
  requestAnimationFrame(tick)
  const dt = Math.min(0.1, (now - then) / 1000); then = now
  if (manual !== null) return
  hour += (wantHour - hour) * (calm.matches ? 1 : 1 - Math.exp(-dt * 4))
  if (Math.abs(hour - sentHour) > 0.0012) {
    sentHour = hour
    stage.say({ type: 'benijo:time', t: hour })
    root.style.setProperty('--disc', discAt(hour))
    if (scene === yours) tellHour(hour)
  }
}

// ---- the visitor's hands ----
const pointed = (e: PointerEvent) => !(e.target as Element).closest('.slip, .tray, a, button, input, footer, nav')
let wetting = false
addEventListener('pointerdown', e => {
  if (e.button || !pointed(e)) return
  wetting = true
  if (e.pointerType === 'mouse') e.preventDefault() // dragging water, not selecting words
  stage.say({ type: 'benijo:touch', x: e.clientX, y: e.clientY, phase: 'down' })
})
addEventListener('pointermove', e => { if (wetting) stage.say({ type: 'benijo:touch', x: e.clientX, y: e.clientY, phase: 'move' }) })
for (const n of ['pointerup', 'pointercancel'] as const) addEventListener(n, () => { if (wetting) { wetting = false; stage.say({ type: 'benijo:touch', x: 0, y: 0, phase: 'up' }) } })

const seals = [...document.querySelectorAll<HTMLButtonElement>('#hands button')]
let failed: Hand | null = null
for (const b of seals) b.onclick = () => {
  const hand = Number(b.value) as Hand
  picked = hand; failed = null
  void stage.show(hand, `skipIntro&t=${hour.toFixed(3)}`)
}
stage.onchange = (hand, busy) => { for (const b of seals) { const on = Number(b.value) === hand; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('busy', on && busy) } }
stage.onfail = hand => { failed = hand; if (picked === hand) picked = null; say('That painting could not be opened on this device.') }

const slider = $<HTMLInputElement>('hour'), flow = $<HTMLButtonElement>('flow')
function tellHour(t: number) { slider.value = String(t); slider.setAttribute('aria-valuetext', names.findLast(n => n[0] <= t)![1]) }
function free(to: typeof manual) {
  if (manual === to) return
  if (to === null && typeof manual === 'number') hour = manual
  manual = to; sentHour = -1
  flow.setAttribute('aria-pressed', String(to === 'flow'))
}
slider.oninput = () => { const t = Number(slider.value); free(t); hour = t; tellHour(t); stage.say({ type: 'benijo:time', t }) }
flow.onclick = () => { if (manual === 'flow') { free(Number(slider.value)); stage.say({ type: 'benijo:time', t: Number(slider.value) }) } else { free('flow'); stage.say({ type: 'benijo:time', t: null }) } }
// while the day passes by itself, the slider follows at the paintings' own pace: a day in 240 seconds
setInterval(() => { if (manual === 'flow') tellHour((Number(slider.value) + 1 / 240) % 1) }, 1000)
$('again').onclick = () => stage.say({ type: 'benijo:intro', to: 999, rate: 1, restart: true })
$('keep').onclick = () => stage.canvas?.toBlob(blob => {
  if (!blob) return say('The print could not be saved.')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = 'benijo.png'; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}, 'image/png')

let hush = 0
function say(text: string) { note.textContent = text; clearTimeout(hush); hush = window.setTimeout(() => { note.textContent = '' }, 5000) }

// ---- begin ----
const webgl = !!document.createElement('canvas').getContext('webgl2')
if (!webgl) { stageEl.classList.add('still'); $('hands').hidden = true; $('pour').textContent = 'Scroll to read'; yours.el.remove() }
survey()
if (webgl) {
  const fresh = scrollY < innerHeight * 0.12
  picked = null
  void stage.show(3, fresh ? `t=${hour}` : `skipIntro&t=${hour}`).then(() => { if (!root.classList.contains('begun')) stage.say({ type: 'benijo:intro', to: 9.3 }) })
}
read()
addEventListener('scroll', read, { passive: true })
addEventListener('resize', () => { survey(); read() })
addEventListener('load', () => { survey(); read() })
void document.fonts.ready.then(() => { survey(); read() })
requestAnimationFrame(tick)
