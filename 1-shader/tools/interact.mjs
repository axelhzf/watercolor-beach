// node tools/interact.mjs : tries touch, controls, messages, saving, reduced motion and context loss on the dev server
import { createRequire } from 'node:module'
import { mkdirSync, rmdirSync, statSync } from 'node:fs'
const { chromium } = createRequire(new URL('../../tools/package.json', import.meta.url))('playwright-core')
const LOCK = '/tmp/benijo-shot.lock', OUT = new URL('../../shots/1-shader/rev2-', import.meta.url).pathname, URL_ = 'http://localhost:5171/?seed=1&'
for (;;) { try { mkdirSync(LOCK); break } catch { try { if (Date.now() - statSync(LOCK).mtimeMs > 120000) rmdirSync(LOCK) } catch {} await new Promise(r => setTimeout(r, 500)) } }
let browser
try {
  browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const open = async (q, opts = {}) => {
    const p = await browser.newPage({ viewport: { width: 1440, height: 960 }, ...opts })
    p.on('console', m => ['error', 'warning'].includes(m.type()) && console.log('  console', m.type(), m.text().slice(0, 300)))
    p.on('pageerror', e => console.log('  pageerror', e.message))
    await p.goto(URL_ + q); await p.waitForFunction('window.__ready===true')
    return p
  }
  const hash = p => p.evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; const x = c.getContext('2d'); x.drawImage(document.querySelector('#sheet'), 0, 0, 60, 40); return Array.from(x.getImageData(0, 0, 60, 40).data) })
  const diff = (a, b) => (a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length).toFixed(2)
  let p = await open('skipIntro&t=0.25')
  await p.mouse.move(560, 200); await p.mouse.down()
  for (let i = 0; i <= 30; i++) { await p.mouse.move(560 + i * 9, 200 + 40 * Math.sin(i / 5)); await p.waitForTimeout(16) }
  await p.mouse.up(); await p.mouse.click(860, 480)
  await p.waitForTimeout(900); await p.screenshot({ path: OUT + 'touch-1.png' })
  await p.waitForTimeout(3500); await p.screenshot({ path: OUT + 'touch-2.png' })
  await p.waitForTimeout(16000); await p.screenshot({ path: OUT + 'touch-3.png' })
  console.log('fps moving + touch, dpr1', await p.evaluate('window.__fps'))
  const a = await hash(p)
  await p.evaluate(() => postMessage({ type: 'benijo:time', t: 0.75 }, '*')); await p.waitForTimeout(400)
  const b = await hash(p); console.log('postMessage t=0.75 changes picture by', diff(a, b), 'slider', await p.inputValue('input'))
  await p.evaluate(() => postMessage({ type: 'benijo:time', t: null }, '*')); await p.waitForTimeout(2500)
  console.log('t:null resumes: slider', await p.inputValue('input'), await p.locator('.controls button').nth(1).getAttribute('aria-label'))
  await p.locator('input').focus(); for (let i = 0; i < 10; i++) await p.keyboard.press('ArrowLeft')
  await p.waitForTimeout(300); console.log('keyboard slider', await p.inputValue('input'), await p.locator('input').getAttribute('aria-valuetext'), await p.locator('.controls button').nth(1).getAttribute('aria-label'))
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.controls button').nth(2).click()])
  await dl.saveAs(OUT + 'saved.png'); console.log('saved', dl.suggestedFilename(), statSync(OUT + 'saved.png').size)
  await p.locator('.controls button').nth(0).click(); await p.waitForTimeout(700)
  console.log('replay changes picture by', diff(b, await hash(p))); await p.screenshot({ path: OUT + 'replay.png' })
  await p.waitForTimeout(4000)
  console.log('idle opacity while focus is on a button', await p.evaluate(() => getComputedStyle(document.querySelector('.controls')).opacity))
  await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(1500)
  console.log('idle opacity after blur', await p.evaluate(() => getComputedStyle(document.querySelector('.controls')).opacity))
  await p.evaluate(() => { const g = document.querySelector('#sheet').getContext('webgl2'); window.__x = g.getExtension('WEBGL_lose_context'); window.__x.loseContext() })
  await p.waitForTimeout(300); console.log('context lost message:', (await p.locator('#message').innerText()).replace(/\n/g, ' '))
  await p.evaluate(() => window.__x.restoreContext()); await p.waitForFunction('window.__ready===true', null, { timeout: 8000 })
  console.log('restored, message hidden', await p.locator('#message').isHidden()); await p.close()
  p = await open('', { reducedMotion: 'reduce' }); const r1 = await hash(p); await p.screenshot({ path: OUT + 'reduced.png' }); await p.waitForTimeout(3000)
  console.log('reduced motion: change over 3 s', diff(r1, await hash(p))); await p.close()
  p = await open('skipIntro&t=0.25', { deviceScaleFactor: 2 }); await p.waitForTimeout(9000)
  console.log('fps dpr2', await p.evaluate('window.__fps'), 'canvas', await p.evaluate(() => { const c = document.querySelector('#sheet'); return c.width + 'x' + c.height }))
  await p.screenshot({ path: OUT + 'dpr2.png' }); await p.close()
} finally { await browser?.close(); try { rmdirSync(LOCK) } catch {} }
