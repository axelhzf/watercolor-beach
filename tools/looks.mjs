// node tools/looks.mjs <port>: captures the camera and the making-of views of each painting
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1200, height: 750 } })
p.on('console', m => ['error', 'warning'].includes(m.type()) && console.log('LOG', m.text().slice(0, 700))); p.on('pageerror', e => console.log('ERR', e.message))
const jobs = { '1-shader': [[1, .5, .5, 0], [0, .63, .6, 1.7]], '2-model': [[1, .5, .5, 0], [0, .63, .6, 1.7]], '3-pigment': [[3, .5, .5, 0], [4, .5, .5, 0], [1, .5, .5, 0], [0, .63, .6, 1.7]] }
let i = 0
for (const [v, list] of Object.entries(jobs)) {
  await p.goto(`http://127.0.0.1:${process.argv[2]}/${v}/dist/index.html?skipIntro&ui=0&t=0.25&seed=1`)
  await p.waitForFunction('window.__ready===true', null, { timeout: 20000 })
  for (const [view, u, vv, near] of list) {
    await p.evaluate(([view, u, v, near]) => { postMessage({ type: 'benijo:view', view }, '*'); postMessage({ type: 'benijo:camera', u, v, near }, '*') }, [view, u, vv, near])
    await p.waitForTimeout(3300); await p.screenshot({ path: `shots/review/look-${i++}.png` }); console.log(i - 1, v, view, near, await p.evaluate('window.__fps'))
  }
}
await b.close()
