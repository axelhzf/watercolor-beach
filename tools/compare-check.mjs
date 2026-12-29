// node tools/compare-check.mjs <port>: captures compare.html and measures each version alone. Takes the shared lock.
import { chromium } from 'playwright-core'
import { mkdirSync, rmdirSync } from 'node:fs'
const base = `http://127.0.0.1:${process.argv[2]}`, LOCK = '/tmp/benijo-shot.lock', out = 'shots/review/'
mkdirSync(LOCK)
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = async size => { const p = await b.newPage({ viewport: size }); p.on('console', m => ['error', 'warning'].includes(m.type()) && console.log('LOG', m.text().slice(0, 300))); p.on('pageerror', e => console.log('PAGEERROR', e.message)); return p }
  for (const v of ['1-shader', '2-model', '3-pigment']) {
    const p = await page({ width: 1440, height: 960 })
    await p.goto(`${base}/preview/${v}/index.html?skipIntro&seed=1`); await p.waitForFunction('window.__ready===true')
    await p.waitForTimeout(7000); console.log(v, 'fps', await p.evaluate('window.__fps')); await p.close()
  }
  const p = await page({ width: 1800, height: 560 })
  await p.goto(base + '/compare.html'); await p.waitForTimeout(5000)
  for (const [i, t] of [0, .25, .5, .75].entries()) {
    await p.locator('#t').fill(String(t)); await p.waitForTimeout(3500)
    await p.screenshot({ path: `${out}compare-${i}.png` }); console.log('t', t, await p.locator('#name').textContent())
  }
  await p.locator('#cycle').click(); console.log('cycle pressed', await p.locator('#cycle').getAttribute('aria-pressed'))
  await p.locator('#views button').nth(3).click(); await p.waitForTimeout(1500); console.log('solo frames', await p.locator('iframe').count(), await p.locator('iframe').getAttribute('src'))
  await p.locator('#intro').click(); await p.waitForTimeout(500); console.log('intro src', await p.locator('iframe').getAttribute('src'))
} finally { await b.close(); rmdirSync(LOCK) }
