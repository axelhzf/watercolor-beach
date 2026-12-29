// node tools/blot.mjs <port>: one painting soaking through another, and the frame rate while the first one is being painted
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1360, height: 850 } }); await p.goto(`http://127.0.0.1:${process.argv[2]}/_site/`); await p.waitForTimeout(6000)
await p.mouse.wheel(0, 1500)
for (let i = 0; i < 9; i++) { await p.waitForTimeout(1500); console.log((await p.evaluate(() => { const w = document.querySelector('.sheet iframe').contentWindow; return [w.__fps, w.__benijo.canvas, w.__benijo.intro] })).join(' ')) }
await p.mouse.wheel(0, 3400); await p.waitForTimeout(3000)
await p.click('#hands [value="1"]')
await p.waitForFunction(() => document.querySelectorAll('.sheet').length === 2 && document.querySelectorAll('.sheet')[1].style.maskImage); await p.waitForTimeout(950)
await p.screenshot({ path: 'shots/review/blot.png' }); await b.close()
