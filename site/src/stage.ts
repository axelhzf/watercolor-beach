import type { Order } from '../../shared/stagehand'

type Say = Order | { type: 'benijo:time'; t: number | null }
type PaintingWindow = Window & { __ready?: boolean }
export type Hand = 1 | 2 | 3

const FOLDER: Record<Hand, string> = { 1: 'shaders', 2: 'model', 3: 'pigment' }
const calm = matchMedia('(prefers-reduced-motion: reduce)')

class Sheet {
  readonly el = document.createElement('div')
  readonly frame = document.createElement('iframe')
  constructor(readonly hand: Hand, query: string) {
    this.el.className = 'sheet'
    this.frame.tabIndex = -1
    this.frame.title = 'Painting'
    this.frame.src = `./paint/${FOLDER[hand]}/index.html?ui=0&seed=1&${query}`
    this.el.append(this.frame)
  }
  say(order: Say) { this.frame.contentWindow?.postMessage(order, '*') }
  async ready(patience = 25000) {
    const until = performance.now() + patience
    while (performance.now() < until) {
      if ((this.frame.contentWindow as PaintingWindow | null)?.__ready) return true
      if (!this.el.isConnected) return false
      await new Promise(r => setTimeout(r, 60))
    }
    return false
  }
}

/** A ragged ink blot, used as the mask through which a new painting soaks into the old one. */
function blot() {
  const n = 640, c = document.createElement('canvas'), x = c.getContext('2d')!
  c.width = c.height = n
  const waves = Array.from({ length: 16 }, (_, i) => [i + 2, Math.random() * 6.28, (0.02 + Math.random() * 0.035) / Math.sqrt(1 + i * 0.5)])
  for (let layer = 0; layer < 14; layer++) {
    x.globalAlpha = 0.24
    x.beginPath()
    for (let i = 0; i <= 420; i++) {
      const a = i / 420 * Math.PI * 2, r = 0.45 - layer * 0.0055 + waves.reduce((s, [k, p, h]) => s + Math.sin(a * k + p + layer * 0.05 * k * 0.3) * h * 0.55, -0.05)
      x.lineTo(n / 2 + Math.cos(a) * r * n, n / 2 + Math.sin(a) * r * n)
    }
    x.fill()
  }
  return `url(${c.toDataURL()})`
}

/** Holds the painting on show, and lets another soak through it. Never more than two are alive. */
export class Stage {
  private shown: Sheet | null = null
  private coming: Sheet | null = null
  private mask = ''
  private last = new Map<string, Say>()
  onchange: (hand: Hand, busy: boolean) => void = () => {}
  onfail: (hand: Hand) => void = () => {}
  constructor(private root: HTMLElement) {}

  get canvas() { return this.shown?.frame.contentDocument?.querySelector('canvas') ?? null }
  get wanted(): Hand | null { return this.coming?.hand ?? this.shown?.hand ?? null }

  /** Tells every living sheet, and remembers it for the next one. */
  say(order: Say) {
    if (order.type !== 'benijo:touch' && order.type !== 'benijo:intro') this.last.set(order.type, order)
    this.shown?.say(order)
    if (order.type !== 'benijo:touch') this.coming?.say(order)
  }

  async show(hand: Hand, query: string): Promise<boolean> {
    if (this.wanted === hand) return true
    if (this.shown?.hand === hand) { this.coming?.el.remove(); this.coming = null; this.onchange(hand, false); return true }
    this.coming?.el.remove()
    const sheet = this.coming = new Sheet(hand, query), old = this.shown
    if (old) sheet.el.style.visibility = 'hidden'
    this.root.append(sheet.el)
    this.onchange(hand, true)
    const ok = await sheet.ready()
    if (this.coming !== sheet) return false
    if (!ok) {
      sheet.el.remove(); this.coming = null
      this.onfail(hand)
      if (old) this.onchange(old.hand, false)
      return false
    }
    for (const order of this.last.values()) sheet.say(order.type === 'benijo:camera' ? { ...order, cut: true } : order)
    this.shown = sheet; this.coming = null
    this.onchange(hand, false)
    if (old) {
      await new Promise(r => setTimeout(r, 120)) // let it take its place before anyone sees it
      sheet.el.style.visibility = ''
      if (calm.matches) await sheet.el.animate({ opacity: [0, 1] }, 500).finished
      else {
        const full = Math.hypot(innerWidth, innerHeight) * 3.1
        sheet.el.style.maskImage = this.mask ||= blot()
        await sheet.el.animate({ maskSize: ['0px 0px', `${full * 0.16}px ${full * 0.16}px`, `${full}px ${full}px`], offset: [0, 0.3, 1] }, { duration: 2300, easing: 'cubic-bezier(.45,.05,.55,.95)' }).finished
        sheet.el.style.maskImage = ''
      }
      old.el.remove()
    }
    return true
  }
}
