/** What a surrounding page may ask of a painting: move closer, show how it is made, paint again, wet the paper. */
export type Rect = { x: number; y: number; w: number; h: number } // the picture on the canvas, pixels from the bottom left
export type Order =
  | { type: 'benijo:camera'; u: number; v: number; near: number; cut?: boolean }
  | { type: 'benijo:view'; view: number }
  | { type: 'benijo:intro'; to: number; rate?: number; restart?: boolean }
  | { type: 'benijo:touch'; x: number; y: number; phase: 'down' | 'move' | 'up' }

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

export class Stagehand {
  private at = { u: 0.5, v: 0.5, near: 0 }
  private goal = { ...this.at }
  /** from, to, progress of the wet front between two views */
  readonly view = [0, 0, 1]
  /** page pixel = xy + canvas pixel * z */
  readonly lens = [0, 0, 1]
  get moving() { return this.view[2] < 1 || (['u', 'v', 'near'] as const).some(k => Math.abs(this.goal[k] - this.at[k]) > 1e-4) }

  constructor(on: { intro?: (o: Extract<Order, { type: 'benijo:intro' }>) => void; touch: (x: number, y: number, phase: 'down' | 'move' | 'up') => void; changed?: () => void }) {
    addEventListener('message', e => {
      const d = e.data as Order | null
      if (!d || typeof d !== 'object') return
      if (d.type === 'benijo:camera' && [d.u, d.v, d.near].every(Number.isFinite)) { this.goal = { u: d.u, v: d.v, near: clamp(d.near, -1, 4) }; if (d.cut) this.at = { ...this.goal } }
      else if (d.type === 'benijo:view' && Number.isFinite(d.view)) { if (d.view !== this.view[1]) { this.view[0] = this.view[1]; this.view[1] = d.view; this.view[2] = 0 } }
      else if (d.type === 'benijo:intro') on.intro?.(d)
      else if (d.type === 'benijo:touch' && Number.isFinite(d.x + d.y)) on.touch(d.x, d.y, d.phase)
      else return
      on.changed?.()
    })
  }

  /** near 0 shows the whole sheet, 1 lets the picture just cover the window, 2 is twice as close; -1 steps back, and u, v then slide the sheet aside. */
  step(dt: number, r: Rect, W: number, H: number) {
    const k = 1 - Math.exp(-dt * 3), a = this.at, g = this.goal
    a.u += (g.u - a.u) * k; a.v += (g.v - a.v) * k; a.near += (g.near - a.near) * k
    this.view[2] = Math.min(1, this.view[2] + dt / 2.4)
    const cover = Math.max(W / r.w, H / r.h, 1) * 1.03, back = Math.max(0, -a.near), z = 1 / (back ? 1 - 0.24 * back : a.near <= 1 ? cover ** a.near : cover * a.near)
    const place = (o: number, size: number, f: number, seen: number) => (seen >= size ? o + size / 2 : clamp(o + f * size, o + seen / 2, o + size - seen / 2))
    const m = clamp(a.near, 0, 1), cx = W / 2 + (a.u - 0.5) * W * back + (place(r.x, r.w, a.u, W * z) - W / 2) * m, cy = H / 2 + (a.v - 0.5) * H * back + (place(r.y, r.h, a.v, H * z) - H / 2) * m
    this.lens[0] = cx - W * z / 2; this.lens[1] = cy - H * z / 2; this.lens[2] = z
  }

  /** Window fractions (from the top left) to page fractions (from the top left). */
  toPage(fx: number, fy: number, W: number, H: number) {
    const [x, y, z] = this.lens
    return { fx: (x + fx * W * z) / W, fy: 1 - (y + (1 - fy) * H * z) / H }
  }
}
