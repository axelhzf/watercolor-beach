// node tools/shot.mjs <port> <outPrefix> [--size=1440x960] [--wait=ms] "query1" "query2" ...
// Captures each query string; reports console errors, fps and renderer. One browser at a time machine-wide.
import { chromium } from 'playwright-core'
import { mkdirSync, rmdirSync, statSync, utimesSync } from 'node:fs'
const a = process.argv.slice(2), opt = (k, d) => (a.find(x => x.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1]
const [port, prefix, ...qs] = a.filter(x => !x.startsWith('--'))
const [width, height] = opt('size', '1440x960').split('x').map(Number)
const LOCK = '/tmp/benijo-shot.lock'
for (;;) {
  try { mkdirSync(LOCK); break } catch {
    try { if (Date.now() - statSync(LOCK).mtimeMs > 120000) rmdirSync(LOCK) } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
}
const beat = setInterval(() => { try { utimesSync(LOCK, new Date(), new Date()) } catch {} }, 10000)
let bad = 0, browser
try {
  browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage({ viewport: { width, height } })
  let logs = []
  page.on('console', m => ['error', 'warning'].includes(m.type()) && logs.push(`${m.type()}: ${m.text()}`))
  page.on('pageerror', e => logs.push('pageerror: ' + e.message))
  for (const [i, q] of (qs.length ? qs : ['skipIntro&t=0.25&still&ui=0&seed=1']).entries()) {
    logs = []
    await page.goto(`http://localhost:${port}/?${q}`)
    const ready = await page.waitForFunction('window.__ready===true', null, { timeout: 25000 }).then(() => true, () => false)
    await page.waitForTimeout(Number(opt('wait', 600)))
    const file = `${prefix}-${i}.png`
    await page.screenshot({ path: file })
    const info = await page.evaluate(() => {
      const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info')
      return { fps: window.__fps, gpu: e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'none' }
    })
    if (!ready || logs.length) bad++
    console.log(JSON.stringify({ file, q, ready, ...info, logs: logs.slice(0, 6).map(l => l.slice(0, 600)) }))
  }
} finally { await browser?.close(); clearInterval(beat); try { rmdirSync(LOCK) } catch {} }
process.exit(bad ? 1 : 0)
