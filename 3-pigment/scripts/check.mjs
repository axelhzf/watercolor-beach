// Interaction and simulation checks. Usage: node scripts/check.mjs [outDir] [port] ; needs the dev server running.
import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync, rmdirSync, statSync, utimesSync } from 'node:fs'
const out = process.argv[2] ?? '.', port = process.argv[3] ?? 5173, only = process.argv[4], LOCK = '/tmp/benijo-shot.lock'
for (;;) {
  try { mkdirSync(LOCK); break } catch {
    try { if (Date.now() - statSync(LOCK).mtimeMs > 120000) rmdirSync(LOCK) } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
}
const beat = setInterval(() => { try { utimesSync(LOCK, new Date(), new Date()) } catch {} }, 10000)
let browser, failed = 0
const ok = (name, pass, note = '') => { if (!pass) failed++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name} ${note}`) }
try {
  browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const open = async (q, opts = {}) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, ...opts }), logs = []
    page.on('console', m => ['error', 'warning'].includes(m.type()) && logs.push(m.text())); page.on('pageerror', e => logs.push(e.message)); page.logs = logs
    await page.goto(`http://localhost:${port}/?${q}`); await page.waitForFunction('window.__ready===true', null, { timeout: 30000 }); return page
  }
  const state = p => p.evaluate(() => ({ day: __benijo.day, intro: __benijo.intro, sea: __benijo.sea, fps: __fps, canvas: __benijo.canvas }))
  const tests = {
    async swatch() {
      const p = await open('view=swatch&steps=0')
      const r = await p.evaluate(() => { const b = __benijo, start = b.measure(), at = []; for (let i = 0; i < 4; i++) { b.step(250); at.push(b.measure()) } b.render(); return { start, at } })
      const sum = m => m.total.reduce((a, b) => a + b, 0), drift = r.at.map(m => (sum(m) / sum(r.start) - 1) * 100)
      ok('1000 steps: no NaN or infinity', [r.start, ...r.at].every(m => m.broken === 0))
      ok('closed swatch keeps its pigment', drift.every(d => Math.abs(d) < 1), 'total drift % at 250/500/750/1000: ' + drift.map(d => d.toFixed(4)).join(' '))
      console.log('     per pigment drift % at 1000: ' + r.at[3].total.map((t, i) => ((t / r.start.total[i] - 1) * 100).toFixed(3)).join(' '), ' water left', r.at[3].water.toFixed(1))
      await p.close()
    },
    async live() {
      const p = await open('skipIntro&t=0.25&seed=1&ui=0')
      await p.waitForTimeout(6000); await p.screenshot({ path: `${out}/live-0.png` }); const a = await state(p)
      ok('frame rate, held time', a.fps > 50, `${a.fps.toFixed(1)} fps, canvas ${a.canvas}`)
      await p.waitForTimeout(4000); await p.screenshot({ path: `${out}/live-1.png` })
      await p.mouse.move(760, 200); await p.mouse.down(); await p.mouse.move(860, 260, { steps: 12 }); await p.mouse.up()
      await p.mouse.click(400, 700); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/touch-0.png` })
      await p.waitForTimeout(5000); await p.screenshot({ path: `${out}/touch-1.png` })
      await p.waitForTimeout(20000); await p.screenshot({ path: `${out}/live-2.png` })
      { const z = await state(p); ok('frame rate after a minute of life', z.fps > 50, `${z.fps.toFixed(1)} fps, canvas ${z.canvas}`) }
      ok('no console errors (live)', p.logs.length === 0, p.logs.join('|').slice(0, 300)); await p.close()
    },
    async controls() {
      const p = await open('skipIntro&seed=1'); await p.waitForTimeout(3000)
      const a = await state(p); await p.waitForTimeout(3000); const b = await state(p)
      ok('the day passes', b.day > a.day, `${a.day.toFixed(4)} -> ${b.day.toFixed(4)}, ${b.fps.toFixed(1)} fps while light changes`)
      await p.evaluate(() => postMessage({ type: 'benijo:time', t: 0.75 }, '*')); await p.waitForTimeout(5000)
      const c = await state(p); ok('postMessage holds a time', Math.abs(c.day - 0.75) < 0.002, c.day.toFixed(4)); await p.screenshot({ path: `${out}/message-night.png` })
      await p.waitForTimeout(1500); ok('held', (await state(p)).day === (await state(p)).day && Math.abs((await state(p)).day - 0.75) < 0.002)
      await p.evaluate(() => postMessage({ type: 'benijo:time', t: null }, '*')); await p.waitForTimeout(1500); ok('t:null resumes', (await state(p)).day > c.day)
      await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); ok('keyboard reaches the slider', await p.evaluate(() => document.activeElement?.type === 'range'))
      await p.keyboard.press('Home'); await p.waitForTimeout(6000); const d = (await state(p)).day; ok('slider by keyboard sets the time', d < 0.01 || d > 0.99, d.toFixed(4)); await p.screenshot({ path: `${out}/controls.png` })
      const dl = p.waitForEvent('download'); await p.getByRole('button', { name: 'Save' }).click(); const file = await (await dl).path(), png = readFileSync(file)
      ok('PNG saved', png.readUInt32BE(0) === 0x89504e47 && png.length > 500000, `${(png.length / 1e6).toFixed(1)} MB`)
      await p.getByRole('button', { name: 'Replay' }).click(); await p.waitForTimeout(500); const e = (await state(p)).intro; ok('replay starts over', e < 1.5, e.toFixed(2))
      await p.waitForTimeout(12000); await p.screenshot({ path: `${out}/replay-12s.png` }); ok('frame rate in the opening', (await state(p)).fps > 50, (await state(p)).fps.toFixed(1))
      ok('no console errors (controls)', p.logs.length === 0, p.logs.join('|').slice(0, 300)); await p.close()
    },
    async reduced() {
      const p = await open('seed=1', { reducedMotion: 'reduce' }); const a = await state(p); await p.waitForTimeout(2000); const b = await state(p)
      ok('reduced motion: finished at once, slow sea', a.intro >= 40 && b.sea - a.sea < 0.5, `sea moved ${(b.sea - a.sea).toFixed(2)} s in 2 s`); await p.close()
      const f = await open('nofloat&still&t=0.25&ui=0&seed=1'); await f.screenshot({ path: `${out}/fallback.png` }); ok('fallback without float targets', f.logs.length === 0, f.logs.join('|').slice(0, 300)); await f.close()
      const s = await open('still&t=0.25'); await s.evaluate(() => postMessage({ type: 'benijo:time', t: 0.5 }, '*')); await s.waitForTimeout(2500); const q = await state(s); ok('postMessage while still', Math.abs(q.day - 0.5) < 1e-6 && await s.evaluate(() => __ready), JSON.stringify(q) + s.logs.join('|')); await s.close()
    },
    async long() { // most of a day, live
      const p = await open('skipIntro&seed=1&ui=0'), log = []
      for (let i = 0; i < 6; i++) { await p.waitForTimeout(30000); const b = await p.evaluate(() => __benijo.painter.balance()), s = await state(p); log.push(b); console.log(`     day ${s.day.toFixed(3)} painted/wanted: sea and sand ${b.living.toFixed(3)}, sky and rock ${b.still.toFixed(3)}, misplaced ${(b.misplaced * 100).toFixed(1)}%, ${s.fps.toFixed(1)} fps`); await p.screenshot({ path: `${out}/long-${i}.png` }) }
      ok('no build-up over three minutes', log.every(b => b.living > .85 && b.living < 1.12 && b.still > .85 && b.still < 1.12 && b.misplaced < .12)); await p.close()
    },
    async retina() {
      const p = await open('skipIntro&t=0.25&seed=1&ui=0', { deviceScaleFactor: 2 }); await p.waitForTimeout(7000); const a = await state(p)
      ok('frame rate at 2x pixels', a.fps > 50, `${a.fps.toFixed(1)} fps, canvas ${a.canvas}`); await p.screenshot({ path: `${out}/retina.png` }); await p.close()
    },
  }
  for (const [name, run] of Object.entries(tests)) if (!only || only.split(',').includes(name)) await run()
} finally { await browser?.close(); clearInterval(beat); try { rmdirSync(LOCK) } catch {} }
process.exit(failed ? 1 : 0)
