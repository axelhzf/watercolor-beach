const icon = (d: string) => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`
const PLAY = icon('<path d="M7 4.5v11l8.5-5.5z"/>')
const PAUSE = icon('<path d="M7 5v10M13 5v10"/>')

export interface ControlActions {
  replay(): void
  hold(t: number): void
  toggleCycle(): void
  save(): void
}

const NAMES: [number, string][] = [[0, 'golden light'], [0.125, 'late gold'], [0.25, 'dusk'], [0.375, 'afterglow'], [0.5, 'blue hour'], [0.625, 'nightfall'], [0.75, 'moonlight'], [0.875, 'pale dawn'], [1, 'golden light']]

export class Controls {
  private root = document.createElement('div')
  private range = document.createElement('input')
  private cycle: HTMLButtonElement
  private timer = 0

  constructor(actions: ControlActions) {
    this.root.className = 'controls'
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', 'Painting controls')
    const button = (label: string, html: string, run: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.title = label
      b.setAttribute('aria-label', label)
      b.innerHTML = html
      b.addEventListener('click', run)
      return b
    }
    this.cycle = button('Pause the day', PAUSE, () => actions.toggleCycle())
    Object.assign(this.range, { type: 'range', min: '0', max: '1', step: '0.005', title: 'Time of day' })
    this.range.setAttribute('aria-label', 'Time of day')
    this.range.addEventListener('input', () => actions.hold(Number(this.range.value)))
    this.root.append(
      button('Paint again', icon('<path d="M4.5 10a5.5 5.5 0 1 0 1.8-4.1M6.5 2.8v3.4h3.4"/>'), () => actions.replay()),
      this.cycle,
      this.range,
      button('Save as PNG', icon('<path d="M10 3.5v8.5M6.5 9 10 12.5 13.500 9M4 16h12"/>'), () => actions.save()),
    )
    document.body.append(this.root)
    for (const e of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(e, () => this.wake(), { passive: true })
    this.wake()
  }

  private wake() {
    this.root.classList.remove('idle')
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.root.classList.add('idle'), 3500)
  }

  show(t: number, held: boolean) {
    if (document.activeElement !== this.range || !held) this.range.value = String(t)
    const name = NAMES.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a))[1]
    if (this.range.getAttribute('aria-valuetext') !== name) this.range.setAttribute('aria-valuetext', name)
    const label = held ? 'Let the day pass' : 'Pause the day'
    if (this.cycle.title !== label) {
      this.cycle.title = label
      this.cycle.setAttribute('aria-label', label)
      this.cycle.innerHTML = held ? PLAY : PAUSE
    }
  }
}
