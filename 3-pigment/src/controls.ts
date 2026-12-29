interface Actions { replay(): void; save(): void; setTime(t: number | null): void; canReplay: boolean }
const HOURS: [number, string][] = [[0.13, 'Gold'], [0.37, 'Dusk'], [0.62, 'Blue hour'], [0.86, 'Night'], [0.96, 'Dawn'], [1.01, 'Gold']]
const nameOf = (t: number) => HOURS.find(([end]) => t < end)![1]

/** A small bar that fades when nobody needs it. */
export function buildControls(act: Actions) {
  const bar = document.createElement('div')
  bar.className = 'bar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Painting controls')
  const button = (label: string, title: string, click: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.title = title; b.addEventListener('click', click); bar.append(b); return b }
  button('Replay', 'Paint it again from blank paper', act.replay).disabled = !act.canReplay
  const label = document.createElement('label'), text = document.createElement('span'), range = document.createElement('input')
  Object.assign(range, { type: 'range', min: '0', max: '0.999', step: '0.001' }); range.setAttribute('aria-label', 'Time of day')
  text.className = 'hour'; label.append(text, range); bar.append(label)
  const flow = button('Hold', 'Hold or release the passing of the day', () => act.setTime(flow.getAttribute('aria-pressed') === 'true' ? null : Number(range.value)))
  button('Save', 'Save this impression as a PNG', act.save)
  document.body.append(bar)
  let busy = 0
  range.addEventListener('input', () => { busy = performance.now(); act.setTime(Number(range.value)) })
  let timer = 0
  const wake = () => { bar.classList.add('on'); clearTimeout(timer); timer = window.setTimeout(() => { if (!bar.contains(document.activeElement) || !bar.matches(':focus-within:has(:focus-visible)')) bar.classList.remove('on') }, 2600) }
  for (const n of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(n, wake, { passive: true })
  wake()
  return {
    show(t: number, held: boolean) {
      if (performance.now() - busy > 400) range.value = String(t)
      text.textContent = nameOf(t); range.setAttribute('aria-valuetext', nameOf(t))
      flow.setAttribute('aria-pressed', String(held)); flow.textContent = held ? 'Let it pass' : 'Hold'
    },
  }
}
