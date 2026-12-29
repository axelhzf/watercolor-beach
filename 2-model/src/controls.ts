interface Actions { replay(): void; setTime(t: number | null): void; save(): void }

export function createControls(act: Actions, visible: boolean) {
  const el = document.getElementById('controls')!
  if (!visible) { el.remove(); return { show(_t: number, _held: boolean) {} } }
  el.hidden = false
  const range = el.querySelector<HTMLInputElement>('#time')!
  const flow = el.querySelector<HTMLButtonElement>('#flow')!
  const name = (t: number) => (t < 0.12 || t > 0.95 ? 'gold' : t < 0.36 ? 'dusk' : t < 0.62 ? 'blue hour' : t < 0.86 ? 'moonlight' : 'dawn')
  const show = (t: number, held: boolean) => {
    if (document.activeElement !== range || !held) range.value = String(Math.round(t * 1000) / 1000)
    range.setAttribute('aria-valuetext', name(t))
    flow.setAttribute('aria-pressed', String(!held))
    flow.textContent = held ? 'let time pass' : 'hold this hour'
  }
  el.querySelector('#replay')!.addEventListener('click', () => act.replay())
  el.querySelector('#save')!.addEventListener('click', () => act.save())
  range.addEventListener('input', () => { const t = Number(range.value) % 1; act.setTime(t); show(t, true) })
  flow.addEventListener('click', () => { const hold = flow.getAttribute('aria-pressed') === 'true'; const t = Number(range.value) % 1; act.setTime(hold ? t : null); show(t, hold) })
  let timer = 0
  const wake = () => { el.classList.remove('idle'); clearTimeout(timer); timer = window.setTimeout(() => { if (!el.contains(document.activeElement) || !el.matches(':focus-within:has(:focus-visible)')) el.classList.add('idle') }, 3200) }
  for (const n of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(n, wake, { passive: true })
  wake()
  return { show }
}
