// node tools/page-check.mjs <port or address>: the page's behaviour, one browser, one page at a time
import { chromium } from 'playwright-core'
const at = process.argv[2], url = at.startsWith('http') ? at : `http://127.0.0.1:${at}/_site/`, args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
const ok = (name, v, extra = '') => console.log(v ? 'ok  ' : 'FAIL', name, extra)
let b = await chromium.launch({ channel: 'chromium', headless: true, args })
const open = async (o = {}) => { const p = await b.newPage({ viewport: { width: 1280, height: 800 }, ...o }); p.bad = []; p.on('console', m => m.type() === 'error' && p.bad.push(m.text())); p.on('pageerror', e => p.bad.push(e.message)); p.on('response', r => r.status() >= 400 && p.bad.push(r.url())); await p.goto(url); return p }
const inner = (p, f) => p.evaluate(`(() => { const w = [...document.querySelectorAll('.sheet iframe')].at(-1).contentWindow; return (${f})(w) })()`)
const hand = p => p.evaluate(() => [...document.querySelectorAll('.sheet iframe')].map(f => f.src.match(/paint\/(\w+)/)[1]).join('+'))
const go = (p, i) => p.evaluate(i => { const s = document.querySelectorAll('main > section')[i]; scrollTo(0, s.offsetTop + s.offsetHeight / 2 - innerHeight / 2) }, i)
{
  const p = await open(); await p.waitForTimeout(12500)
  const held = await inner(p, 'w => w.__benijo.intro'); ok('opening waits for the scroll', held < 9.6, held)
  await p.mouse.wheel(0, 500); await p.waitForTimeout(2500)
  const run = await inner(p, 'w => w.__benijo.intro'); ok('scroll pours the water', run > 12, run)
  await go(p, 4); await p.waitForTimeout(500)
  await p.click('#hands [value="1"]'); await p.waitForTimeout(4500); ok('seal picks shaders', await hand(p) === 'shaders', await hand(p))
  await go(p, 6); await p.waitForTimeout(800); ok('choice stays in the next scene', await hand(p) === 'shaders')
  await p.click('#hands [value="2"]'); await p.waitForTimeout(150); await p.click('#hands [value="3"]'); await p.waitForTimeout(5000); ok('changing your mind midway', await hand(p) === 'pigment', await hand(p))
  await go(p, 10); await p.waitForTimeout(4500); ok('technique scene brings its own', await hand(p) === 'model', await hand(p))
  await go(p, 14); await p.waitForTimeout(5500); ok('and returns to pigment', await hand(p) === 'pigment', await hand(p))
  await p.evaluate(() => { const s = document.querySelector('#yours'); scrollTo(0, s.offsetTop + s.offsetHeight - innerHeight) }); await p.waitForTimeout(3000)
  await p.screenshot({ path: 'shots/review/touch-0.png' })
  await p.mouse.move(560, 200); await p.mouse.down(); await p.mouse.move(760, 230, { steps: 20 }); await p.mouse.up(); await p.waitForTimeout(1800)
  await p.screenshot({ path: 'shots/review/touch-1.png' })
  await p.focus('#hour'); await p.fill('#hour', '0.7'); await p.waitForTimeout(2500); const d = await inner(p, 'w => w.__benijo.day'); ok('hour slider', Math.abs(d - .7) < .02, d)
  await p.click('#flow'); await p.waitForTimeout(3000); const d2 = await inner(p, 'w => w.__benijo.day'); ok('day passes', d2 > d + .005, d2)
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('#keep')]); await dl.saveAs('shots/review/kept.png'); ok('print saved', true)
  await p.click('#again'); await p.waitForTimeout(2000); const i = await inner(p, 'w => w.__benijo.intro'); ok('paints again', i < 5, i)
  ok('no errors', !p.bad.length, p.bad.join(' | ')); await p.close()
}
{
  const p = await open({ reducedMotion: 'reduce' }); await p.waitForTimeout(3000); await go(p, 10); await p.waitForTimeout(4000)
  ok('reduced motion', await hand(p) === 'model' && !p.bad.length, p.bad.join()); await p.close()
}
await b.close()
b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--disable-gpu', '--disable-3d-apis'] })
{ const p = await open(); await p.waitForTimeout(1500); ok('without WebGL', await p.evaluate(() => !document.querySelector('.sheet') && document.querySelector('#stage').className === 'still')); await p.screenshot({ path: 'shots/review/nogl.png' }) }
await b.close()
